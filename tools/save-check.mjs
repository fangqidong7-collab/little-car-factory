// 局部自检：存档能不能把「所有游戏进度 + 小镇建设」都存下来，换个新页面重新打开后原样恢复
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const web = path.join(root, 'web');
const exe = path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const mime = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const f = path.join(web, u === '/' ? 'index.html' : u);
  if (!f.startsWith(web) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': mime[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/index.html#test`;
const K = 'qiaqia_adventure_v1';

const browser = await chromium.launch({
  executablePath: exe,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 } });
const page = await ctx.newPage();
const errors = [];
const hook = (p) => {
  p.on('pageerror', (e) => errors.push('pageerror ' + e.message.slice(0, 220)));
  p.on('console', (m) => m.type() === 'error' && errors.push('console ' + m.text().slice(0, 220)));
};
hook(page);
const wait = (ms) => page.waitForTimeout(ms);
const ok = (n, v, more = '') => { console.log(n, v ? 'OK' : 'FAIL', more); if (!v) process.exitCode = 1; };

/* ---------- 1) 全新开局：取名、开始 ---------- */
await page.goto(base); await wait(1400);
await page.evaluate(() => localStorage.clear());
await page.reload(); await wait(1400);
await page.click('#start'); await wait(400);
await page.fill('#nameInput', '测试镇长');
await page.press('#nameInput', 'Enter'); await wait(900);

/* ---------- 2) 用各模块真实的存档接口做出「玩了一阵子」的进度 ---------- */
const built = await page.evaluate(() => {
  const S = window.__t.save, acc = window.__t.account;
  const log = [];
  const step = (name, v) => log.push([name, v]);

  step('addStars', S.addStars(400));
  step('addLot', S.addLot(5, 1));
  step('addRoad', S.addRoad(5, 0));
  step('flattenLot', (S.flattenLot(1, -1), true));
  step('addHouse cabin', (S.addHouse('cabin', 'red', -2, -1), acc.builtHouses.length));
  step('addHouse bakery', (S.addHouse('bakery', 'yellow', -3, 1), acc.builtHouses.length));
  step('addHouse police', (S.addHouse('police', 'blue', 5, 1), acc.builtHouses.length));
  step('paint roof', S.paintHouse(-2, -1, { c: 'blue' }));
  step('paint wall', S.paintHouse(-2, -1, { w: 'mint' }));
  step('decor flowers', S.paintHouse(-2, -1, { decor: 'flowers' }));
  step('decor tree', S.paintHouse(-2, -1, { decor: 'tree' }));
  step('turn', S.paintHouse(-2, -1, { r: 2 }));
  step('move bakery', S.moveHouse({ gx: -3, gz: 1 }, { gx: 2, gz: -1 }));
  step('unlock police car', S.unlockCar('police'));
  step('words', (S.recordWord('Red light'), S.recordWord('Red light'), S.recordWord('Tunnel'), true));
  step('math x4', (S.recordMath(true), S.recordMath(true), S.recordMath(true), S.recordMath(true), true));
  step('trips dump', (() => { for (let i = 0; i < 7; i++) S.recordTrip('dump', ['engine', 'wheel', 'headlight', 'bumper']); return acc.carCare.dump; })());
  return { log, stars: acc.totalStars, peak: acc.starPeak };
});
console.log('  操作', JSON.stringify(built.log.map(([n, v]) => `${n}:${typeof v === 'object' ? JSON.stringify(v) : v}`)));
ok('小镇: 3 栋房含 1 栋 50 星新楼 + 换色/装饰/转向/搬家都写入',
  built.log.find(([n]) => n === 'addHouse police')[1] === 3 && built.log.find(([n]) => n === 'decor tree')[1] === true && built.log.find(([n]) => n === 'turn')[1] === true,
  `stars ${built.stars} peak ${built.peak}`);
ok('车况: 出车 7 次后自卸车坏了大件', built.log.find(([n]) => n === 'trips dump')[1].broken.includes('engine'), JSON.stringify(built.log.find(([n]) => n === 'trips dump')[1]));

/* ---------- 3) 天气大冒险：真实结算一关，看分数/徽章/进度是否落盘 ---------- */
await page.evaluate(() => document.querySelector('#siteTask').click()); await wait(350);
await page.evaluate(() => document.querySelector('#taskAdv').click()); await wait(900);
await page.evaluate(() => [...document.querySelectorAll('#advLevels .advLv')].find((b) => b.dataset.id === 'typhoon').click()); await wait(250);
await page.evaluate(() => { const b = [...document.querySelectorAll('#advCarGrid button')].find((x) => x.querySelector('span').textContent === '小轿车'); b.click(); }); await wait(1200);
const adv = await page.evaluate(() => {
  const a = window.__t.adventure, acc = window.__t.account;
  const before = acc.totalStars;
  a.startRoad();
  a.stars = 7;
  a.traffic = { hide() {} };
  a.landmarks ||= [];
  a.finishRoad();
  return { before, after: acc.totalStars, best: acc.stars.typhoon, badges: acc.badges.slice(), unlocked: acc.unlocked, last: acc.lastCity };
});
console.log('  冒险结算', JSON.stringify(adv));
ok('大冒险: 星星、关卡最佳星、徽章、解锁进度、上次城市都保存',
  adv.after > adv.before && adv.best >= 1 && adv.badges.length >= 1 && adv.unlocked >= 2 && adv.last === 0,
  `+${adv.after - adv.before}★ best ${adv.best} unlocked ${adv.unlocked}`);
await page.evaluate(() => document.querySelector('#advQuit').click()); await wait(700);

/* ---------- 4) 水果大收集：结算一局，累计局数和车况保存 ---------- */
await page.evaluate(() => document.querySelector('#siteTask').click()); await wait(350);
await page.evaluate(() => document.querySelector('#taskFruit').click()); await wait(900);
const fruit = await page.evaluate(() => {
  const f = window.__t.fruit, acc = window.__t.account;
  const before = acc.totalStars;
  const carId = 'car';
  f.start([...Array(20).keys()].find((i) => acc.unlockedCars.includes('car') && i === 10) ?? 10);
  f.stars = 5; f.trucks = 1;
  f.finish();
  return { before, after: acc.totalStars, runs: acc.fruitRuns[carId] || 0, gain: f.gain };
});
console.log('  水果结算', JSON.stringify(fruit));
ok('水果大收集: 星星与出车局数保存', fruit.after > fruit.before && fruit.runs === 1, JSON.stringify(fruit));
await page.evaluate(() => window.__t.fruit.close()); await wait(700);

/* ---------- 5) 赛车：结算名次奖励保存 ---------- */
await page.evaluate(() => document.querySelector('#siteTask').click()); await wait(350);
await page.evaluate(() => document.querySelector('#taskRace').click()); await wait(900);
const race = await page.evaluate(() => {
  const r = window.__t.race, acc = window.__t.account;
  const before = acc.totalStars;
  r.start(10);
  r.player.done = 1; r.stars = 3;
  r.finish();
  const after = acc.totalStars;
  return { before, after, gain: after - before };
});
console.log('  赛车结算', JSON.stringify(race));
ok('赛车: 名次奖励星星保存', race.after - race.before === 13, JSON.stringify(race));
await page.evaluate(() => window.__t.race.close()); await wait(700);

/* ---------- 6) 救援：完成一单的星星保存 ---------- */
const rescue = await page.evaluate(async () => {
  const acc = window.__t.account;
  const before = acc.totalStars;
  window.__t.openRescue({});
  await new Promise((r) => setTimeout(r, 500));
  const rescue = window.__t.rescue;
  rescue.pay('done', 15);
  const after = acc.totalStars;
  rescue.close();
  return { before, after, got: rescue.got };
});
console.log('  救援结算', JSON.stringify(rescue));
ok('小镇救援: 奖励星星保存', rescue.after - rescue.before === 15, JSON.stringify(rescue));
await wait(700);

/* ---------- 7) 静音状态也存 ---------- */
await page.evaluate(() => { document.querySelector('#siteMute')?.click(); }); await wait(200);
await page.evaluate(() => { document.querySelector('#siteMute')?.click(); }); await wait(200);

/* ---------- 记下当前存档，然后关掉页面，用全新页面重新打开 ---------- */
const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), K);
const backupCode = await page.evaluate(() => window.__t.save.exportBackupCode());
console.log('  存档大小', JSON.stringify(saved).length, '字节，备份码', backupCode.length, '字符');
await page.close();

const p2 = await ctx.newPage();
hook(p2);
await p2.goto(base); await p2.waitForTimeout(1500);
await p2.click('#start'); await p2.waitForTimeout(1100);
const loaded = await p2.evaluate(() => window.__t.account);
const keys = ['driverName', 'named', 'unlocked', 'stars', 'badges', 'gears', 'muted', 'totalStars', 'starPeak', 'unlockedCars', 'wordMastery', 'mathLevel', 'mathStreak', 'builtHouses', 'townGrid', 'carCare', 'fruitRuns', 'lastCity'];
// 只比内容，不比键的顺序
const stable = (v) => JSON.stringify(v, (k, val) => (val && typeof val === 'object' && !Array.isArray(val)
  ? Object.fromEntries(Object.keys(val).sort().map((x) => [x, val[x]])) : val));
const diffs = [];
for (const k of keys) {
  const a = stable(saved[k]), b = stable(loaded[k]);
  if (a !== b) diffs.push(`${k}: ${a?.slice(0, 80)} != ${b?.slice(0, 80)}`);
}
ok('重新打开后 18 项存档字段逐项一致', diffs.length === 0, diffs.join(' | ') || keys.length + ' 项');

/* ---------- 8) 小镇按存档重建：房子外观、朝向、路、坑洼地 ---------- */
const town = await p2.evaluate(() => {
  const s = window.__t.site, acc = window.__t.account;
  const keys = [...s.blocks.keys()];
  const info = (k) => {
    const b = s.blocks.get(k);
    if (!b?.h) return null;
    return { t: b.h.t, c: b.h.c, w: b.h.w, d: b.h.d, r: b.h.r, yaw: +b.yaw.toFixed(2), kids: b.house.children.length };
  };
  const houseCells = acc.builtHouses.map((h) => `${h.gx},${h.gz}`);
  return {
    houseCells,
    cabin: info('-2,-1'), bakery: info('2,-1'), police: info('5,1'),
    road: s.blocks.get('5,0')?.kind, flat: s.blocks.get('1,-1')?.kind,
    blocks: keys.length,
    stars: document.querySelector('#siteStars')?.textContent || '',
  };
});
console.log('  小镇重建', JSON.stringify(town));
ok('小镇: 3 栋房按存档重建且外观/朝向/装饰都在',
  town.houseCells.length === 3 && town.cabin?.t === 'cabin' && town.cabin.c === 'blue' && town.cabin.w === 'mint'
  && town.cabin.d?.join(',') === 'flowers,tree' && town.cabin.r === 2 && Math.abs(town.cabin.yaw - Math.PI) < 0.01
  && town.bakery?.t === 'bakery' && town.police?.t === 'police',
  JSON.stringify({ cabin: town.cabin, bakery: town.bakery, police: town.police?.t }));
ok('小镇: 新修的路和压平的坑洼地都还在', town.road === 'road' && town.flat === 'f', `road=${town.road} flat=${town.flat}`);
ok('小镇: 顶部星星数与存档一致', town.stars.includes(String(saved.totalStars)), town.stars);

/* ---------- 9) 各游戏界面按存档恢复：关卡星星、坏车标记、车库里坏零件 ---------- */
const ui = await p2.evaluate(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  document.querySelector('#siteTask').click(); await wait(300);
  document.querySelector('#taskAdv').click(); await wait(900);
  const lv = document.querySelector('#advLevels .advLv[data-id="typhoon"]');
  const brokenBtn = [...document.querySelectorAll('#advCarGrid button.broken')].map((b) => b.querySelector('span').textContent);
  const out = { lvStars: lv?.querySelector('.lvStars')?.textContent || '', brokenBtn, on: document.querySelector('#advLevels .advLv.on')?.dataset.id };
  document.querySelector('#advExit').click(); await wait(600);
  return out;
});
console.log('  界面恢复', JSON.stringify(ui));
ok('大冒险界面: 记住上次城市、关卡星级、趴窝车打上 🔧', ui.on === 'typhoon' && ui.lvStars.includes('★') && ui.brokenBtn.some((n) => n.includes('自卸车')), JSON.stringify(ui));

/* ---------- 10) 备份码能还原出同样的存档 ---------- */
const backup = await p2.evaluate((code) => {
  const raw = atob(code.replace(/^QIA1-/, ''));
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  const d = JSON.parse(new TextDecoder().decode(bytes));
  const st = (v) => JSON.stringify(v, (k, val) => (val && typeof val === 'object' && !Array.isArray(val)
    ? Object.fromEntries(Object.keys(val).sort().map((x) => [x, val[x]])) : val));
  return { same: st(d.builtHouses) === st(window.__t.account.builtHouses) && d.totalStars === window.__t.account.totalStars, houses: d.builtHouses.length };
}, backupCode);
ok('备份码包含完整小镇与进度', backup.same && backup.houses === 3, JSON.stringify(backup));

ok('无报错', errors.length === 0, errors.slice(0, 6).join(' | '));
await browser.close();
server.close();
