// 赶海结算卡触摸专项：再去赶海 / 带回小镇 / 顶部退出按钮在触控屏上都能点，游玩拖拽不受影响
import { chromium } from 'playwright-core';
const BASE = process.env.VERIFY_BASE || 'http://127.0.0.1:8080/';
const ok = (n, v, extra = '') => { console.log((v ? 'PASS ' : 'FAIL ') + n, extra); if (!v) process.exitCode = 1; };
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 834, height: 1194 }, hasTouch: true, isMobile: true });
const errs = [];
const page = await ctx.newPage();
page.on('pageerror', (e) => errs.push(String(e)));
await page.goto(BASE + 'sea/index.html');
await page.waitForFunction(() => !!window.__mock, { timeout: 8000 });
await page.evaluate(() => document.querySelector('#pkGo')?.click());

// 1) 结算卡「再去赶海」真触摸点击
await page.evaluate(() => window.__mock.result());
await page.locator('#btnAgain').tap();
await page.waitForTimeout(150);
const again = await page.evaluate(() => ({ hidden: document.querySelector('#result').hidden, time: window.__mock.state().timeLeft }));
ok('结算卡「再去赶海」触摸可点并重开一局', again.hidden && again.time > 50, JSON.stringify(again));

// 2) 结算卡「带回小镇」真触摸点击：发出 sea-exit 消息
await page.evaluate(() => {
  window.__mock.result();
  window.__msgs = [];
  window.addEventListener('message', (e) => { if (e.data?.type === 'sea-exit') window.__msgs.push(e.data); });
});
await page.locator('#btnBackTown').tap();
await page.waitForTimeout(150);
const back = await page.evaluate(() => window.__msgs.slice());
ok('结算卡「带回小镇」触摸可点并发出 sea-exit', back.length === 1 && back[0].stars > 0, JSON.stringify(back));

// 3) 顶部退出按钮同样可点
await page.evaluate(() => {
  window.__mock.noresult();
  window.__msgs = [];
});
await page.locator('#btnExit').tap();
await page.waitForTimeout(150);
const exit = await page.evaluate(() => window.__msgs.slice());
ok('顶部退出按钮触摸可点', exit.length === 1, JSON.stringify(exit));

// 4) 边界：结算卡上的触摸不拦截，游玩区的拖拽仍由 stage 接管
const guard = await page.evaluate(() => {
  window.__mock.result();
  const btn = document.querySelector('#btnAgain');
  const evBtn = new TouchEvent('touchend', { bubbles: true, cancelable: true });
  btn.dispatchEvent(evBtn);
  window.__mock.noresult();
  const st = document.querySelector('#stage');
  const r = st.getBoundingClientRect();
  const evPlay = new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 });
  st.dispatchEvent(evPlay);
  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch' }));
  return { btnPrevented: evBtn.defaultPrevented, playPrevented: evPlay.defaultPrevented };
});
ok('结算卡触摸放行、游玩区拖拽仍由 stage 接管', !guard.btnPrevented && guard.playPrevented, JSON.stringify(guard));

// 5) 嵌在主屏 iframe 里：点「带回小镇」回到小镇并结算星星
const town = await ctx.newPage();
town.on('pageerror', (e) => errs.push('town ' + String(e)));
await town.goto(BASE + '#test', { waitUntil: 'domcontentloaded' });
await town.waitForFunction(() => !!window.__t?.site, { timeout: 12000 });
const starsBefore = await town.evaluate(() => { window.__t.account.muted = true; return window.__t.account.totalStars; });
await town.evaluate(() => window.__t.openSea());
const frame = town.frameLocator('#seaFrame');
await frame.locator('#btnAgain').waitFor({ state: 'attached', timeout: 8000 });
await town.evaluate(() => {
  const f = document.querySelector('#seaFrame');
  f.contentWindow.__mock.result();
});
await frame.locator('#btnBackTown').tap();
await town.waitForTimeout(250);
const home = await town.evaluate(() => ({
  seaActive: window.__t.sea,
  uiHidden: document.querySelector('#seaUI').hidden,
  stars: window.__t.account.totalStars,
}));
ok('主屏 iframe 结算「带回小镇」真的回到小镇并加星',
  !home.seaActive && home.uiHidden && home.stars > starsBefore,
  JSON.stringify({ starsBefore, ...home }));

ok('无页面脚本报错', errs.length === 0, errs.join(' | '));
await browser.close();
