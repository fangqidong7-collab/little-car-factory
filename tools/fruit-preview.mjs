// 出一张水果大收集的风格预览图：node tools/fruit-preview.mjs
import { chromium } from 'playwright-core';
import esbuild from 'esbuild';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const js = await esbuild.build({ entryPoints: [path.join(root, 'tools/fruit-preview.src.js')], bundle: true, format: 'iife', target: 'chrome70', write: false });
const exe = path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
try {
  for (const [name, width, height, hash] of [['fruit-preview-3d', 1280, 800, ''], ['fruit-preview-3d-phone', 390, 844, ''], ['fruit-3d-group', 1280, 800, '#group']]) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (e) => { console.log(e.stack); process.exitCode = 1; });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) { console.log(m.text()); process.exitCode = 1; } });
  await page.goto(`about:blank${hash}`);
  await page.setContent(`<!doctype html><meta charset="utf-8"><body><canvas id="scene"></canvas>
    <div class="top"><button class="x">×</button><div class="pill">🍎 <b>5</b></div><div class="pill time">⏱ <b>42</b></div><div class="pill"><i class="star on"></i><b>3</b></div></div></body>`);
  if (hash) await page.addStyleTag({ content: '.top { display: none !important; }' });
  await page.addStyleTag({ path: path.join(root, 'src/style.css') });
  await page.addStyleTag({ content: `
    .top { position: fixed; top: 14px; left: 0; right: 0; height: 76px; display: flex; align-items: center; justify-content: center; }
    .pill { display: flex; align-items: center; margin: 0 10px; padding: 6px 22px; font-size: 32px; font-weight: 900; background: var(--paper); border: 4px solid var(--ink); border-radius: 99px; box-shadow: 0 5px 0 var(--ink); }
    .pill b { margin-left: 10px; } .pill .star { width: 34px; height: 34px; }
    .time { padding: 4px 30px; font-size: 48px; background: var(--sun); }
    @media (max-width: 600px) { .top { justify-content: flex-end; padding-right: 6px; } .pill { margin: 0 4px; padding: 4px 12px; font-size: 22px; } .time { font-size: 34px; padding: 3px 16px; } .pill .star { width: 24px; height: 24px; } }
    .x { position: absolute; left: 16px; top: 8px; width: 56px; height: 56px; padding: 0; border-radius: 50%; font-size: 30px; }` });
  await page.addScriptTag({ content: js.outputFiles[0].text });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(root, `tools/${name}.png`) });
  await page.close();
  }
} finally { await browser.close(); }
