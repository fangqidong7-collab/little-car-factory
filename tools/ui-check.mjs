// 界面回归：出任务弹窗（三个 logo）、各页面右上角退出/静音按钮、静音是否真的生效
import { chromium } from 'playwright-core';
import path from 'node:path'; import os from 'node:os'; import fs from 'node:fs';
const [W, H] = [Number(process.argv[2]) || 1280, Number(process.argv[3]) || 800];
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const exe = path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const out = path.join(root, 'tools', 'ui-shots'); fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.stack.slice(0, 400)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
const wait = (ms) => page.waitForTimeout(ms);
const shot = (n) => page.screenshot({ path: path.join(out, `${W}x${H}-${n}.png`) });
const ok = (name, v, more = '') => { console.log(name, v ? 'OK' : 'FAIL', more); if (!v) process.exitCode = 1; };
const K = 'qiaqia_adventure_v1';
const save = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}'), K);
const box = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e || e.hidden) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return null; return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), r: Math.round(r.right), b: Math.round(r.bottom), txt: e.textContent.trim().slice(0, 8) }; }, sel);
const topRight = async (name, sel) => {
  const b = await box(sel);
  const good = !!b && b.r <= W + 1 && b.x + b.w / 2 > W * 0.7 && b.y < 110 && b.y >= -1;
  ok(`${name} 在右上角`, good, JSON.stringify(b));
  return b;
};
const overlap = (a, b) => !!a && !!b && !(a.r <= b.x || b.r <= a.x || a.b <= b.y || b.b <= a.y);
const btnClick = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel);

await page.goto('file://' + path.join(root, 'index.html') + '#test');
await wait(1400);
await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ named: true, driverName: '恰恰', totalStars: 300, muted: false })), K);
await page.reload(); await wait(1300); await page.click('#start'); await wait(900);
await shot('00-home');
const siteTask = await box('#siteTask');
ok('小镇出任务按钮', !!siteTask, JSON.stringify(siteTask));
await topRight('小镇 静音', '#siteMute');
ok('小镇地图不显示退出（小镇就是家）', (await box('#siteExit')) === null);
ok('小镇静音与退出不重叠', !overlap(await box('#siteMute'), await box('#siteExit')));
const callsBefore = await page.evaluate(() => { window.__t.renderer.info.render.calls; return { ctx: window.__nope || 0 }; });
const a0 = await page.evaluate(() => { const a = document.querySelector('#siteMute'); return a.textContent.trim(); });

// 1. 出任务弹窗
await page.click('#siteTask'); await wait(500);
await shot('01-task-pick');
const cards = await page.evaluate(() => [...document.querySelectorAll('#taskPick .taskCard')].map((c) => { const r = c.getBoundingClientRect(); const img = c.querySelector('img'); const no = c.querySelector('.taskNo'); return { id: c.id, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), r: Math.round(r.right), b: Math.round(r.bottom), img: img && img.getAttribute('src'), loaded: img ? img.complete && img.naturalWidth > 0 : false, nat: img ? img.naturalWidth : 0, no: no ? no.textContent.trim() : '' }; }));
console.log('任务卡片', JSON.stringify(cards));
const withImg = cards.filter((c) => c.img);
ok('出任务七张卡片', cards.length === 7 && cards.every((c) => c.w > 80 && c.h > 80) && withImg.length === 6 && withImg.every((c) => c.loaded));
ok('七张卡片都在画面内', cards.every((c) => c.x >= 0 && c.r <= W && c.y >= 0 && c.b <= H));
ok('七张卡片互不重叠', cards.every((c, i) => cards.slice(i + 1).every((d) => !overlap(c, d))));
const tb = await box('#taskPick .taskBox'), tc = await box('#taskClose');
ok('出任务关闭按钮在弹窗右上角', !!tb && !!tc && tc.y < tb.y + 60 && tc.r > tb.r - 80 && tc.r <= tb.r, JSON.stringify({ tb, tc }));

// 2. 天气大冒险
await page.click('#taskAdv'); await wait(1100);
await shot('02-adventure');
ok('进入大冒险', await page.evaluate(() => document.body.classList.contains('adventuring')));
const aExit = await topRight('大冒险 退出', '#advExit');
const aMute = await topRight('大冒险 静音', '#advMute');
ok('大冒险退出与静音不重叠', !overlap(aExit, aMute));
await btnClick('#advExit'); await wait(700);
ok('大冒险退出回小镇', await page.evaluate(() => document.body.classList.contains('building') && window.__t.site.active));

// 3. 水果大收集
await page.click('#siteTask'); await wait(400); await page.click('#taskFruit'); await wait(1100);
await shot('03-fruit');
ok('进入水果', await page.evaluate(() => document.body.classList.contains('fruiting')));
const fExit = await topRight('水果 退出', '#fruitExit');
const fMute = await topRight('水果 静音', '#fruitMute');
ok('水果退出与静音不重叠', !overlap(fExit, fMute));
// 静音实测
const muteBtn = async (sel, name) => {
  const was = (await save()).muted === true;
  const before = await page.evaluate((s) => document.querySelector(s).textContent.trim(), sel);
  await page.evaluate((s) => document.querySelector(s).click(), sel);
  await wait(150);
  const after = await page.evaluate((s) => document.querySelector(s).textContent.trim(), sel);
  const mut = (await save()).muted === true;
  ok(`${name} 静音切换`, mut === !was && after === (mut ? '🔇' : '🔊') && before !== after, `${was} → ${mut}，${before} → ${after}`);
};
await muteBtn('#fruitMute', '水果');
// 切到别的页，静音状态要跟着
await btnClick('#fruitExit'); await wait(700);
ok('水果退出回小镇', await page.evaluate(() => document.body.classList.contains('building') && window.__t.site.active));
const siteMuteNow = await page.evaluate(() => document.querySelector('#siteMute').textContent.trim());
ok('回小镇静音状态同步', siteMuteNow === '🔇', siteMuteNow);
await shot('04-town-muted');

// 4. 赛车
await page.click('#siteTask'); await wait(400); await page.click('#taskRace'); await wait(1200);
await shot('05-race');
ok('进入赛车', await page.evaluate(() => document.body.classList.contains('racing')));
const rExit = await topRight('赛车 退出', '#raceExit');
const rMute = await topRight('赛车 静音', '#raceMute');
ok('赛车退出与静音不重叠', !overlap(rExit, rMute));
ok('赛车静音状态同步', (await page.evaluate(() => document.querySelector('#raceMute').textContent.trim())) === ((await save()).muted ? '🔇' : '🔊'));
// 恢复声音
await page.evaluate(() => document.querySelector('#raceMute').click()); await wait(150);
ok('恢复声音', (await save()).muted === false && (await page.evaluate(() => document.querySelector('#raceMute').textContent.trim())) === '🔊');
await muteBtn('#raceMute', '赛车');
await page.evaluate(() => document.querySelector('#raceExit').click()); await wait(900);
ok('赛车退出回小镇', await page.evaluate(() => document.body.classList.contains('building') && window.__t.site.active));

// 5. 车车工厂
await page.evaluate(() => window.__t.goFactory()); await wait(900);
await shot('06-factory');
ok('进入工厂', await page.evaluate(() => document.body.classList.contains('factorying')));
const xExit = await topRight('工厂 退出', '#factoryExit');
const xMute = await topRight('工厂 静音', '#factoryMute');
ok('工厂退出与静音不重叠', !overlap(xExit, xMute));
ok('工厂里不显示银行栏静音', await box('#bankMute') === null);
ok('工厂静音状态同步', (await page.evaluate(() => document.querySelector('#factoryMute').textContent.trim())) === ((await save()).muted ? '🔇' : '🔊'));
await muteBtn('#factoryMute', '工厂');
await page.evaluate(() => document.querySelector('#factoryExit').click()); await wait(900);
ok('工厂退出回小镇', await page.evaluate(() => document.body.classList.contains('building') && window.__t.site.active));
await shot('07-town-after-factory');

ok('无报错', errors.length === 0, errors.join(' | '));
if (errors.length) console.log(errors);
await browser.close();
