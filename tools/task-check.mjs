// 局部自检：只验「城市=任务类型 + 限车 + 记住上次城市 + 修车入口」，不跑整局游戏
import { chromium } from 'playwright-core';
import path from 'node:path'; import os from 'node:os';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const exe = path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror ' + e.message.slice(0, 200)));
page.on('console', (m) => m.type() === 'error' && errors.push('console ' + m.text().slice(0, 200)));
page.on('requestfailed', (r) => errors.push('reqfail ' + r.url().split('/').pop()));
const wait = (ms) => page.waitForTimeout(ms);
const ok = (n, v, more = '') => { console.log(n, v ? 'OK' : 'FAIL', more); if (!v) process.exitCode = 1; };
const K = 'qiaqia_adventure_v1';
const save = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}'), K);
const click = (s) => page.evaluate((q) => { const e = document.querySelector(q); if (!e) return false; e.click(); return true; }, s);
const gotoAdv = async () => { await click('#siteTask'); await wait(300); await click('#taskAdv'); await wait(900); };

// 期望：8 个城市各一类任务，cars=null 的最后一关所有车都能去
const EXPECT = [
  ['typhoon', '接大家回家', ['校车', '双层巴士', '小轿车']],
  ['rainstorm', '送树苗', ['自卸车', '大件运输车', '超多轮平板车']],
  ['hail', '江边救援', ['救护车', '消防车', '警车', '水陆两栖巴士']],
  ['sandstorm', '弄干净马路', ['洒水车', '铲车', '垃圾车']],
  ['tornado', '修路修房子', ['挖掘机', '自卸车', '搅拌车', '起重机', '压路机']],
  ['freezing_rain', '救抛锚小车', ['清障车', '警车', '救护车']],
  ['blizzard', '清雪开路', ['推土机', '铲车', '自卸车']],
  ['forest', '送春天种子', null],
];

await page.goto('file://' + path.join(root, 'index.html') + '#test');
await wait(1300);
await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ named: true, driverName: '恰恰', totalStars: 300, muted: true })), K);
await page.reload(); await wait(1200); await click('#start'); await wait(800);
await gotoAdv();

ok('选任务界面打开', await page.evaluate(() => !document.querySelector('#advPick').hidden));
const total = await page.evaluate(() => window.__t.adventure.photos.length);
console.log('全部车辆数', total);
const lvs = await page.evaluate(() => [...document.querySelectorAll('#advLevels .advLv')].map((b) => ({ id: b.dataset.id, txt: b.textContent.trim(), small: b.querySelector('small')?.textContent || '' })));
console.log('8 个任务', JSON.stringify(lvs.map((l) => [l.id, l.small])));
ok('8 个城市都是任务类型', lvs.length === 8 && lvs.every((l, i) => l.id === EXPECT[i][0] && l.small === EXPECT[i][1]));
ok('标题改成「去哪儿出任务」', (await page.evaluate(() => document.querySelector('#advPickTitle').textContent)).includes('去哪儿出任务'));

let allOk = true;
for (let i = 0; i < 8; i++) {
  const [id, name, want] = EXPECT[i];
  await page.evaluate((j) => document.querySelectorAll('#advLevels .advLv')[j].click(), i);
  await wait(180);
  const got = await page.evaluate(() => ({
    cars: [...document.querySelectorAll('#advCarGrid button')].map((b) => b.querySelector('span').textContent),
    bar: document.querySelector('#advRouteBar').textContent.trim(),
    hint: document.querySelector('#advCarHint').textContent.trim(),
    picked: document.querySelector('#advLevels .advLv.on')?.dataset.id,
  }));
  const wantN = want === null ? total : want.length;
  const good = got.picked === id && got.cars.length === wantN && got.bar.includes(name) &&
    (want === null ? got.hint.includes('所有车车') : got.hint.includes('能出车')) &&
    (want === null || want.every((w) => got.cars.some((c) => c.includes(w.slice(0, 2)))));
  if (!good) allOk = false;
  console.log(`  ${id} ${name}: ${got.cars.length}/${wantN} 辆 ${good ? 'OK' : 'FAIL'} ${got.cars.join('、')}`);
}
ok('8 关限车与任务说明全部正确', allOk);

// 记住上次城市：选南岭 → 退出 → 再进，不应回到广州
await page.evaluate(() => [...document.querySelectorAll('#advLevels .advLv')].find((b) => b.dataset.id === 'rainstorm').click());
await wait(180);
ok('lastCity 已存档', (await save()).lastCity === 1, String((await save()).lastCity));
await click('#advExit'); await wait(700);
await gotoAdv();
const again = await page.evaluate(() => document.querySelector('#advLevels .advLv.on')?.dataset.id);
ok('再进来接着上次城市（不是固定广州）', again === 'rainstorm', String(again));

// 修车：把一辆车的核心零件弄坏，出这辆车应被拦到工厂修车界面
await click('#advExit'); await wait(600);
await page.evaluate((k) => { const d = JSON.parse(localStorage.getItem(k)); d.carCare = { car: { trips: 7, broken: ['engine'] } }; localStorage.setItem(k, JSON.stringify(d)); }, K);
await page.reload(); await wait(1200); await click('#start'); await wait(800);
await gotoAdv();
await page.evaluate(() => [...document.querySelectorAll('#advLevels .advLv')].find((b) => b.dataset.id === 'forest').click());
await wait(200);
const broken = await page.evaluate(() => [...document.querySelectorAll('#advCarGrid button.broken')].map((b) => b.querySelector('span').textContent));
ok('趴窝的车在选车界面标出', broken.length >= 1, broken.join('、'));
await page.evaluate(() => { const b = document.querySelector('#advCarGrid button.broken'); if (b) b.click(); });
await wait(1200);
const fix = await page.evaluate(() => ({ fixing: document.body.classList.contains('fixing'), ui: !document.querySelector('#fixUI').hidden, factory: document.body.classList.contains('factorying') }));
ok('坏核心件 → 拦到车车工厂修车', fix.fixing && fix.ui && fix.factory, JSON.stringify(fix));

ok('无报错', errors.length === 0, errors.slice(0, 6).join(' | '));
await browser.close();
