// 小镇主屏车流专项回归：转弯不倒退、不瞬移、死路原地掉头
import pw from 'playwright-core';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.VERIFY_BASE || 'file://' + path.join(ROOT, 'web', 'index.html') + '#test';
let pass = 0, fail = 0;
const ok = (name, yes, info = '') => {
  console.log(`${yes ? 'PASS' : 'FAIL'} ${name}${info ? ' | ' + info : ''}`);
  yes ? pass++ : fail++;
};

const browser = await pw.chromium.launch({
  executablePath: '/usr/bin/chromium',
  args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--allow-file-access-from-files',
    ...(BASE.startsWith('file:') ? ['--allow-file-access-from-files'] : [])],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
await page.goto(BASE, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => !!window.__t?.site, null, { timeout: 30000 });
await page.evaluate(() => document.querySelector('#start')?.click());
await page.waitForTimeout(500);

const res = await page.evaluate(() => {
  const s = window.__t.site;
  const acc = window.__t.account;
  const saved = { traffic: s.traffic, roadJob: s.roadJob, outOfView: s.outOfView, grid: acc.townGrid };
  s.roadJob = {}; // 暂停自动发车，避免干扰
  s.outOfView = () => false;

  function run(caseName, grid, frames) {
    acc.townGrid = grid;
    s.traffic = [];
    const rig = s.rigOf(0, false);
    s.map.add(rig.root);
    const c = { i: 0, rig, k: 0.7, gx: 0, gz: 0, dx: 1, dz: 0, t: 0, x: 0, z: 1.35, ox: 0, oz: 1.35, turnWait: 0, yaw: 0, speed: 6, hurt: false, hop: 0 };
    s.traffic.push(c);
    let prev = { x: c.x, z: c.z, dx: c.dx, dz: c.dz, yaw: c.yaw, turnWait: 0 };
    let turns = 0, backs = 0, jumps = 0, uTurns = 0, uTurnMove = 0, minAlong = 99, minDot = 99, maxStep = 0, afterUTurnOk = false;
    for (let f = 0; f < frames; f++) {
      s.driveTraffic(1 / 60);
      const mx = c.x - prev.x, mz = c.z - prev.z;
      const step = Math.hypot(mx, mz);
      const along = mx * c.dx + mz * c.dz;
      const dot = mx * Math.cos(c.yaw) + mz * (-Math.sin(c.yaw));
      const turned = c.dx !== prev.dx || c.dz !== prev.dz;
      if (turned) turns++;
      const uTurning = prev.turnWait > 0 || c.turnWait > 0;
      if (uTurning) {
        uTurnMove = Math.max(uTurnMove, step);
        if (along < -0.02) backs++; // 原地掉头允许横向贴道，但绝不沿行驶方向倒退
        if (prev.turnWait > 0 && c.turnWait === 0) afterUTurnOk = true;
      } else {
        minAlong = Math.min(minAlong, along);
        minDot = Math.min(minDot, dot);
        maxStep = Math.max(maxStep, step);
        if (along < -0.02 || dot < -0.02) backs++;
        if (step > 0.5) jumps++;
      }
      if (turned && c.dx === -prev.dx && c.dz === -prev.dz) uTurns++;
      prev = { x: c.x, z: c.z, dx: c.dx, dz: c.dz, yaw: c.yaw, turnWait: c.turnWait };
    }
    s.traffic = [];
    s.reset(rig);
    return { caseName, turns, backs, jumps, uTurns, uTurnMove: +uTurnMove.toFixed(3), minAlong: +minAlong.toFixed(3), minDot: +minDot.toFixed(3), maxStep: +maxStep.toFixed(3), afterUTurnOk };
  }

  // 场景 A：5×5 网格，必然多次 90° 转弯
  const gridA = {};
  for (let gx = -2; gx <= 2; gx++) for (let gz = -2; gz <= 2; gz++) gridA[`${gx},${gz}`] = 'r';
  const a = run('90度转弯', gridA, 900);
  // 场景 B：只有 (0,0) 与 (1,0) 两格，走到 (1,0) 只能掉头
  const b = run('死路掉头', { '0,0': 'r', '1,0': 'r' }, 240);

  acc.townGrid = saved.grid;
  s.outOfView = saved.outOfView;
  s.roadJob = saved.roadJob;
  s.traffic = saved.traffic;
  return { a, b };
});

console.log('90度转弯:', JSON.stringify(res.a));
ok('90° 转弯发生且无倒退/倒车', res.a.turns >= 1 && res.a.backs === 0, `turns=${res.a.turns} backs=${res.a.backs} minAlong=${res.a.minAlong} minDot=${res.a.minDot}`);
ok('90° 转弯无瞬间横跳/倒跳', res.a.jumps === 0 && res.a.maxStep <= 0.3, `maxStep=${res.a.maxStep}`);

console.log('死路掉头:', JSON.stringify(res.b));
ok('死路触发原地掉头（不倒车）', res.b.uTurns >= 1 && res.b.afterUTurnOk,
  `uTurns=${res.b.uTurns} 掉头横移=${res.b.uTurnMove}`);
ok('掉头后正常行驶无倒退', res.b.backs === 0 && res.b.jumps === 0, `backs=${res.b.backs} minAlong=${res.b.minAlong}`);
ok('无脚本报错', errors.length === 0, errors.join('; '));

console.log(`\n结果: ${pass}/${pass + fail} PASS`);
await browser.close();
process.exit(fail ? 1 : 0);
