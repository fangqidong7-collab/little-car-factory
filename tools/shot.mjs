// 本地自检：给每辆车拍“整车 / 拆开 / 动作”，并真的用鼠标点零件、玩一局找一找。用法：npm run check
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const exe = path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const out = path.join(root, 'tools', 'shots');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && errors.push(m.text().slice(0, 300)));
page.on('requestfailed', (r) => { if (!/ERR_ABORTED/.test(r.failure()?.errorText)) errors.push('load ' + r.url()); });
const shot = (n) => page.screenshot({ path: path.join(out, n + '.png') });
const wait = (ms) => page.waitForTimeout(ms);

await page.goto('file://' + path.join(root, 'index.html') + '#test');
await wait(1500);
await shot('00-cover');
await page.evaluate(() => { const k = 'qiaqia_adventure_v1'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) || '{}'), named: true })); });
await page.reload(); await wait(1200);
await page.click('#start'); await page.evaluate(() => window.__t.goFactory());
const n = await page.locator('.garage button').count();

// 每个零件在拆开状态下，至少有一个屏幕位置能点中吗？
const reachable = () => page.evaluate(() => {
  const seen = new Set();
  for (let y = 5; y < innerHeight; y += 7) for (let x = 5; x < innerWidth; x += 7) {
    if (document.elementFromPoint(x, y)?.id !== 'scene') continue;
    const id = window.__t.hitAt(x, y);
    if (id) seen.add(id);
  }
  return window.__t.cur.partIds.filter((id) => !seen.has(id));
});
const tour = async (name) => {
  await wait(2300);
  await shot(name + '-a');
  await page.click('[data-act=open]');
  await wait(1700);
  await shot(name + '-b');
  const miss = await reachable();
  await page.click('[data-act=open]');
  await wait(1100);
  await page.click('[data-act=play]');
  await wait(1900);
  await shot(name + '-c');
  console.log(name, 'draws', await page.evaluate(() => window.__t.renderer.info.render.calls), '拆开后点不到:', miss.join() || '无');
};
for (let i = 0; i < n; i++) {
  await page.locator('.garage button').nth(i).click();
  await tour(String(i + 1).padStart(2, '0'));
}
await page.click('[data-ev="1"]');
await tour('11-ev');
// 车尾和侧面
for (let i = 0; i < n; i++) {
  await page.locator('.garage button').nth(i).click();
  await wait(2300);
  for (const [k, s] of [['side', [0.02, 0.1, 1]], ['rear', [-0.8, 0.35, 0.6]]]) {
    await page.evaluate((d) => { const { camera, THREE, controls } = window.__t; const r = camera.position.distanceTo(controls.target); camera.position.copy(controls.target).add(new THREE.Vector3(...d).normalize().multiplyScalar(r)); }, s);
    await wait(200);
    await shot(`${String(i + 1).padStart(2, '0')}-${k}`);
  }
}

// 用鼠标真点 3D 零件
const spot = (id) => page.evaluate((want) => {
  // 取最靠里的命中点，避开边缘
  const hits = [];
  for (let y = 5; y < innerHeight; y += 5) for (let x = 5; x < innerWidth; x += 5)
    if (document.elementFromPoint(x, y)?.id === 'scene' && window.__t.hitAt(x, y) === want) hits.push([x, y]);
  const near = (p) => hits.filter((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 22).length;
  return hits.sort((a, b) => near(b) - near(a))[0] ?? null;
}, id);
await page.locator('.garage button').nth(0).click();
await wait(2300);
await page.mouse.click(...(await spot('grille')));
await wait(300);
console.log('鼠标点格栅 →', await page.textContent('#pname'));
await shot('12-card');
await page.click('#close');

// 玩一局
await page.click('[data-act=game]');
await wait(1800);
await shot('13-game');
let rounds = 0;
while (rounds < 6) {
  const want = await page.evaluate(() => window.__t.state.game?.list[window.__t.state.game.at]);
  if (!want) break;
  const p = await spot(want);
  if (!p) { console.log('找不到', want); break; }
  await page.mouse.click(...p);
  rounds++;
  await wait(2900);
}
console.log('找一找完成', rounds, '题');
await page.setViewportSize({ width: 390, height: 844 });
await wait(800);
await page.locator('.garage button').nth(3).click();
await wait(2300);
await shot('15-phone');
await browser.close();
console.log('errors:', errors.length ? [...new Set(errors)] : 'none');
