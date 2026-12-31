// 局部自检：8 栋新楼建模、50 星解锁、1 星换屋顶/外墙颜色与装饰
import { chromium } from 'playwright-core';
import path from 'node:path'; import os from 'node:os'; import fs from 'node:fs';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const exe = path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror ' + e.message.slice(0, 220)));
page.on('console', (m) => m.type() === 'error' && errors.push('console ' + m.text().slice(0, 220)));
const ok = (n, v, more = '') => { console.log(n, v ? 'OK' : 'FAIL', more); if (!v) process.exitCode = 1; };
const wait = (ms) => page.waitForTimeout(ms);
const K = 'qiaqia_adventure_v1';
const TYPES = ['police', 'market', 'bank', 'firehouse', 'clinic', 'post', 'library', 'cafe'];
const makeSave = (stars) => {
  const g = {};
  for (let gx = -5; gx <= 5; gx++) g[`${gx},0`] = 'r';
  for (let gz = -3; gz <= 3; gz++) g[`0,${gz}`] = 'r';
  for (let gx = -4; gx <= 4; gx++) for (let gz = -2; gz <= 2; gz++) {
    if (gz !== 0 && gx !== 0 && !(gx <= -3 && gz < 0)) g[`${gx},${gz}`] = 'l';
  }
  return {
    named: true, driverName: '恰恰', totalStars: stars, starPeak: stars, muted: true, gridV: 2, townGrid: g,
    builtHouses: TYPES.map((t, i) => ({ t, c: 'red', gx: [-2, -1, 1, 2, -2, -1, 1, 2][i], gz: [-2, -2, -2, -2, 2, 2, 2, 2][i] })),
  };
};

await page.goto('file://' + path.join(root, 'index.html') + '#test');
await wait(1200);
await page.evaluate((s) => localStorage.setItem('qiaqia_adventure_v1', JSON.stringify(s)), makeSave(60));
await page.reload(); await wait(1500);
if (errors.length) console.log('BOOT ERRORS', errors.join(' | '));
await page.evaluate(() => document.querySelector('#start').click()); await wait(600);

// 1) 8 栋新楼全部能建模、能拍图标
const icons = await page.evaluate((types) => {
  const s = window.__t.site;
  return types.map((t) => ({ t, img: s.houseIcon(t) }));
}, TYPES);
ok('8 栋楼图标生成', icons.length === 8 && icons.every((x) => x.img?.startsWith('data:image/png')), `${icons.length} 张`);
// 拼成一张总览图，方便核对造型
const sheet = await page.evaluate(async (items) => {
  const imgs = await Promise.all(items.map((x) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = x.img; })));
  const c = document.createElement('canvas'); c.width = 4 * 300; c.height = 2 * 270;
  const x = c.getContext('2d');
  x.fillStyle = '#f3ead6'; x.fillRect(0, 0, c.width, c.height);
  x.font = '900 28px "PingFang SC", sans-serif'; x.textAlign = 'center'; x.fillStyle = '#17161d';
  imgs.forEach((i, n) => {
    const col = n % 4, row = Math.floor(n / 4);
    x.drawImage(i, col * 300 + 15, row * 270 + 10, 270, 225);
    x.fillText(items[n].t, col * 300 + 150, row * 270 + 260);
  });
  return c.toDataURL('image/png');
}, icons);
fs.writeFileSync(path.join(root, 'tools/buildings-sheet.png'), Buffer.from(sheet.split(',')[1], 'base64'));

// 2) 选房面板：8 栋设施解锁状态
await page.evaluate(() => {
  const s = window.__t.site;
  s.chooseShape({ gx: -1, gz: 2 });
  s.chooseTab = 'civic'; s.renderChoose();
});
await wait(200);
const cards = await page.evaluate(() => [...document.querySelectorAll('#siteChooseGrid button')].map((b) => ({ id: b.dataset.id, locked: b.classList.contains('locked') })));
ok('50 星解锁 8 栋设施', cards.length === 8 && cards.every((c) => !c.locked), `${cards.filter((c) => !c.locked).length}/8`);
await page.screenshot({ path: path.join(root, 'tools/buildings-choose.png') });

// 3) 未到 50 星时锁定、不能盖
await page.evaluate(() => {
  const a = window.__t.account;
  a.totalStars = 30; a.starPeak = 30;
  window.__t.site.renderChoose();
});
const locked = await page.evaluate(() => [...document.querySelectorAll('#siteChooseGrid button')].every((b) => b.classList.contains('locked')));
ok('不足 50 星时上锁', locked);
await page.evaluate(() => { const a = window.__t.account; a.totalStars = 60; a.starPeak = 60; window.__t.site.renderChoose(); });

// 4) 点已建好的房子打开装扮：换屋顶、换外墙、加装饰都扣 1 星并改存档
await page.evaluate(() => {
  document.querySelector('#siteChoose').hidden = true;
  window.__t.site.openDress({ gx: -2, gz: -2 });
});
await wait(150);
const before = await page.evaluate(() => window.__t.account.totalStars);
await page.click('#siteDressRoof button:nth-child(2)');
await page.click('#siteDressWall button:nth-child(3)');
await page.click('#siteDressDecor button:nth-child(1)');
await wait(250);
const dressed = await page.evaluate(() => {
  const h = window.__t.account.builtHouses.find((x) => x.gx === -2 && x.gz === -2);
  return { stars: window.__t.account.totalStars, c: h.c, w: h.w, d: h.d };
});
const dressCost = await page.evaluate(() => window.__t.prices.PAINT_STARS * 2 + window.__t.prices.DECOR_STARS);
ok('按定价换屋顶/外墙/装饰', dressed.stars === before - dressCost && dressed.c === 'blue' && dressed.w === 'mint' && dressed.d?.includes('flowers'), JSON.stringify({ ...dressed, cost: dressCost }));
await page.screenshot({ path: path.join(root, 'tools/buildings-dress.png') });

// 5) 新楼能进入盖房子施工流程（墙/门面/细节 + 屋顶选色）
await page.evaluate(() => {
  const s = window.__t.site;
  s.lot = { gx: -1, gz: 2 };
  s.start('police');
});
const buildFlow = await page.evaluate(() => ({ kind: window.__t.site.kind, steps: window.__t.site.steps.length, phase: window.__t.site.phase }));
ok('新楼施工流程可启动', buildFlow.kind === 'police' && buildFlow.steps >= 6 && buildFlow.phase === 'intro', JSON.stringify(buildFlow));

// 6) 整镇效果截图
await page.evaluate(() => {
  window.__t.site.openMap(true);
  document.querySelector('#siteDress').hidden = true;
  window.__t.site.px = window.__t.site.pxTo = 0;
  window.__t.site.pz = window.__t.site.pzTo = 0;
  window.__t.site.zoom = window.__t.site.zoomTo = 1.45;
});
await wait(500);
await page.screenshot({ path: path.join(root, 'tools/buildings-town.png') });
ok('无页面报错', errors.length === 0, errors.join(' | '));
await browser.close();
