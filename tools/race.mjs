// 自检：拼装、赛跑都真的从头玩到尾。用法：node tools/race.mjs
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import path from 'node:path'; import os from 'node:os'; import fs from 'node:fs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const exe = path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const out = path.join(root, 'tools', 'games-shots'); fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 800, height: 1280 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && errors.push(m.text().slice(0, 300)));
const wait = (ms) => page.waitForTimeout(ms);
const shot = (n) => page.screenshot({ path: path.join(out, n + '.png') });
await page.goto('file://' + path.join(root, 'index.html') + '#test');
await wait(1200); await page.evaluate(() => { const k = 'qiaqia_adventure_v1'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) || '{}'), named: true })); });
await page.reload(); await wait(1200);
await page.click('#start'); await page.evaluate(() => window.__t.goFactory()); await wait(2200); await shot('home-portrait');
const play = async (name, i, smart) => {
  await page.evaluate(() => { document.querySelector('#siteTask').click(); document.querySelector('#taskRace').click(); }); await wait(900); await shot(name + '-0pick');
  await page.locator('#pickGrid button').nth(i).click(); await wait(500); await shot(name + '-1count');
  await wait(6500); await shot(name + '-2run');
  let n = 0, clash = 0, minFps = 99; const t0 = Date.now();
  while (Date.now() - t0 < 90000) {
    const s = await page.evaluate(() => { const r = window.__t.race; const p = r.player;
      const bad = (l) => r.items.some((i) => !i.hit && i.type !== 'star' && i.lane === l && i.x > p.x && i.x < p.x + 24);
      const good = [0,1,2,3].filter((l) => !bad(l)).sort((a, b) => Math.abs(a - p.lane) - Math.abs(b - p.lane))[0];
      let hit = 0; for (const a of r.cars) for (const b of r.cars) if (a.i < b.i && Math.abs(a.z - b.z) < 2.2 && a.x - a.len < b.x - .3 && b.x - b.len < a.x - .3) hit++;
      const v = new window.__t.THREE.Vector3(p.x + 12, 0, (good - 1.5) * 4.6).project(r.camera);
      return { at: [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight], phase: r.phase, dir: bad(p.lane) ? Math.sign(good - p.lane) : 0, hit }; });
    if (s.phase === 'done') break;
    clash += s.hit;
    if (smart && s.dir) { await page.mouse.click(...s.at); n++; }
    await wait(180);
    if (Date.now() - t0 > 9000 && !page['s' + name]) { page['s' + name] = 1; await shot(name + '-3run'); }
  }
  await wait(3000); await shot(name + '-4done');
  console.log(name, '用时', ((Date.now() - t0) / 1000 + 4).toFixed(0) + 's 按键', n, '车辆穿插帧', clash, await page.textContent('#raceRank'), await page.textContent('#raceStars'));
  await page.click('#raceQuit'); await wait(2200);
};
await play('portrait', 0, true);
await page.setViewportSize({ width: 1280, height: 800 }); await wait(500);
await play('lowboy', 1, true);
await play('idle', 3, false);
await shot('home-after');
// 拼装：每辆车都拼完
for (let i = 0; i < 10; i++) {
  await page.locator('.garage button').nth(i).click(); await wait(2000);
  await page.click('[data-act=build]'); await wait(400);
  if (i === 2) await shot('build');
  for (let k = 0; k < 6; k++) {
    const p = await page.evaluate(() => { const { build: b, camera, THREE } = window.__t; if (!b.selected) return null;
      const v = new THREE.Box3().setFromObject(b.ghosts.get(b.selected)).getCenter(new THREE.Vector3()).project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; });
    if (!p) break; await page.mouse.click(...p); await wait(150);
  }
  await wait(900);
  console.log('拼装', i, await page.evaluate(() => { const b = window.__t.build; return `${b.placed.size}/${b.ids.length} 藏着的零件:${window.__t.cur.nodes.filter((n) => !n.visible).length}`; }));
  await page.click('#buildUI [data-exit]');
}
await page.setViewportSize({ width: 800, height: 1280 });
await page.locator('.garage button').nth(2).click(); await wait(2200);
await page.click('[data-act=build]'); await wait(500); await shot('build-portrait'); await page.click('#buildUI [data-exit]');
await page.locator('.garage button').nth(4).click(); await wait(2200); await page.click('[data-act=open]'); await wait(1800); await shot('crane-open');
await browser.close();
console.log('errors:', errors.length ? [...new Set(errors)] : 'none');
