// 水彩冒险画面预览：进第 1 关（广州）开一段路，截图检查天空/草地/地标是否变形。用法：node tools/story-preview.mjs
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const exe = path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const out = path.join(root, 'tools', 'story-shots');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
const wait = (ms) => page.waitForTimeout(ms);

await page.goto('file://' + path.join(root, 'index.html') + '#test');
await wait(1200);
await page.evaluate(() => { const k = 'qiaqia_adventure_v1'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) || '{}'), named: true })); });
await page.reload(); await wait(1200);
await page.click('#start'); await page.evaluate(() => window.__t.goFactory());
await wait(500);
await page.click('[data-act=adv]');
await wait(400);
await page.locator('#advCarGrid button').nth(0).click();
await wait(300);
await page.evaluate(() => {
  const a = window.__t.adventure;
  a.enterGarage(0);
  const btn = Array.from(document.querySelectorAll('#advCards button')).find((b) => b.dataset.id === 'rain_tire');
  if (btn) btn.click();
  a.startRoad();
});
await wait(800);
await page.screenshot({ path: path.join(out, '01-start.png') });
// 往前开一段，让地标和天空都进入画面
await page.evaluate(() => {
  const a = window.__t.adventure;
  for (let i = 0; i < 260 && a.phase === 'run'; i++) a.frame(1 / 30);
});
await wait(600);
await page.screenshot({ path: path.join(out, '02-drive.png') });
console.log(errors.length ? 'ERRORS: ' + errors.join(' | ') : 'no errors');
await browser.close();
