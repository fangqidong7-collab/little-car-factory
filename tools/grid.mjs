// 网格小镇自检：默认视野、加新地块、修路（跳过 / 工程车接力）、搬家、缩放平移、盖房子
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';

const [W, H] = [Number(process.argv[2]) || 1280, Number(process.argv[3]) || 800];
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const exe = path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const out = path.join(root, 'tools', 'grid-shots');
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.stack.slice(0, 500)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
const wait = (ms) => page.waitForTimeout(ms);
const shot = (n) => page.screenshot({ path: path.join(out, `${W}-${n}.png`) });
const ok = (name, v, more = '') => { console.log(name, v ? 'OK' : 'FAIL', more); if (!v) process.exitCode = 1; };
const until = async (fn, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await wait(60); } return false; };
const K = 'qiaqia_adventure_v1';
const save = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}'), K);
const font = async (json) => {
  const cur = await save();
  await page.evaluate(([k, m]) => localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) || '{}'), ...m })), [K, json]);
  await page.reload(); await wait(1300); await page.click('#start'); await wait(800);
};
const at = (gx, gz, y = 0.2) => page.evaluate(([gx, gz, y, cell]) => {
  const s = window.__t.site; const T = window.__t.THREE;
  s.camera.updateMatrixWorld();
  return s.screen(new T.Vector3(gx * cell, y, gz * cell));
}, [gx, gz, y, 10]);
const clickCell = async (gx, gz, y = 0.2) => { const [x, yy] = await at(gx, gz, y); await page.mouse.click(x, yy); await wait(250); };
// 挑一个没被界面挡住的高亮格，返回格子坐标和屏幕位置
const pickHint = () => page.evaluate(() => {
  const s = window.__t.site, T = window.__t.THREE, w = innerWidth, h = innerHeight;
  if (!s.hintGroup) return null;
  const out = [];
  for (const m of s.hintGroup.children) {
    const v = new T.Vector3(m.position.x, 0.2, m.position.z).project(s.camera);
    const x = ((v.x + 1) / 2) * w, y = ((1 - v.y) / 2) * h;
    if (x < 50 || x > w - 110 || y < 130 || y > h - 140) continue;
    if (document.elementFromPoint(x, y)?.id !== 'scene') continue;
    out.push({ gx: Math.round(m.position.x / 10), gz: Math.round(m.position.z / 10), x, y, d: Math.hypot(x - w * 0.4, y - h * 0.55) });
  }
  out.sort((a, b) => a.d - b.d);
  return out[0] || null;
});
const clickHint = async () => { const p = await pickHint(); if (!p) throw new Error('没有可点的高亮格'); await page.mouse.click(p.x, p.y); await wait(300); return p; };
const inMap = () => page.evaluate(() => document.body.classList.contains('building') && window.__t.site.phase === 'map');

await page.goto('file://' + path.join(root, 'index.html') + '#test');
await wait(1400);
await font({ named: true, driverName: '恰恰', totalStars: 400 });
await shot('00-home');
ok('进入小镇', await inMap());

// 1. 默认视野：工厂 + 十字路口空地在画面里
const view = await page.evaluate(() => { const s = window.__t.site; return { px: s.px, pz: s.pz, zoom: s.zoom }; });
console.log('默认视野', view);
const vis = await page.evaluate(() => {
  const s = window.__t.site, T = window.__t.THREE;
  const f = s.tower.position;
  // 停车楼四个角 + 十字路口中心，都该在画面里
  const pts = [[f.x - 6, f.z - 3], [f.x + 6, f.z - 3], [f.x - 6, f.z + 3], [f.x + 6, f.z + 3], [0, 0]];
  return pts.map(([x, z]) => { const p = new T.Vector3(x, 2, z).project(s.camera); return [Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100]; });
});
console.log('关键点屏幕坐标', JSON.stringify(vis));
ok('工厂/路口在视野内', vis.every(([x, y]) => Math.abs(x) < 1 && Math.abs(y) < 1), JSON.stringify(vis));
const calls0 = await page.evaluate(() => window.__t.renderer.info.render.calls);
console.log('默认视野 draw calls', calls0);

// 2. 加新地块：点按钮亮格子 → 点一个亮格 → 确认框 → 花 100 颗星开地
await page.click('#siteAdd'); await wait(600);
await shot('01-add-hint');
const hints = await page.evaluate(() => window.__t.site.hintGroup ? window.__t.site.hintGroup.children.length : 0);
ok('新地块高亮格', hints > 4, `高亮 ${hints} 格`);
const lotStarsBefore = (await save()).totalStars;
const cand = await clickHint();
ok('新地块先弹确认框（没确认不扣星不开地）', await page.evaluate(([gx, gz]) => {
  const d = document.querySelector('#siteLotBox');
  const g = JSON.parse(localStorage.getItem('qiaqia_adventure_v1')).townGrid[`${gx},${gz}`];
  return !d.hidden && d.textContent.includes('100') && !g;
}, [cand.gx, cand.gz]));
await shot('01b-lot-box');
await page.click('#siteLotOk'); await wait(400);
ok('确认后新地块落位', (await page.evaluate(([gx, gz]) => JSON.parse(localStorage.getItem('qiaqia_adventure_v1')).townGrid[`${gx},${gz}`], [cand.gx, cand.gz])) === 'l', `${cand.gx},${cand.gz}`);
ok('开一块新地块扣 100 颗星', lotStarsBefore - (await save()).totalStars === 100, `${lotStarsBefore} → ${(await save()).totalStars}`);
ok('新地块后退出选地', await page.evaluate(() => window.__t.site.mode === null));
await wait(400); await shot('02-new-lot');
// 星星不够：点亮格只提示、不落位、不扣星
await font({ totalStars: 60 });
await page.click('#siteAdd'); await wait(500);
const poor = await clickHint();
ok('星星不够时不开地、不扣星', await page.evaluate(([gx, gz]) => {
  const s = window.__t.site;
  return document.querySelector('#siteLotBox').hidden && s.mode === 'lot' && !JSON.parse(localStorage.getItem('qiaqia_adventure_v1')).townGrid[`${gx},${gz}`]
    && JSON.parse(localStorage.getItem('qiaqia_adventure_v1')).totalStars === 60;
}, [poor.gx, poor.gz]));
await shot('02b-lot-poor');
await page.click('#siteAdd'); await wait(250); // 退出选地
await font({ totalStars: 400 });

// 3. 修路（直接修好）：扣 2 星，格子变路
await page.click('#siteRoad'); await wait(600);
await shot('03-road-hint');
const rc = await pickHint();
console.log('修路候选样例', rc && [rc.gx, rc.gz]);
const starsBefore = (await save()).totalStars;
await page.mouse.click(rc.x, rc.y);
await wait(350);
ok('修路确认框', await page.evaluate(() => !document.querySelector('#siteRoadBox').hidden));
await shot('04-road-box');
await page.click('#siteRoadSkip'); await wait(500);
const g2 = await page.evaluate(([gx, gz]) => JSON.parse(localStorage.getItem('qiaqia_adventure_v1')).townGrid[`${gx},${gz}`], [rc.gx, rc.gz]);
const starsAfter = (await save()).totalStars;
ok('跳过修路成路', g2 === 'r', `${rc.gx},${rc.gz} → ${g2}`);
ok('跳过修路按 50 星/格扣', starsBefore - starsAfter === 50, `${starsBefore} → ${starsAfter}`);
await shot('05-road-skip');

// 4. 修路（工程车接力）：四步选车 + 按住
await font({ totalStars: 120 });
await page.click('#siteRoad'); await wait(500);
const rc2 = await clickHint();
ok('修路确认框出现', await page.evaluate(() => !document.querySelector('#siteRoadBox').hidden));
await page.click('#siteRoadWork'); await wait(700);
ok('修路接力开始', await page.evaluate(() => window.__t.site.phase === 'road' && !!window.__t.site.roadJob));
await shot('06-road-ask');
const cars = ['roller', 'dump', 'dozer', 'mixer'];
for (let st = 0; st < 4; st++) {
  // 等出现选车卡片
  await until(() => page.evaluate(() => !document.querySelector('#sitePick').hidden), 8000);
  await shot(`07-road-ask-${st}`);
  // 先点错一张看看不卡住
  const wrong = await page.evaluate((car) => { const b = [...document.querySelectorAll('#sitePick button')].find((x) => x.dataset.id !== car); if (!b) return null; b.click(); return b.dataset.id; }, cars[st]);
  ok(`第${st + 1}步选错车不卡`, !!wrong, String(wrong));
  await wait(200);
  const right = await page.locator(`#sitePick [data-id="${cars[st]}"]`).first().isVisible().catch(() => false);
  ok(`第${st + 1}步正确车还在`, right);
  await page.locator(`#sitePick [data-id="${cars[st]}"]`).first().click();
  // 等车到位、出现按住按钮
  await until(() => page.evaluate(() => window.__t.site.phase === 'road' && window.__t.site.roadJob?.state === 'work'), 12000);
  await wait(250);
  await shot(`08-road-work-${st}`);
  const btn = await page.locator('#siteHold').boundingBox();
  await page.mouse.move(btn.x + btn.width / 2, btn.y + btn.height / 2);
  await page.mouse.down();
  await until(() => page.evaluate(() => window.__t.site.roadJob?.state !== 'work'), 45000);
  await page.mouse.up();
  await wait(200);
  await shot(`08-road-done-${st}`);
  // 软件 WebGL 慢帧下 dt 被钳到 0.05s，车辆退场 1.15s 会拉长，给足等待时间
  await until(() => page.evaluate(() => window.__t.site.phase === 'map' || window.__t.site.roadJob?.state === 'ask'), 30000);
}
ok('修路接力结束回地图', await inMap());
const g3 = await page.evaluate(([gx, gz]) => JSON.parse(localStorage.getItem('qiaqia_adventure_v1')).townGrid[`${gx},${gz}`], [rc2.gx, rc2.gz]);
ok('接力求修成路', g3 === 'r', `${rc2.gx},${rc2.gz} → ${g3}`);
await wait(700); await shot('09-road-done-map');

// 5. 缩放 & 平移
await page.click('#siteZoomIn'); await wait(300);
await page.click('#siteZoomIn'); await wait(700);
await shot('10-zoom-in');
const z1 = await page.evaluate(() => window.__t.site.zoom);
const p1 = await page.evaluate(() => [window.__t.site.px, window.__t.site.pz]);
await page.mouse.move(W * 0.5, H * 0.5); await page.mouse.down(); await page.mouse.move(W * 0.5 - 180, H * 0.5 + 90, { steps: 8 }); await page.mouse.up();
await wait(600);
const p2 = await page.evaluate(() => [window.__t.site.px, window.__t.site.pz]);
ok('拖动平移地图', Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) > 5, `${p1.map(Math.round)} → ${p2.map(Math.round)}`);
await shot('11-panned');
await page.click('#siteZoomOut'); await wait(300); await page.click('#siteZoomOut'); await wait(300); await page.click('#siteZoomOut'); await wait(700);
await shot('12-zoom-out');

// 6. 搬房子（新档：先放一座房子）
await page.evaluate(() => {
  const k = 'qiaqia_adventure_v1';
  const d = JSON.parse(localStorage.getItem(k));
  d.builtHouses = [{ t: 'cabin', c: 'red', gx: -2, gz: -1 }];
  d.townGrid['-2,-1'] = 'l';
  localStorage.setItem(k, JSON.stringify(d));
});
await page.reload(); await wait(1300); await page.click('#start'); await wait(900);
await shot('13-with-house');
ok('已有房子入住', await inMap());
await page.click('#siteMove'); await wait(400);
await shot('14-moving');
const from = await at(-2, -1, 2);
const to = await at(-1, -1, 0.2);
await page.mouse.move(from[0], from[1]); await page.mouse.down();
await page.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2 - 10, { steps: 6 });
await page.mouse.move(to[0], to[1], { steps: 6 }); await wait(120);
await shot('15-carry');
await page.mouse.up(); await wait(500);
const moved = await page.evaluate(() => JSON.parse(localStorage.getItem('qiaqia_adventure_v1')).builtHouses);
ok('搬家到新格', moved[0].gx === -1 && moved[0].gz === -1, JSON.stringify(moved));
await shot('16-moved');

console.log('errors:', errors.length ? errors : 'none');
ok('无报错', errors.length === 0);
await browser.close();
