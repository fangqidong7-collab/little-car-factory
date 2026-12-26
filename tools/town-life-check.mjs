// 局部自检：居民只在自家小径活动不进车道、不倒着走、房屋朝向可调、小镇可旋转
import { chromium } from 'playwright-core';
import path from 'node:path'; import os from 'node:os';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const exe = path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror ' + e.message.slice(0, 240)));
page.on('console', (m) => m.type() === 'error' && errors.push('console ' + m.text().slice(0, 240)));
const ok = (n, v, more = '') => { console.log(n, v ? 'OK' : 'FAIL', more); if (!v) process.exitCode = 1; };

const g = {};
for (let gx = -4; gx <= 4; gx++) g[`${gx},0`] = 'r';
for (let gz = -3; gz <= 3; gz++) if (gz) g[`0,${gz}`] = 'r';
const houses = [
  { t: 'cabin', c: 'red', gx: -1, gz: -1 },
  { t: 'bakery', c: 'red', gx: 1, gz: -1 },
  { t: 'cabin', c: 'blue', gx: -2, gz: 1 },
  { t: 'school', c: 'red', gx: 2, gz: 1 },
  { t: 'tower', c: 'yellow', gx: 1, gz: 2 },
];
for (const h of houses) g[`${h.gx},${h.gz}`] = 'l';
const save = { named: true, driverName: '恰恰', totalStars: 60, starPeak: 60, muted: true, gridV: 2, townGrid: g, builtHouses: houses };

await page.goto('file://' + path.join(root, 'index.html') + '#test');
await page.waitForTimeout(1200);
await page.evaluate((s) => localStorage.setItem('qiaqia_adventure_v1', JSON.stringify(s)), save);
await page.reload(); await page.waitForTimeout(1400);
await page.click('#start'); await page.waitForTimeout(600);

// 1) 房屋默认朝向最近的马路
const facings = await page.evaluate(() => window.__t.account.builtHouses.map((h) => ({ gx: h.gx, gz: h.gz, r: window.__t.site.blocks.get(`${h.gx},${h.gz}`)?.yard?.rotation.y })));
ok('北侧房子门朝南(路在南)', facings.find((f) => f.gx === -1 && f.gz === -1)?.r === 0, JSON.stringify(facings[0]));
ok('南侧房子门朝北(路在北)', facings.find((f) => f.gx === -2 && f.gz === 1)?.r === Math.PI, JSON.stringify(facings[2]));

// 2) 模拟 60 秒：居民不出自家院子、不进车道、不与车穿模、不倒着走
const life = await page.evaluate(() => {
  const s = window.__t.site;
  const dt = 1 / 60;
  let maxLocalDist = 0, minRoadDist = Infinity, minCarDist = Infinity, wrongFace = 0, faceChecks = 0, strolls = 0;
  const states = new Set();
  for (let f = 0; f < 3600; f++) {
    s.frameMap(dt);
    const e = s.camera.matrixWorld.elements;
    const right = { x: e[0], y: e[1], z: e[2] };
    for (const b of s.blocks.values()) {
      if (!b.pets) continue;
      for (const m of b.pets) {
        const w = m.userData.walk;
        states.add(w.st);
        const c = Math.cos(w.yaw), sn = Math.sin(w.yaw);
        const dx = m.position.x - b.x, dz = m.position.z - b.z;
        const lx = dx * c - dz * sn, lz = dx * sn + dz * c;
        maxLocalDist = Math.max(maxLocalDist, Math.abs(lx), Math.abs(lz));
        // 最近道路格中心距离（车在路中心 ±1.35m）
        let rd = Infinity;
        for (const rb of s.blocks.values()) if (rb.kind === 'road') rd = Math.min(rd, Math.hypot(m.position.x - rb.x, m.position.z - rb.z));
        minRoadDist = Math.min(minRoadDist, rd);
        for (const car of s.traffic) minCarDist = Math.min(minCarDist, Math.hypot(m.position.x - car.x, m.position.z - car.z));
        const prev = w.prevPos;
        if (prev) {
          const sx = (m.position.x - prev.x) * right.x + (m.position.z - prev.z) * right.z;
          if (Math.abs(sx) > 0.02) {
            faceChecks++;
            if (Math.sign(sx) !== Math.sign(w.face)) wrongFace++;
          }
        }
        w.prevPos = { x: m.position.x, z: m.position.z };
      }
    }
  }
  return { maxLocalDist, minRoadDist, minCarDist, wrongFace, faceChecks, states: [...states], cars: s.traffic.length };
});
ok('居民始终在自家院子小径内', life.maxLocalDist <= 4.6, `最大局部偏移 ${life.maxLocalDist.toFixed(2)}m`);
ok('居民不踏上机动车道', life.minRoadDist >= 4.5, `距最近路中心 ${life.minRoadDist.toFixed(2)}m`);
ok('居民与行驶车辆不穿模', life.minCarDist >= 4.0 || life.cars === 0, `最近车距 ${life.minCarDist.toFixed(2)}m`);
ok('按屏幕行进方向翻面不倒走', life.wrongFace === 0 && life.faceChecks > 50, `错向 ${life.wrongFace}/${life.faceChecks}`);
ok('有散步与回家状态', life.states.includes('stroll') && life.states.includes('back'), life.states.join(','));

await page.screenshot({ path: path.join(root, 'tools/town-life-0.png') });

// 3) 房屋转向：免费、90° 一档、写档、院子小径跟着转
await page.evaluate(() => window.__t.site.openDress({ gx: -1, gz: -1 }));
await page.screenshot({ path: path.join(root, 'tools/town-life-dress.png') });
const turn = await page.evaluate(() => {
  const s = window.__t.site;
  const before = { r: window.__t.account.builtHouses.find((h) => h.gx === -1 && h.gz === -1).r ?? 0, stars: window.__t.account.totalStars };
  document.querySelector('#siteDressTurn').click();
  s.frameMap(1 / 60); // 刷新格子模型
  const h = window.__t.account.builtHouses.find((x) => x.gx === -1 && x.gz === -1);
  const after = { r: h.r, stars: window.__t.account.totalStars, yardYaw: s.blocks.get('-1,-1').yard.rotation.y, saved: JSON.parse(localStorage.getItem('qiaqia_adventure_v1')).builtHouses.find((x) => x.gx === -1 && x.gz === -1).r };
  s.closeDress();
  return { before, after };
});
ok('装扮面板可转房子且不花星', turn.after.r === (turn.before.r + 1) % 4 && turn.after.stars === turn.before.stars && turn.after.saved === turn.after.r, JSON.stringify(turn));
ok('小径与房子同步转向', Math.abs(turn.after.yardYaw - turn.after.r * Math.PI / 2) < 1e-6);

// 4) 小镇旋转：按钮、回正、双指扭转，且旋转后点击命中仍准确
await page.click('#siteRotL'); await page.waitForTimeout(700);
const rot = await page.evaluate(() => {
  const s = window.__t.site;
  const hit = s.cellAt(...s.screen(s.blocks.get('-1,-1').g.position.clone()));
  const r = s.viewRange();
  return { yaw: s.yaw, target: s.yawTo, hit, range: r, camX: s.camera.position.x, camZ: s.camera.position.z };
});
ok('点 ↶ 小镇旋转 45°', Math.abs(rot.yaw - Math.PI / 4) < 0.05, `yaw=${rot.yaw.toFixed(3)}`);
ok('旋转后点击命中仍准确', rot.hit?.gx === -1 && rot.hit?.gz === -1, JSON.stringify(rot.hit));
ok('旋转后视野范围仍覆盖', rot.range.minGx <= -1 && rot.range.maxGx >= -1 && rot.range.minGz <= -1 && rot.range.maxGz >= -1);
await page.screenshot({ path: path.join(root, 'tools/town-life-rot.png') });

await page.click('#siteRot0'); await page.waitForTimeout(700);
ok('⌂ 回正视角', Math.abs(await page.evaluate(() => window.__t.site.yaw)) < 0.05);

const pinch = await page.evaluate(() => {
  const s = window.__t.site;
  s.pointers.set(1, [400, 400]); s.pointers.set(2, [600, 400]);
  s.pinch = s.pinchStart();
  s.pointers.set(2, [400, 600]); // 顺时针扭 90°
  s.mapPinch();
  const yaw = s.yawTo;
  s.pointers.clear(); s.pinch = null;
  return yaw;
});
ok('双指扭转旋转小镇', Math.abs(pinch + Math.PI / 2) < 0.05, `yawTo=${pinch.toFixed(3)}`);

await browser.close();
ok('无页面报错', errors.length === 0, errors.join(' | '));
