// 车车小镇自检：取名 → 小镇 → 停车楼 → 出车 7 次 → 趴窝 → 修好 → 重新上街；还有洗车免费修、盖房前先修车、存档和备份码。
// 用法：node tools/town.mjs [宽] [高]
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';

const [W, H] = [Number(process.argv[2]) || 1280, Number(process.argv[3]) || 800];
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const exe = path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const out = path.join(root, 'tools', 'town-shots');
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.stack.slice(0, 400)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)));
const wait = (ms) => page.waitForTimeout(ms);
const shot = (n) => page.screenshot({ path: path.join(out, `${W}-${n}.png`) });
const ok = (name, v, more = '') => { console.log(name, v ? 'OK' : 'FAIL', more); if (!v) process.exitCode = 1; };
const until = async (fn, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await wait(80); } return false; };
const K = 'qiaqia_adventure_v1';
const save = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}'), K);
const load = async (more) => {
  await page.evaluate(([k, m]) => localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) || '{}'), ...m })), [K, more]);
  await page.reload(); await wait(1300); await page.click('#start'); await wait(700);
};
const inTown = () => page.evaluate(() => document.body.classList.contains('building') && window.__t.site.phase === 'map');
const screen = (js) => page.evaluate((c) => { const s = window.__t.site; return s.screen(new Function('s', 'T', 'return ' + c)(s, window.__t.THREE)); }, js);
const phase = () => page.evaluate(() => window.__t.repair?.phase ?? null);
const tapGhost = async () => page.mouse.click(...await page.evaluate(() => { const r = window.__t.repair; const v = r.shape.at.clone().project(window.__t.camera); return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]; }));

// 修好眼前这辆车的全部坏件；wrong：故意先选错一次
async function fix(tag, { wash = false, wrong = false } = {}) {
  if (wash) {
    ok(`${tag} 星星不够先洗车`, await until(async () => (await phase()) === 'wash'));
    await shot(`${tag}-wash`);
    for (let k = 0; k < 12 && (await phase()) === 'wash'; k++) {
      await page.mouse.click(...await page.evaluate(() => { const r = window.__t.repair; const v = r.mud[0].position.clone().project(window.__t.camera); return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]; }));
      await wait(120);
    }
  }
  for (let n = 0; n < 4; n++) {
    if (!await until(async () => (await phase()) === 'take', 7000)) break;
    await wait(300); await shot(`${tag}-${n}-take`);
    await tapGhost();
    await until(async () => (await phase()) === 'choose');
    const part = await page.evaluate(() => window.__t.repair.part);
    await wait(300); await shot(`${tag}-${n}-choose`);
    if (wrong && !n) {
      const stars = (await save()).totalStars;
      await page.locator(`#fixCards button:not([data-id="${part}"])`).first().click();
      ok(`${tag} 选错不扣星、可以再选`, (await phase()) === 'choose' && (await save()).totalStars === stars);
    }
    await page.click(`#fixCards [data-id="${part}"]`);
    await wait(300); await shot(`${tag}-${n}-place`);
    await tapGhost();
    await wait(300); await shot(`${tag}-${n}-screw`);
    for (let k = 0; k < 3; k++) { await page.click('#fixBolt'); await wait(150); }
    if (!(await page.evaluate(() => window.__t.repair.todo.length))) break;
  }
  await until(async () => (await phase()) === null);
}

// 1. 旧存档进来：东西不丢，先取名字
await page.goto('file://' + path.join(root, 'index.html') + '#test');
await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ driverName: '恰恰', totalStars: 47, badges: ['typhoon'], unlockedCars: ['police'], builtHouses: [{ t: 'cabin', c: 'red', p: 0 }] })), K);
await page.reload(); await wait(1500);
await shot('0-cover');
ok('标题是车车小镇', await page.title() === '车车小镇');
await page.click('#start'); await wait(300); await shot('1-name');
ok('预填原来的名字', await page.inputValue('#nameInput') === '恰恰');
await page.fill('#nameInput', '小月亮'); await page.click('#nameBox button'); await wait(1500);
let d = await save();
ok('进小镇，镇长有名字', await inTown() && await page.textContent('#townName') === '小月亮镇长' && d.named && d.driverName === '小月亮');
ok('旧存档都在', d.totalStars === 47 && d.badges[0] === 'typhoon' && d.unlockedCars.includes('police') && d.builtHouses.length === 1);
await wait(4000); await shot('2-town');
ok('停车楼在画面里', await page.evaluate(() => { const s = window.__t.site; const T = window.__t.THREE; const b = new T.Box3().setFromObject(s.tower.userData.hit); return [b.min.x, b.max.x].every((x) => { const [a] = s.screen(new T.Vector3(x, 1, -6.5)); return a > 0 && a < innerWidth; }); }));

// 2. 点楼进工厂，再回来
await page.mouse.click(...await screen('new T.Vector3(s.tower.position.x, 3, s.tower.position.z + 2.5)')); await wait(2500);
ok('点停车楼进工厂', await page.evaluate(() => !document.body.classList.contains('building') && !window.__t.site.active)); await shot('3-factory');
await page.click('[data-act=town]'); await wait(500); ok('回小镇', await inTown());
await page.click('#siteTask'); await page.click('#taskAdv'); await wait(800); ok('出任务打开大冒险', await page.evaluate(() => window.__t.adventure.active)); await shot('4-task');
await page.click('#advExit'); await wait(500); ok('从小镇去，回小镇', await inTown());

// 3. 自卸车出 7 次任务
await page.click('#siteTask'); await page.click('#taskAdv'); await wait(500);
await page.locator('#advCarGrid button').nth(0).click(); await wait(300);
const log = [];
for (let n = 1; n <= 7; n++) {
  await page.evaluate(() => { const a = window.__t.adventure; a.enterGarage(0); a.startRoad(); a.finishRoad(); });
  log.push((await save()).carCare.dump.broken.length);
}
d = await save();
ok('第 3、5 次坏小件，第 7 次趴窝', log.join('') === '0011223' && d.carCare.dump.broken.at(-1) === 'engine', JSON.stringify(d.carCare));
await wait(400); await shot('5-broken');
await page.click('#advNext'); await wait(600);
ok('趴窝了不能去下一关，先修车', await page.evaluate(() => !window.__t.adventure.active && !!window.__t.repair));

// 4. 修到一半退出，不扣星；停车楼有扳手、街上看不到它
const before = (await save()).totalStars;
await until(async () => (await phase()) === 'take'); await tapGhost(); await until(async () => (await phase()) === 'choose');
await page.click('#fixExit'); await wait(500);
ok('半路退出不扣星，零件都装回去', (await save()).totalStars === before && await page.evaluate(() => window.__t.cur.nodes.every((n) => n.visible)) && (await save()).carCare.dump.broken.length === 3);
await shot('6-factory-broken');
await page.click('[data-act=town]');
const seen = new Set(); let most = 0; let close = 99;
const look = async (sec) => { const t = Date.now(); while (Date.now() - t < sec * 1000) { const c = await page.evaluate(() => window.__t.site.traffic.map((x) => [x.i, x.dir, x.x])); c.forEach((x) => seen.add(x[0])); most = Math.max(most, c.length); for (const a of c) for (const b of c) if (a[0] < b[0] && a[1] === b[1]) close = Math.min(close, Math.abs(a[2] - b[2])); await wait(150); } };
await look(25); await shot('7-town-broken');
ok('趴窝的车不上街', !seen.has(0) && seen.size >= 4, [...seen].join(' '));
ok('最多 4 辆，保持车距', most > 2 && most <= 4 && close > 8, `${most} 辆，最近 ${close.toFixed(1)}`);

// 5. 盖房子前先修车，修完回到原来那块地
const lot = (i) => screen(`new T.Vector3(s.lots[${i}].x,0.6,s.lots[${i}].z)`);
await page.mouse.click(...await lot(1)); await wait(400); await shot('8-need-fix');
ok('开工前拦住', (await page.textContent('#siteLockYes')) === '去修车' && await page.locator('#siteLockYes').isVisible());
await page.click('#siteLockYes');
await fix('fix', { wrong: true });
await wait(600);
d = await save();
ok('三个零件共扣 15 星，重新计次', before - d.totalStars === 15 && !d.carCare.dump.broken.length && d.carCare.dump.trips === 0, before - d.totalStars);
ok('回到原来那块地选房子', await inTown() && await page.locator('#sitePick').isVisible() && await page.evaluate(() => window.__t.site.lot === 1)); await shot('9-back');

// 6. 星星不够：洗车后免费修；冰淇淋车没有发动机，坏的是轮胎
await load({ totalStars: 2, unlockedCars: ['icecream'], carCare: { icecream: { trips: 7, broken: ['wheel'] }, dump: { trips: 3, broken: ['headlight'] }, nope: 1, fire: { trips: 'x', broken: ['constructor', 'engine'] } } });
d = await page.evaluate(() => { const s = window.__t.site; s.close(); window.__t.goFactory(14); return 1; });
await wait(600); await page.click('#fixBtn');
await fix('wash', { wash: true });
d = await save();
ok('洗车后免费修好', d.totalStars === 2 && !d.carCare.icecream.broken.length);
ok('乱的车况被清理', !d.carCare.nope && JSON.stringify(d.carCare.fire) === '{"trips":0,"broken":["engine"]}', JSON.stringify(d.carCare));

// 7. 修好的重新上街，小故障也上街冒烟
await page.click('[data-act=town]');
const all = new Set();
ok('修好的和小故障的都上街', await until(async () => { (await page.evaluate(() => window.__t.site.traffic.map((c) => c.i))).forEach((i) => all.add(i)); return all.has(14) && all.has(0); }, 90000), [...all].join(' '));
ok('小故障冒烟', await until(() => page.evaluate(() => window.__t.site.traffic.some((c) => c.hurt) && window.__t.site.bits.some((b) => b.smoke)), 60000)); await shot('10-smoke');
ok('趴窝的消防车没上街', !all.has(8));

// 8. 赛跑：趴窝的车点了去修，对手里也没有它
await page.evaluate(() => { window.__t.site.close(); window.__t.goFactory(0); });
await page.click('[data-act=race]'); await wait(400);
await page.locator('#pickGrid button').nth(3).click(); await wait(200);
ok('对手里没有趴窝的车', !(await page.evaluate(() => window.__t.race.cars.map((c) => c.i))).includes(8));
await page.click('#raceExit'); await wait(300); await page.click('[data-act=race]'); await wait(400); await shot('11-race-pick');
await page.locator('#pickGrid button').nth(8).click(); await wait(400);
ok('赛跑选到趴窝的车，先去修', await page.evaluate(() => !window.__t.race.active && window.__t.repair?.env.id === 'fire'));
await page.click('#fixExit'); await wait(300);

// 9. 备份码恢复后车况也在
await page.click('#bankBackup'); const code = await page.inputValue('#backupCode');
await page.evaluate((k) => localStorage.removeItem(k), K); await page.reload(); await wait(1300);
await page.click('#start'); await page.click('#nameBox button'); await wait(300); await page.evaluate(() => { window.__t.site.close(); window.__t.goFactory(0); });
await page.click('#bankBackup'); await page.fill('#backupCode', code); await page.click('#backupImport');
d = await save();
ok('备份码带回星星、房子、车况、名字', d.totalStars === 2 && d.builtHouses.length === 1 && d.carCare.fire.broken[0] === 'engine' && d.driverName === '小月亮' && d.named);
await page.click('#backupClose');

ok('没有报错', !errors.length, [...new Set(errors)].join('\n'));
await browser.close();
