// 大冒险短测：真的开起来，用鼠标点车道去吃水果，并截一张跑动画面。用法：node tools/fruit-adv.mjs
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const exe = path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const ok = (name, v, more = '') => { console.log(name, v ? 'OK' : 'FAIL', more); if (!v) process.exitCode = 1; };
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.stack.slice(0, 300)));
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && errors.push(m.text().slice(0, 300)));
  const wait = (ms) => page.waitForTimeout(ms);
  await page.goto('file://' + path.join(root, 'index.html') + '#test');
  await page.evaluate(() => localStorage.setItem('qiaqia_adventure_v1', JSON.stringify({ named: true })));
  await page.reload(); await wait(1500);
  await page.click('#start'); await wait(600);
  await page.click('#siteTask'); await page.click('#taskAdv'); await wait(500);
  await page.locator('#advCarGrid button').nth(0).click(); await wait(400);
  const start = () => page.evaluate(() => { const a = window.__t.adventure; a.enterGarage(0); a.startRoad(); });
  await start();
  const state = () => page.evaluate(() => {
    const a = window.__t.adventure; const T = window.__t.THREE;
    const F = ['apple', 'banana', 'orange', 'grape', 'pear', 'peach'];
    const cam = a.road.camera;
    const at = (x, z) => { const v = new T.Vector3(x, 0, z).project(cam); return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]; };
    const all = a.items.filter((i) => F.includes(i.type));
    const next = all.find((i) => !i.hit && i.x > a.x + 2);
    const blocked = next && a.items.some((i) => !i.hit && !F.includes(i.type) && !['star', 'boost'].includes(i.type) && i.lane === next.lane && i.x > a.x && i.x < next.x);
    return { x: a.x, lane: a.lane, phase: a.phase, busy: !!(a.ask || a.busy || a.eventState.active), stars: a.stars, n: a.fruitCount,
      eaten: all.filter((i) => i.hit).map((i) => [i.type, i.m.visible]), total: all.length, kinds: a.runFruits, blocked,
      meshes: all.every((i) => i.m.children.length === 1 && i.m.children[0].children.length === 2),
      near: all.filter((i) => !i.hit && i.x > a.x + 3 && i.x < a.x + 60).map((i) => [i.type, Math.round(i.x - a.x)]),
      next: next && { type: next.type, lane: next.lane, d: next.x - a.x, tap: at(a.x + 12, (next.lane - 1) * 4.6) } };
  });
  let s = await state();
  ok('路上的水果都是两个网格的立体模型', s.total > 0 && s.meshes, `${s.total} 个，${s.kinds.join('、')}`);
  // 按正常速度开，手动点水果所在的车道；中途的提问用钩子跳过
  const seen = []; const t0 = Date.now();
  while (Date.now() - t0 < 75000 && s.phase === 'run' && seen.length < 4) {
    if (!s.busy && s.next && s.next.d < 45 && s.next.lane !== s.lane) await page.mouse.click(...s.next.tap);
    await wait(100);
    const old = s; s = await state();
    if (s.eaten.length > old.eaten.length) { seen.push([s.eaten.at(-1)[0], old.n, s.n, old.stars, s.stars]); console.log('吃到', JSON.stringify(seen.at(-1)), 'HUD', await page.textContent('#advFruit')); }
  }
  ok('正常速度点车道能吃到水果', seen.length >= 3, `${seen.length} 个`);
  ok('吃到后水果消失', s.eaten.every((e) => !e[1]));
  ok('集满 3 个清零并加星', seen.some((e) => e[1] === 2 && e[2] === 0 && e[4] >= e[3] + 2));
  // 截图：路上两种水果通常隔得远，把后面另外两种挪近一点，好在一张图里看清
  await start();
  const kinds = await page.evaluate(() => {
    const a = window.__t.adventure; const F = ['apple', 'banana', 'orange', 'grape', 'pear', 'peach'];
    const set = (i, x, lane) => { i.x = x; i.lane = lane; i.m.position.x = x; i.m.position.z = (lane - 1) * 4.6; };
    const fruit = a.items.filter((i) => F.includes(i.type));
    const pick = a.runFruits.map((k) => fruit.find((i) => i.type === k)).filter(Boolean);
    a.items.forEach((i) => { if (!pick.includes(i) && i.x > 45 && i.x < 74) set(i, i.x + 400, i.lane); });
    pick.forEach((i, n) => set(i, 53 + n * 5, [0, 2, 1][n]));
    return pick.map((i) => i.type);
  });
  for (let i = 0; i < 200 && (await state()).x < 41; i++) await wait(30);
  await page.screenshot({ path: path.join(root, 'tools/fruit-adventure-3d.png') });
  console.log('截图里的水果', kinds.join('、'));
  // 换一局：共用的水果还能正常画出来，数量不会越来越多
  const mem = () => page.evaluate(() => window.__t.renderer.info.memory.geometries);
  await start(); await wait(500); const m1 = await mem();
  for (let i = 0; i < 4; i++) { await start(); await wait(250); }
  const m2 = await mem();
  ok('连开几局，几何体没有越积越多', m2 < m1 * 1.15, `${m1} → ${m2}`);
  await page.click('#advExit'); await wait(500);
  ok('退出回小镇', await page.evaluate(() => window.__t.site.active));
  ok('控制台无报错', !errors.length, [...new Set(errors)].join('\n'));
} finally { await browser.close(); }
