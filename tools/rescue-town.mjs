// 小镇来电自检：没房子不来电；盖好房子回地图就来电；出任务、回小镇、星星、居民和车都对。
// 用法：node tools/town.mjs [宽] [高]
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';

const [W, H] = [Number(process.argv[2]) || 1024, Number(process.argv[3]) || 640];
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const exe = path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const out = path.join(root, 'tools', 'rescue-shots');
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.stack.slice(0, 400)));
page.on('requestfailed', (r) => { if (!/ERR_ABORTED/.test(r.failure()?.errorText)) errors.push('load ' + r.url().slice(-60)); });
const wait = (ms) => page.waitForTimeout(ms);
const shot = (n) => page.screenshot({ path: path.join(out, `${W}-town-${n}.png`) });
const ok = (name, v, more = '') => { console.log(name, v ? 'OK' : 'FAIL', more); if (!v) process.exitCode = 1; };
const until = async (fn, ms = 25000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await wait(80); } return false; };
const js = (c) => page.evaluate(`(() => { const t = window.__t, s = t.site, r = t.rescue; return (${c}); })()`);
const stars = () => page.evaluate(() => JSON.parse(localStorage.getItem('qiaqia_adventure_v1')).totalStars);
const phone = page.locator('#sitePhone');
const ringing = () => page.locator('#sitePhone.ringing').isVisible();
const spot = async (i) => js(`s.screen(new t.THREE.Vector3(s.lots[${i}].x, 0.6, s.lots[${i}].z))`);
async function boot(houses, more = {}) {
  await page.goto('file://' + path.join(root, 'index.html') + '#test');
  await page.evaluate((d) => { localStorage.clear(); localStorage.setItem('qiaqia_adventure_v1', JSON.stringify(d)); }, { driverName: '恰恰', named: true, totalStars: 20, builtHouses: houses, ...more });
  await page.reload();
  await wait(1200);
  await page.click('#start');
  await wait(800);
}

await boot([]);
await wait(15000);
ok('没有房子就没有电话', !(await phone.isVisible()) && !(await js('s.ringing')));

// 真实流程的最后一步：房子盖好，点“看看小镇”
await page.mouse.click(...await spot(0)); await wait(400);
await page.click('#sitePick [data-id=cabin]');
ok('盖房子时没有电话', !(await phone.isVisible()));
await js("(s.at = s.steps.length - 1, s.color = 'blue', s.lamps = [], s.next(), 1)");
await until(() => page.locator('#siteMore').isVisible());
const had = await stars();
await page.click('#siteMore');
ok('回到地图，电话响了', await until(ringing, 14000)); await wait(300); await shot('1-ring');
await phone.click({ force: true });
ok('一点就接通，不用再点第二次电话', await until(() => js('r?.active && r.phase !== "ring"'), 3000));
ok('路上的车都先还回去', await js('s.traffic.length === 0'));
ok('知道是哪一座房子', await js("!['fire', 'ambulance'].includes(r.call.game) || (r.call.home.t === 'cabin' && r.call.home.c === 'blue' && r.call.home.p === 0)"));
await wait(900); await shot('2-call');
await page.evaluate(() => document.querySelector('.rExit').click()); await wait(700);
ok('中途退出回到小镇地图', await js("s.active && s.phase === 'map' && document.body.classList.contains('building') && !document.body.classList.contains('rescuing')") && await stars() === had);
ok('刚回来不会马上又响', !(await ringing()) && await phone.isVisible());

// 三种居民：受伤的和着火的都是自己镇上的
const TYPES = [['cabin', 'red', 'deer'], ['bakery', 'yellow', 'pony'], ['school', 'blue', 'cow'], ['tower', 'blue', 'pony'], ['castle', 'yellow', 'deer']];
for (const [t, c, who] of TYPES) {
  const v = await page.evaluate(([a, b]) => { const o = []; for (const mission of ['fire', 'ambulance']) { window.__t.openRescue({ mission, house: { t: a, c: b, p: 0 }, answered: true, onExit: () => {} }); const k = window.__t.rescue.call; o.push(k.house, k.roof, k.who, k.hurt); window.__t.rescue.close(); } return o; }, [t, c]);
  ok(`${t} 的来电`, v[0] === t && v[1] === c && v[2] === who && v[7] === who, v.join(' '));
}
for (const t of ['cabin', 'bakery', 'school']) {
  await page.evaluate((k) => window.__t.openRescue({ mission: 'ambulance', house: { t: k, c: 'red', p: 0 }, answered: true, onExit: () => {} }), t);
  await until(() => page.locator('.rCall').isVisible()); await wait(300); await shot(`3-${t}`);
  await page.evaluate(() => window.__t.rescue.close());
}

// 完整走一单：选车、完成、回小镇，居民道谢；反复接电话不用再盖房子
await boot([{ t: 'tower', c: 'yellow', p: 0 }, { t: 'school', c: 'red', p: 7 }], { townStreets: 3 });
await page.mouse.click(...await spot(1)); await wait(400);
ok('选房子时电话收起来', !(await phone.isVisible()));
await page.click('#sitePick .siteClose, #siteExit').catch(() => page.evaluate(() => window.__t.site.openMap())); await wait(300);
ok('再来小镇，过一会儿也会来电', !(await ringing()) && await until(ringing, 26000));
await page.click('#siteMove'); await wait(200);
ok('搬房子时电话收起来', !(await phone.isVisible()));
await page.click('#siteMove'); await wait(200);
for (let i = 0; i < 3; i++) {
  const before = await stars();
  await phone.click({ force: true });
  ok(`第 ${i + 1} 单 能选车`, await until(() => js('r.phase === "pick"'), 15000));
  const car = await js('r.call.car');
  await page.click(`.rPick [data-id="${car}"]`, { force: true });
  await until(() => js('r.phase === "play"')); await wait(500);
  await js("(r.finish('resc_done', ''), 1)");
  await until(() => page.locator('.rBack').isVisible(), 12000);
  await page.click('.rBack', { force: true }); await wait(900);
  if (!i) await shot('4-thanks');
  ok(`第 ${i + 1} 单 回小镇，+5 星`, await js("s.active && s.phase === 'map' && !r.active") && await stars() === before + 5, await js('r.call.id'));
}
ok('马路上又有车了', await until(() => js('s.traffic.length > 0 && s.traffic.every((c) => c.rig.root.parent === s.map)'), 5000));
await page.evaluate(() => window.__t.goFactory()); await wait(600);
ok('还能回工厂', await js("!s.active && t.controls.enabled && t.cur.root.parent !== null && t.cur.root.scale.x === 1"));
ok('没有报错', !errors.length, [...new Set(errors)].join('\n'));
await browser.close();
