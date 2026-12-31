// 局部自检：选房/装扮面板的取消路径（文字按钮、右上角 ×、Esc、点面板外）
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

const save = {
  named: true, driverName: '恰恰', totalStars: 60, starPeak: 60, muted: true, gridV: 2,
  townGrid: { '0,0': 'r', '1,0': 'r', '-1,0': 'r', '0,1': 'l', '1,1': 'l' },
  builtHouses: [{ t: 'cabin', c: 'red', gx: 0, gz: 1 }],
};
await page.goto('file://' + path.join(root, 'index.html') + '#test');
await wait(1200);
await page.evaluate((s) => localStorage.setItem('qiaqia_adventure_v1', JSON.stringify(s)), save);
await page.reload(); await wait(1400);
await page.click('#start'); await wait(600);

const state = () => page.evaluate(() => ({
  chooseHidden: document.querySelector('#siteChoose').hidden,
  dressHidden: document.querySelector('#siteDress').hidden,
  lot: window.__t.site.lot,
  phase: window.__t.site.phase,
  stars: window.__t.account.totalStars,
  houses: window.__t.account.builtHouses.length,
  text: document.querySelector('#siteText').textContent,
}));
const openChoose = () => page.evaluate(() => window.__t.site.chooseShape({ gx: 1, gz: 1 }));
const cancelVisible = await page.evaluate(() => {
  const b = document.querySelector('#siteChooseCancel');
  const cs = getComputedStyle(b);
  return { text: b.textContent.trim(), display: cs.display, visibility: cs.visibility, pe: cs.pointerEvents };
});
ok('取消按钮可见', cancelVisible.text.includes('先不盖') && cancelVisible.display !== 'none' && cancelVisible.pe !== 'none', JSON.stringify(cancelVisible));

// 1) 底部文字按钮取消
await openChoose(); await wait(100);
ok('选房面板已打开', !(await state()).chooseHidden);
await page.screenshot({ path: path.join(root, 'tools/cancel-choose.png') });
await page.click('#siteChooseCancel'); await wait(100);
let s = await state();
ok('文字按钮取消选房', s.chooseHidden && s.lot === null && s.phase === 'map' && s.stars === 60 && s.houses === 1, JSON.stringify(s));

// 2) 右上角 × 取消
await openChoose(); await wait(100);
await page.click('#siteChooseNo'); await wait(100);
s = await state();
ok('右上角 × 取消选房', s.chooseHidden && s.lot === null && s.phase === 'map');

// 3) Esc 取消
await openChoose(); await wait(100);
await page.keyboard.press('Escape'); await wait(100);
s = await state();
ok('Esc 取消选房', s.chooseHidden && s.lot === null && s.phase === 'map');

// 4) 点面板外地图取消（不穿透触发别的弹窗）
await openChoose(); await wait(100);
await page.mouse.click(40, 400); await wait(120);
s = await state();
ok('点面板外取消选房', s.chooseHidden && s.lot === null && s.phase === 'map');

// 5) 取消后仍能重新选房并开工
await openChoose(); await wait(100);
await page.click('#siteChooseGrid button[data-id="cabin"]'); await wait(200);
s = await state();
const houseBox = await page.evaluate(() => ({ box: !document.querySelector('#siteHouseBox').hidden, kind: window.__t.site.pendingHouse }));
ok('取消后可重新选房开工', s.chooseHidden && s.lot?.gx === 1 && houseBox.box && houseBox.kind === 'cabin', JSON.stringify({ phase: s.phase, lot: s.lot, ...houseBox }));

// 6) 装扮面板也能一键关闭
await page.evaluate(() => { const s = window.__t.site; s.phase = 'map'; s.openDress({ gx: 0, gz: 1 }); });
await wait(100);
ok('装扮面板打开', !(await state()).dressHidden);
await page.click('#siteDressDone'); await wait(100);
s = await state();
ok('装扮面板「好啦」关闭', s.dressHidden && s.stars === 60 && s.houses === 1);

await page.screenshot({ path: path.join(root, 'tools/cancel-check.png') });
await browser.close();
ok('无页面报错', errors.length === 0, errors.join(' | '));
