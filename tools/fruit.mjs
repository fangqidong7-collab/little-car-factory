// 水果大收集自检。用法：node tools/fruit.mjs [只跑哪几段，如 rules,play,sizes,perf]
// rules 用钩子加速时间查规则；play 用真实触摸按正常速度玩满一局；sizes 五种屏幕截图和按钮大小；perf 满载 + CPU 降速 4 倍
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const only = (process.argv[2] || 'rules,play,sizes,perf').split(',');
const exe = path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const out = path.join(root, 'tools', 'fruit-shots');
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const ok = (name, v, more = '') => { console.log(name, v ? 'OK' : 'FAIL', more); if (!v) process.exitCode = 1; };
const K = 'qiaqia_adventure_v1';
const errors = [];

async function open(width, height, save = {}, more = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, deviceScaleFactor: 2, ...more });
  const page = await ctx.newPage();
  // 桌面 Chromium 的 touchscreen.tap 在软件 WebGL 慢帧下会超时；点击统一走 DOM click，
  // 真实手指操控由 play 段的 CDP dispatchTouchEvent 单独覆盖
  page.tap = async (sel) => page.evaluate((s) => document.querySelector(s)?.click(), sel);
  page.on('pageerror', (e) => errors.push(e.stack.slice(0, 400)));
  page.on('console', (m) => m.type() === 'error' && !/GL Driver Message/.test(m.text()) && errors.push(m.text().slice(0, 300)));
  page.on('requestfailed', (r) => { if (!/ERR_ABORTED/.test(r.failure()?.errorText || '')) errors.push(`加载失败 ${r.url().slice(-60)}`); });
  await page.goto('file://' + path.join(root, 'index.html') + '#test');
  await page.evaluate(([k, s]) => localStorage.setItem(k, JSON.stringify({ named: true, driverName: '小月亮', ...s })), [K, save]);
  await page.reload(); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('#start').click()); await page.waitForTimeout(400);
  // 加速用：driver 每一步决定往哪开（null 表示不碰方向）
  await page.evaluate(() => {
    window.go = (sec, driver) => {
      const f = window.__t.fruit; const old = f.want;
      if (driver) f.want = () => driver(f);
      for (let i = 0; i < sec * 60 && (f.phase === 'run' || f.phase === 'count'); i++) f.step(1 / 60);
      f.want = old;
    };
    window.greedy = (f) => { let b = null; let m = 1e9; for (const i of f.items) { const d = Math.hypot(i.x - f.head.x, i.z - f.head.z); if (d < m) { m = d; b = i; } } return b && Math.atan2(b.z - f.head.z, b.x - f.head.x); };
    window.feed = (ids) => { const f = window.__t.fruit; for (const id of ids) { f.inv = 9;  f.addFruit(id, { x: 0, z: 0 }); f.eat(f.items[f.items.length - 1]); window.go(0.7); } };
  });
  return { ctx, page, wait: (ms) => page.waitForTimeout(ms), shot: (n) => page.screenshot({ path: path.join(out, `${n}.png`) }), save: () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), K) };
}
const enter = async (g, car = 0) => { await g.page.tap('#siteTask'); await g.wait(200); await g.page.tap('#taskFruit'); await g.wait(400); if (car !== null) { await g.page.locator('#fruitGrid button').nth(car).click(); await g.wait(200); } };
const st = (g) => g.page.evaluate(() => { const f = window.__t.fruit; return { active: f.active, phase: f.phase, paused: f.paused, left: f.left, a: f.head?.a, x: f.head?.x, z: f.head?.z, carts: f.carts().length, trucks: f.trucks, inTow: f.train.filter((t) => t.type === 'truck').length, total: f.total(), stars: f.stars, gain: f.gain, finger: f.finger ?? null }; });

/* ---------- 规则 ---------- */
if (only.includes('rules')) {
  const g = await open(1280, 800, { totalStars: 10, carCare: { fire: { trips: 7, broken: ['engine'] } }, fruitRuns: { dump: 'x', nope: 2, car: 7, mixer: 2, crane: -1 } });
  const { page, wait, save } = g;
  // 入口和返回
  await page.tap('#siteTask'); await wait(300);
  ok('出任务先二选一', await page.locator('#taskAdv').isVisible() && await page.locator('#taskFruit').isVisible());
  await page.tap('#taskClose'); await wait(100);
  ok('关掉还在小镇', await page.evaluate(() => window.__t.site.active) && !(await page.locator('#taskPick').isVisible()));
  await page.tap('#siteTask'); await page.tap('#taskAdv'); await wait(600);
  ok('进天气大冒险', await page.evaluate(() => window.__t.adventure.active && !window.__t.site.active));
  await page.tap('#advExit'); await wait(400);
  ok('大冒险退出回小镇', await page.evaluate(() => window.__t.site.active && document.body.classList.contains('building')));
  await enter(g, null);
  ok('进水果大收集选车', (await st(g)).phase === 'pick');
  await page.tap('#fruitExit'); await wait(300);
  ok('选车页退出回小镇', await page.evaluate(() => window.__t.site.active && !window.__t.fruit.active));
  // 趴窝和没解锁的车
  await enter(g, null);
  ok('趴窝的车有扳手', await page.locator('#fruitGrid button').nth(8).evaluate((b) => b.classList.contains('broken')));
  await page.locator('#fruitGrid button').nth(11).click(); await wait(100);
  ok('星星不够，没解锁的车开不了', (await st(g)).phase === 'pick' && (await save())?.totalStars === 10);
  await page.locator('#fruitGrid button').nth(8).click(); await wait(400);
  ok('点趴窝的车先去修', await page.evaluate(() => !window.__t.fruit.active && window.__t.repair?.env.id === 'fire'));
  await page.evaluate(() => { const r = window.__t.repair; const a = r.env; r.stop?.(); return a; });
  await page.evaluate((k) => { const s = JSON.parse(localStorage.getItem(k)); s.carCare = {}; localStorage.setItem(k, JSON.stringify(s)); }, K);
  await page.reload(); await g.ctx.close();
}
if (only.includes('rules')) {
  const g = await open(1280, 800, { fruitRuns: { dump: 'x', nope: 2, car: 7, mixer: 2, crane: -1, fire: 1.5 } });
  const { page, wait, save } = g;
  await enter(g);
  ok('先倒数', (await st(g)).phase === 'count');
  await page.evaluate(() => { window.go(3.7); window.__t.fruit.items.slice().forEach((i) => i.m.removeFromParent()); });
  let r = await page.evaluate(() => {
    const f = window.__t.fruit; const o = {};
    const wipe = () => { f.items.forEach((i) => i.m.removeFromParent()); f.items = []; f.wantFruits = () => 0; f.starIn = 1e9; };
    wipe();
    // 转向是平滑的，会转到想去的方向；松手保持
    f.head.x = 0; f.head.z = 0; const a0 = f.head.a;
    window.go(0.1, () => 1.2); o.soft = Math.abs(f.head.a - a0) < 0.25; window.go(1.2, () => 1.2); o.turned = Math.abs(f.head.a - 1.2) < 0.08;
    window.go(0.4); o.kept = Math.abs(f.head.a - 1.2) < 0.15;
    // 护栏：正对着撞也会滑开，一直在场内、一直在走
    let inside = true; let stuck = 0;
    for (const a of [0, Math.PI, 1.57, -1.57, 0.78, 2.4, -0.78, -2.4]) for (let k = 0; k < 240; k++) { const { x, z } = f.head; window.go(1 / 60, () => a); if (Math.abs(f.head.x) > f.X - 1.6 || Math.abs(f.head.z) > f.Z - 1.6) inside = false; if (Math.hypot(f.head.x - x, f.head.z - z) < 0.004) stuck++; }
    o.inside = inside; o.stuck = stuck; o.phase = f.phase;
    let still = 0; f.left = 60; f.head.a = 0; for (let k = 0; k < 600; k++) { const { x, z } = f.head; window.go(1 / 60); if (Math.hypot(f.head.x - x, f.head.z - z) < 0.004) still++; } o.still = still;
    f.train.forEach((t) => t.g.removeFromParent()); f.train = []; f.left = 60;
    // 挂斗和合体
    window.go(2, () => 0.3);
    window.feed(['apple']); o.one = f.carts().length === 1 && f.train[0].ids[0] === 'apple';
    window.feed(['pear', 'apple']); o.merged = f.carts().length === 0 && f.trucks === 1 && f.train[0].ids.join() === 'apple,pear,apple' && f.train[0].loads.length === 3;
    const count = (t) => { const c = t.g.children[0].geometry.attributes.color.array; const s = []; for (let i = 0; i < c.length; i += 3) { const m = Math.max(c[i], c[i + 1], c[i + 2]); const v = [0, 1, 2].map((k) => c[i + k] / m); if (!s.some((q) => q.every((x, k) => Math.abs(x - v[k]) < 0.06))) s.push(v); } return s; };
    const mixed = count(f.train[0]);
    window.feed(['grape', 'grape', 'grape']); const pure = count(f.train[1]);
    o.colors = [mixed.length, pure.length];
    return o;
  });
  ok('转向平滑，松手保持方向', r.soft && r.turned && r.kept, JSON.stringify(r));
  ok('护栏：滑开、不出界、不卡住、不结束', r.inside && r.stuck <= 2 && r.still === 0 && r.phase === 'run');
  ok('吃 1 个挂 1 节，斗里是刚吃的', r.one);
  ok('满 3 节合成 1 辆，装着那 3 个', r.merged);
  ok('混搭比纯色多一种颜色', r.colors[0] === r.colors[1] + 1, r.colors.join(' / '));
  // 6 辆上限
  r = await page.evaluate(() => {
    const f = window.__t.fruit; f.left = 60;
    f.leaving.forEach((l) => l.g.removeFromParent()); f.leaving = [];
    const first = f.train[0].g;
    for (let k = 0; k < 5; k++) window.feed(['banana', 'orange', 'peach']);
    const o = { made: f.trucks, tow: f.train.filter((t) => t.type === 'truck').length, leaving: f.leaving.length + (first.parent ? 0 : 1), total: f.total(), firstGone: !f.train.some((t) => t.g === first) };
    f.left = 60; window.go(6, () => f.time); o.gone = !first.parent && f.leaving.length === 0; return o;
  });
  ok('第 7 辆合成时，最早的先开走，仍算成绩', r.made === 7 && r.tow === 6 && r.leaving === 1 && r.firstGone && r.gone && r.total === 21, JSON.stringify(r));
  // 碰车尾：真的绕圈去撞
  r = await page.evaluate(() => {
    const f = window.__t.fruit; const o = {}; f.left = 60;
    window.feed(['apple', 'pear']); f.left = 60; f.inv = 0; f.touching = false; f.items.forEach((i) => i.m.removeFromParent()); f.items = [];
    let hits = 0; const old = f.hitTail; f.hitTail = function hit() { hits++; old.call(this); };
    const tow = f.train.filter((t) => t.type === 'truck').length;
    const at = (n) => { const t = f.train[n].g.position; return Math.atan2(t.z - f.head.z, t.x - f.head.x); };
    for (let k = 0; k < 1500 && !hits; k++) window.go(1 / 60, () => at(4));
    o.hit = hits === 1; o.lost = f.carts().length === 1; o.tow = f.train.filter((t) => t.type === 'truck').length === tow; o.drop = f.items.map((i) => i.type).join(); 
    const c = f.carts().length; window.go(1.2, () => at(4)); o.guard = hits === 1 && f.carts().length >= c;
    f.left = 60; for (let k = 0; k < 1800 && f.items.length; k++) window.go(1 / 60, () => { const i = f.items[0]; return i ? Math.atan2(i.z - f.head.z, i.x - f.head.x) : 0; });
    o.back = f.items.length === 0; 
    f.carts().forEach((t) => { f.train.splice(f.train.indexOf(t), 1); t.g.removeFromParent(); }); f.goals(); f.left = 60; f.inv = 0; const n = f.train.length; hits = 0;
    for (let k = 0; k < 1500 && !hits; k++) window.go(1 / 60, () => at(4));
    o.safe = hits === 1 && f.train.length === n && f.phase === 'run'; f.hitTail = old; return o;
  });
  ok('碰车尾只掉 1 节、小货车不掉、有无敌时间', r.hit && r.lost && r.tow && r.guard && r.drop === 'pear', JSON.stringify(r));
  ok('掉下的水果能捡回来', r.back);
  ok('没有小拖斗时只弹一下', r.safe, JSON.stringify(r));
  // 直线开、转最急的弯，都不会误碰
  r = await page.evaluate(() => { const f = window.__t.fruit; let hits = 0; const old = f.hitTail; f.hitTail = () => hits++; f.train.splice(1).forEach((t) => t.g.removeFromParent()); f.goals(); window.go(1); window.feed(['apple']); f.inv = 0; f.left = 60; window.go(2); const to = f.head.a + Math.PI * 0.95; window.go(3, () => to); const n = hits; f.hitTail = old; return n; });
  ok('直线开、急掉头不误判', r === 0, r);
  await page.tap('#fruitExit'); await wait(100); await page.tap('#fruitQuit'); await wait(300);
  let d = await save();
  ok('中途退出不发星、不计局数', !d.totalStars && d.fruitRuns.dump !== 1 && await page.evaluate(() => window.__t.site.active), JSON.stringify(d.fruitRuns));

  // 整局：星星和出车次数
  const round = async (driver) => { await page.evaluate((x) => { window.go(3.7); window.go(61, x === 'greedy' ? window.greedy : x === 'idle' ? null : (f) => Math.sin(Math.floor(f.time / 1.7) * 12.9) * 3.1); }, driver); return st(g); };
  await page.evaluate(() => { delete window.__t.fruit.wantFruits; });
  await enter(g);
  const a = await round('greedy');
  d = await save();
  ok('会玩的孩子，不超过 20 颗', a.phase === 'done' && a.gain <= 20 && d.totalStars === a.gain, JSON.stringify({ 水果: a.total, 小货车: a.trucks, 星: a.gain }));
  ok('第 1 局只记局数，乱的局数已清掉', JSON.stringify(d.fruitRuns) === '{"mixer":2,"dump":1}' && !d.carCare.dump, JSON.stringify(d.fruitRuns));
  await page.evaluate(() => { const f = window.__t.fruit; const t = f.trucks; f.start(0); f.count = 0; f.step(0.01); f.trucks = 40; f.stars = 6; f.left = 0.01; f.step(0.02); });
  ok('星星封顶 20', (await st(g)).gain === 20);
  d = await save(); ok('第 2 局', d.fruitRuns.dump === 2 && !d.carCare.dump);
  await page.reload(); await wait(1300); await page.evaluate(() => document.querySelector('#start').click()); await wait(300);
  await page.tap('#bankBackup', { timeout: 500 }).catch(() => {});
  await page.evaluate(() => { window.go = (sec, dr) => { const f = window.__t.fruit; const o = f.want; if (dr) f.want = () => dr(f); for (let i = 0; i < sec * 60 && f.phase !== 'done'; i++) f.step(1 / 60); f.want = o; }; });
  await enter(g); 
  const lazy = await round('random'); d = await save();
  ok('重开后接着数，满 3 局算出车 1 次', d.carCare.dump?.trips === 1 && !d.fruitRuns.dump, JSON.stringify([d.carCare, d.fruitRuns]));
  const gains = [lazy.gain];
  for (let k = 0; k < 7; k++) { await page.evaluate(() => window.__t.fruit.start(10)); gains.push((await round('random')).gain); }
  await page.evaluate(() => window.__t.fruit.start(10)); const idle = await round('idle');
  gains.sort((x, y) => x - y);
  console.log('随便乱开 8 局的星星', gains.join(' '), '；完全不碰', idle.gain);
  ok('随便玩也有 8 颗左右', gains[4] >= 7 && gains[7] <= 20);
  // 备份码
  const code = await page.evaluate(async (k) => { const s = JSON.parse(localStorage.getItem(k)); s.fruitRuns = { dump: 2, car: 9 }; return 'QIA1-' + btoa(unescape(encodeURIComponent(JSON.stringify(s)))); }, K);
  await page.tap('#fruitHome'); await wait(300); await page.evaluate(() => { window.__t.site.close(); window.__t.goFactory(0); }); await wait(300);
  await page.tap('#bankBackup'); await page.fill('#backupCode', code); await page.tap('#backupImport');
  d = await save(); ok('备份码带回局数，非法值清掉', d.fruitRuns.dump === 2 && !d.fruitRuns.car, JSON.stringify(d.fruitRuns));
  await page.tap('#backupClose');
  await g.ctx.close();

  // 结算时弄坏零件
  const h = await open(1280, 800, { totalStars: 50, fruitRuns: { dump: 2, mixer: 2 }, carCare: { dump: { trips: 6, broken: ['headlight'] }, mixer: { trips: 2, broken: [] } } });
  await enter(h, 5); await h.page.evaluate(() => { window.go(3.7); window.go(61, window.greedy); }); await h.wait(300);
  ok('第 3 次出车坏小件：提示，还能再来', await h.page.locator('#fruitCare').isVisible() && await h.page.locator('#fruitFix').isVisible(), await h.page.textContent('#fruitCare span'));
  await h.page.tap('#fruitAgain'); await h.wait(200); ok('小故障能再来一局', (await st(h)).phase === 'count');
  await h.page.tap('#fruitExit'); await h.page.tap('#fruitQuit'); await h.wait(300);
  await enter(h, 0); await h.page.evaluate(() => { window.go(3.7); window.go(61, window.greedy); }); await h.wait(300);
  await h.shot('done-broken'); console.log('趴窝提示', await h.page.textContent('#fruitCare span'));
  await h.page.tap('#fruitAgain'); await h.wait(400);
  ok('趴窝后再来一局会先去修', await h.page.evaluate(() => !window.__t.fruit.active && window.__t.repair?.env.id === 'dump'));
  // 修好（直接用修车的收尾回调）后接着开新的一局
  await h.page.evaluate(() => { const r = window.__t.repair; r.env.onDone(); }); await h.wait(300);
  ok('修完接着开一局', (await st(h)).phase === 'count');
  await h.ctx.close();
}

/* ---------- 真实触摸，正常速度玩满一局 ---------- */
if (only.includes('play')) {
  const g = await open(1280, 800);
  const { page, wait, shot, save } = g;
  const cdp = await g.ctx.newCDPSession(page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0, r = 12]) => ({ x, y, id, radiusX: r, radiusY: r })) });
  await enter(g); await page.waitForFunction(() => window.__t.fruit.phase === 'run', null, { timeout: 25000 });
  const t0 = Date.now();
  // 手指放在最近的水果上，像孩子一样每 0.25 秒挪一次
  const aim = () => page.evaluate(() => {
    const f = window.__t.fruit; if (f.phase !== 'run') return null;
    const T = window.__t.THREE; let b = null; let m = 1e9;
    for (const i of f.items) { const d = Math.hypot(i.x - f.head.x, i.z - f.head.z); const turn = Math.abs(Math.atan2(Math.sin(Math.atan2(i.z - f.head.z, i.x - f.head.x) - f.head.a), Math.cos(Math.atan2(i.z - f.head.z, i.x - f.head.x) - f.head.a))); if (d + turn * 3 < m) { m = d + turn * 3; b = i; } }
    const v = new T.Vector3(b.x, 0, b.z).project(f.camera);
    return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight];
  });
  let p = await aim(); await touch('touchStart', [p]);
  let n = 0; let pausedOk = null;
  const shots = { 12: 'play-1', 30: 'play-2', 45: 'play-3' };
  while (p) {
    await wait(250); n++;
    const s = Math.round((Date.now() - t0) / 1000);
    if (shots[s]) { await shot(shots[s]); delete shots[s]; }
    if (n % 24 === 0) { await touch('touchEnd', []); await wait(150); p = await aim(); if (p) await touch('touchStart', [p]); } else { p = await aim(); if (p) await touch('touchMove', [p]); }
    if (n === 60) { // 切到后台 3 秒：时间停住，手指松开
      await touch('touchCancel', []);
      const a = await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); return window.__t.fruit.left; });
      await wait(3000);
      const b = await st(g); await shot('pause'); pausedOk = b.paused && Math.abs(b.left - a) < 0.02 && b.finger === null;
      await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
      await wait(300); pausedOk = pausedOk && (await st(g)).paused; // 回来后等孩子点继续
      await page.tap('#fruitResume'); await wait(100); p = await aim(); if (p) await touch('touchStart', [p]);
    }
  }
  const used = (Date.now() - t0) / 1000;
  await touch('touchEnd', []);
  await wait(600); await shot('done');
  const s = await st(g);
  ok('真实触摸玩满一局', s.phase === 'done' && s.total >= 9 && (await save()).fruitRuns.dump === 1, JSON.stringify({ 用时: used.toFixed(1), 水果: s.total, 小货车: s.trucks, 路上星: s.stars, 得星: s.gain }));
  ok('切后台暂停，回来等点继续', pausedOk);

  // 多指、手掌、滑出屏幕、系统打断
  await page.tap('#fruitAgain'); await page.waitForFunction(() => window.__t.fruit.phase === 'run');
  const want = () => page.evaluate(() => { const f = window.__t.fruit; return { finger: f.finger ?? null, n: f.pointers.size, want: f.want() }; });
  const c = async (x, z) => page.evaluate(([a, b]) => { const f = window.__t.fruit; const v = new window.__t.THREE.Vector3(f.head.x + a, 0, f.head.z + b).project(f.camera); return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]; }, [x, z]);
  const near = (v, a, tol = 0.25) => v !== null && Math.abs(Math.atan2(Math.sin(v - a), Math.cos(v - a))) < tol;
  const up = await c(0, -5);
  await touch('touchStart', [up]); let w = await want(); ok('手指在上方，就往上转', near(w.want, -Math.PI / 2), JSON.stringify(w));
  await touch('touchStart', [up, [1000, 700, 1, 70]]); let w2 = await want(); ok('手掌搭上来不抢方向', w2.finger === w.finger && w2.n === 2);
  await touch('touchEnd', [up]); w2 = await want(); ok('手指抬起、手掌还在：保持方向', w2.want === null && w2.n === 1);
  await touch('touchEnd', []); ok('都抬起后没有残留', (await want()).n === 0);
  await touch('touchStart', [[640, 400]]); await touch('touchMove', [[1279, 400]]); await touch('touchMove', [[1400, 420]]); w = await want(); ok('手指滑出屏幕不报错、仍往那边', w.want !== null && Math.abs(w.want) < 1.2, JSON.stringify(w)); await touch('touchEnd', []);
  ok('滑出后抬起不卡方向', (await want()).n === 0 && (await want()).want === null);
  await touch('touchStart', [[300, 300]]); await touch('touchCancel', []); ok('系统打断不卡方向', (await want()).n === 0);
  const on = await c(0.4, 0.3); await touch('touchStart', [on]); ok('手指压在车头上：保持方向不抖', (await want()).want === null); await touch('touchEnd', []);
  // 鼠标和方向键
  await page.mouse.move(...await c(6, 0)); await page.mouse.down(); ok('鼠标按住能转', near((await want()).want, 0, 0.3)); await page.mouse.up(); ok('鼠标松开保持', (await want()).want === null);
  await page.keyboard.down('ArrowDown'); ok('方向键', near((await want()).want, Math.PI / 2)); await page.keyboard.up('ArrowDown');
  ok('页面没有滚动或缩放', await page.evaluate(() => scrollX === 0 && scrollY === 0 && (!window.visualViewport || visualViewport.scale === 1)));

  // 转屏：不重开、不丢进度，马上重新适配
  await page.evaluate(() => { window.feed(['apple', 'grape', 'banana', 'pear']); });
  const before = await st(g); await page.setViewportSize({ width: 800, height: 1280 }); await wait(250);
  const after = await st(g); await shot('rotate');
  const inView = await page.evaluate(() => { const f = window.__t.fruit; const T = window.__t.THREE; return [[1, 1], [1, -1], [-1, 1], [-1, -1]].every(([a, b]) => { const v = new T.Vector3(a * f.X, 0, b * f.Z).project(f.camera); return Math.abs(v.x) <= 1.01 && Math.abs(v.y) <= 1.01; }); });
  ok('转屏不重开、不丢进度、整块场地都在', after.phase === 'run' && after.trucks === before.trucks && after.carts === before.carts && before.left - after.left < 1.5 && inView);
  await touch('touchStart', [[400, 300]]); w = await want(); const dir = await page.evaluate(() => { const f = window.__t.fruit; const T = window.__t.THREE; const a = f.want(); const p = (d) => { const v = new T.Vector3(f.head.x + Math.cos(a) * d, 0, f.head.z + Math.sin(a) * d).project(f.camera); return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]; }; const [x0, y0] = p(0); const [x1, y1] = p(2); return Math.abs(Math.atan2(y1 - y0, x1 - x0) - Math.atan2(300 - y0, 400 - x0)); });
  ok('竖屏下手指方向也对', dir < 0.15 || Math.abs(dir - Math.PI * 2) < 0.15, dir.toFixed(3)); await touch('touchEnd', []);
  await g.ctx.close();
}

/* ---------- 五种屏幕 ---------- */
if (only.includes('sizes')) for (const [w, h] of [[1280, 800], [800, 1280], [1024, 768], [390, 844], [844, 390]]) {
  const g = await open(w, h, { totalStars: 30, carCare: { fire: { trips: 7, broken: ['engine'] }, mixer: { trips: 2, broken: [] } }, fruitRuns: { mixer: 2 } });
  const { page, wait, shot } = g; const n = `${w}x${h}`; const min = Math.min(w, h) < 560 ? 48 : 64;
  // 看得见的按钮够大、都在屏幕里、互相不挤
  const buttons = (sel) => page.evaluate(([s, m]) => { const bad = []; document.querySelectorAll(s).forEach((b) => { const r = b.getBoundingClientRect(); if (!r.width) return; if (r.width < m || r.height < m) bad.push(`${b.id || b.textContent} ${Math.round(r.width)}x${Math.round(r.height)}`); if (!b.closest('#fruitGrid') && (r.left < 0 || r.top < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)) bad.push(`${b.id} 出屏幕`); if (b.scrollWidth > b.clientWidth + 2) bad.push(`${b.id || b.textContent} 字被挤`); }); return bad; }, [sel, min]);
  let bad = [];
  await page.tap('#siteTask'); await wait(300); await shot(`${n}-1-task`); bad.push(...await buttons('#taskPick button'));
  await page.tap('#taskFruit'); await wait(500); await shot(`${n}-2-pick`); bad.push(...await buttons('#fruitUI button'));
  await page.locator('#fruitGrid button').nth(5).click(); await wait(500); await shot(`${n}-3-count`);
  await page.evaluate(() => { window.go(3.7); window.go(22, window.greedy); }); await wait(300); await shot(`${n}-4-run`); bad.push(...await buttons('#fruitUI button'));
  const hud = await page.evaluate(() => { const r = [...document.querySelectorAll('#fruitExit,.frPill')].map((e) => e.getBoundingClientRect()); const f = window.__t.fruit; const T = window.__t.THREE; const top = Math.min(...[-1, 1].flatMap((a) => [-1, 1].map((b) => { const v = new T.Vector3(a * f.X, 1.2, b * f.Z).project(f.camera); return ((1 - v.y) / 2) * innerHeight; }))); return { inside: r.every((x) => x.left >= 0 && x.right <= innerWidth), apart: r.every((x, i) => i === 0 || x.left >= r[i - 1].right), clear: Math.max(...r.map((x) => x.bottom)) <= top + 1 }; });
  await page.evaluate(() => window.go(26, window.greedy)); await wait(300); await shot(`${n}-5-full`);
  await page.tap('#fruitExit'); await wait(200); await shot(`${n}-6-pause`); bad.push(...await buttons('#fruitPause button')); await page.tap('#fruitResume');
  await page.evaluate(() => window.go(20, window.greedy)); await wait(400); await shot(`${n}-7-done`); bad.push(...await buttons('#fruitDone button'));
  const box = await page.evaluate(() => { const b = document.querySelector('#fruitDone .frBox'); return b.scrollHeight <= b.clientHeight + 2; });
  ok(`${n} 按钮够大、不挤、不出屏`, !bad.length, [...new Set(bad)].join('；'));
  ok(`${n} 倒计时不挡场地`, hud.inside && hud.apart && hud.clear, JSON.stringify(hud)); ok(`${n} 结算一屏放下`, box);
  await g.ctx.close();
}

/* ---------- 满载帧率 ---------- */
if (only.includes('perf')) {
  const g = await open(1280, 800); const { page, wait, shot } = g;
  await enter(g); await page.evaluate(() => { window.go(3.7); for (let i = 0; i < 6; i++) window.feed(['apple', 'grape', 'peach']); window.feed(['orange', 'pear']); window.__t.fruit.left = 60; });
  const cdp = await g.ctx.newCDPSession(page);
  const run = async (rate) => {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate }); await wait(1500);
    return page.evaluate(() => new Promise((done) => { const f = window.__t.fruit; f.left = 60; f.want = () => f.time * 0.9; const t = []; let last = performance.now(); const start = last; const r = window.__t.renderer; r.info.autoReset = true; let calls = 0; let tris = 0; const tick = () => { const n = performance.now(); t.push(n - last); last = n; calls = Math.max(calls, r.info.render.calls); tris = Math.max(tris, r.info.render.triangles); if (n - start < 8000) requestAnimationFrame(tick); else { t.sort((a, b) => a - b); done({ fps: Math.round((t.length / (n - start)) * 1000), p95: Math.round(t[Math.floor(t.length * 0.95)]), 最长: Math.round(t.at(-1)), calls, 万三角: Math.round(tris / 1e4), 省电档: f.level, 小货车: f.train.filter((x) => x.type === 'truck').length }); } }; requestAnimationFrame(tick); }));
  };
  console.log('满载 不降速', JSON.stringify(await run(1)));
  const slow = await run(4); console.log('满载 CPU 降速 4 倍', JSON.stringify(slow)); ok('降速 4 倍仍有 30 帧以上', slow.fps >= 30);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await shot('perf');
  // 反复进出不越积越多
  const mem = () => page.evaluate(() => ({ ...window.__t.renderer.info.memory }));
  // 只看水果大收集自己（小镇每次打开会重新载入停车楼照片，是原来就有的）
  await page.evaluate(() => { const f = window.__t.fruit; delete f.want; });
  const lap = async () => { await page.evaluate(() => { const f = window.__t.fruit; f.leave(); f.open(); f.start(0); window.go(3.7); window.go(30, window.greedy); }); await wait(400); };
  await lap(); await lap(); const m1 = await mem();
  for (let i = 0; i < 5; i++) await lap();
  const m2 = await mem(); ok('进出 5 次没有越积越多', m2.geometries < m1.geometries * 1.15 + 20 && m2.textures <= m1.textures + 2, `${JSON.stringify(m1)} → ${JSON.stringify(m2)}`);
  await g.ctx.close();
}

ok('控制台没有报错', !errors.length, [...new Set(errors)].join('\n'));
await browser.close();
