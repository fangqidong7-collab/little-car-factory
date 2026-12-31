// 首屏自检：预览背景、封面时序、车库照片补齐、进小镇无报错
import { chromium } from 'playwright-core';
import path from 'node:path'; import os from 'node:os'; import fs from 'node:fs';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const exe = path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const out = path.join(root, 'tools', 'boot-shots'); fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror ' + e.message.slice(0, 200)));
page.on('console', (m) => m.type() === 'error' && errors.push('console ' + m.text().slice(0, 200)));
const ok = (n, v, more = '') => { console.log(n, v ? 'OK' : 'FAIL', more); if (!v) process.exitCode = 1; };

await page.addInitScript(() => { localStorage.setItem('qiaqia_adventure_v1', JSON.stringify({ named: true, driverName: '恰恰', totalStars: 25 })); });
await page.goto('file://' + path.join(root, 'index.html') + '#test', { waitUntil: 'commit' });
await page.waitForFunction(() => !document.body.classList.contains('booting'), null, { timeout: 15000 });

// 复现加载态：booting 时用小镇静帧兜底，封面 UI 不抢先出现
await page.evaluate(() => document.body.classList.add('booting'));
await page.waitForFunction(() => getComputedStyle(document.querySelector('#cover')).opacity === '0', null, { timeout: 3000 }).catch(() => {});
const early = await page.evaluate(() => ({
  bg: getComputedStyle(document.body).backgroundImage,
  coverOpacity: getComputedStyle(document.querySelector('#cover')).opacity,
}));
await page.screenshot({ path: path.join(out, '00-early.png') });
ok('加载中显示小镇静帧背景', early.bg.includes('town-preview.jpg'), early.bg.slice(0, 90));
ok('小镇画好前封面先隐藏', early.coverOpacity === '0', early.coverOpacity);
await page.evaluate(() => document.body.classList.remove('booting'));

await page.waitForFunction(() => document.querySelectorAll('.garage button img[src]').length === 20, null, { timeout: 15000 });
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(out, '01-ready.png') });
ok('小镇就绪后封面淡入', (await page.evaluate(() => getComputedStyle(document.querySelector('#cover')).opacity)) === '1');
ok('车库 20 张照片齐全', await page.evaluate(() => document.querySelectorAll('.garage button img[src]').length === 20));
const tower = await page.evaluate(() => window.__t.site.tower.userData.slots.children.filter((m) => m.userData.car !== undefined).length);
ok('停车楼小车卡片齐全', tower >= 10, String(tower));

await page.click('#start');
await page.waitForTimeout(600);
ok('点开始进入小镇', await page.evaluate(() => document.body.classList.contains('building') && window.__t.site.active && !window.__t.site.quiet));
ok('无报错', errors.length === 0, errors.slice(0, 5).join(' | '));
await browser.close();
