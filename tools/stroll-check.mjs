// 局部自检：小镇车流沿路网随机转弯 + 居民离屋上路散步
import { chromium } from 'playwright-core';
import path from 'node:path'; import os from 'node:os';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const exe = path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror ' + e.message.slice(0, 220)));
page.on('console', (m) => m.type() === 'error' && errors.push('console ' + m.text().slice(0, 220)));
const ok = (n, v, more = '') => { console.log(n, v ? 'OK' : 'FAIL', more); if (!v) process.exitCode = 1; };
const wait = (ms) => page.waitForTimeout(ms);

await page.goto('file://' + path.join(root, 'index.html') + '#test');
await wait(1300);
// 造一张带十字路口、纵向与横向分支路、几栋房子的网格小镇
await page.evaluate(() => {
  const g = {};
  for (let gx = -4; gx <= 4; gx++) g[`${gx},0`] = 'r';
  for (let gz = -4; gz <= 4; gz++) g[`0,${gz}`] = 'r';
  for (let gz = -3; gz <= 3; gz++) g[`-3,${gz}`] = 'r';
  for (let gx = 0; gx <= 3; gx++) g[`${gx},3`] = 'r';
  for (const [gx, gz] of [[-1,-1],[-2,-1],[-2,1],[1,1],[1,-1],[-1,1]]) g[`${gx},${gz}`] = 'l';
  localStorage.setItem('qiaqia_adventure_v1', JSON.stringify({
    named: true, driverName: '恰恰', totalStars: 60, muted: true, gridV: 2, townGrid: g,
    builtHouses: [
      { t: 'cabin', c: 'red', gx: -1, gz: -1 },
      { t: 'bakery', c: 'blue', gx: -2, gz: 1 },
      { t: 'school', c: 'yellow', gx: 1, gz: 1 },
    ],
  }));
});
await page.reload(); await wait(1200); await page.click('#start'); await wait(600);

const R = await page.evaluate(() => {
  const s = window.__t.site;
  const K = 'qiaqia_adventure_v1';
  const g = JSON.parse(localStorage.getItem(K)).townGrid;
  const isRoad = (x, z) => g[`${x},${z}`] === 'r';
  const states = new Set(), onRoad = new Set(); let backHome = 0;
  let carVertical = 0, carTurns = 0, carOffRoad = 0, maxCars = 0;
  const seenDir = new Map(), prevSt = new Map();
  for (let f = 0; f < 3600; f++) {
    s.time = (s.time || 0) + 1 / 60;
    s.walkResidents(1 / 60);
    s.driveTraffic(1 / 60);
    maxCars = Math.max(maxCars, s.traffic.length);
    for (const c of s.traffic) {
      if (c.dz !== 0) carVertical++;
      const gx = Math.round(c.x / 10), gz = Math.round(c.z / 10);
      if (!isRoad(gx, gz)) carOffRoad++;
      const dir = `${c.dx},${c.dz}`;
      const prev = seenDir.get(c.i);
      if (prev !== undefined && prev !== dir) carTurns++;
      seenDir.set(c.i, dir);
    }
    for (const b of s.blocks.values()) {
      for (const m of b.pets || []) {
        const w = m.userData.walk;
        if (!w) continue;
        states.add(w.st);
        if (w.st === 'walk') onRoad.add(`${Math.round(w.x / 10)},${Math.round(w.z / 10)}`);
        if (prevSt.get(m.uuid) === 'back' && w.st === 'home') backHome++;
        prevSt.set(m.uuid, w.st);
      }
    }
  }
  return {
    houses: [...s.blocks.values()].filter((b) => b.kind === 'l' && b.pets).length,
    pets: [...s.blocks.values()].reduce((n, b) => n + (b.pets?.length || 0), 0),
    billboards: s.billboards.length,
    carVertical, carTurns, carOffRoad, maxCars,
    states: [...states], onRoad: [...onRoad], backHome, roads: Object.keys(g).filter((k) => g[k] === 'r'),
  };
});
console.log('结果', JSON.stringify(R));
ok('房子与居民已加载', R.houses === 3 && R.pets === 6);
ok('车会走纵向道路', R.carVertical > 20, String(R.carVertical));
ok('车会在路口转弯', R.carTurns > 5, String(R.carTurns));
ok('车始终在路面上', R.carOffRoad === 0, String(R.carOffRoad));
ok('同时上街的车有上限', R.maxCars <= 5, String(R.maxCars));
ok('居民会出门、走到路上、再回家', R.states.includes('toRoad') && R.states.includes('walk') && R.states.includes('back') && R.backHome > 0, `${R.states.join('→')} 走过 ${R.onRoad.length} 个格`);
ok('居民散步位置是道路格', R.onRoad.length > 0 && R.onRoad.every((k) => R.roads.includes(k)), R.onRoad.slice(0, 6).join(' '));
ok('无报错', errors.length === 0, errors.slice(0, 5).join(' | '));
await browser.close();
