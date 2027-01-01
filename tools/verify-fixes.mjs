import { chromium } from 'playwright-core';
const BASE = process.env.VERIFY_BASE || 'http://127.0.0.1:8080';
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const ok = (n, v, extra='') => { console.log((v ? 'PASS ' : 'FAIL ') + n, extra); if (!v) process.exitCode = 1; };

// 1) 平板横屏触屏赶海
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  let cancels = 0;
  await page.goto(`${BASE}/sea/index.html`);
  await page.waitForTimeout(500);
  await page.evaluate(() => document.querySelector('#pkGo')?.click());
  await page.evaluate(() => window.addEventListener('pointercancel', () => cancels++, true));
  const before = await page.evaluate(() => window.__mock.state().heroX);
  const r = await page.evaluate(() => { const h = document.querySelector('#hero').getBoundingClientRect(); return { x: h.x + h.width/2, y: h.y + h.height/2 }; });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r.x, y: r.y, id: 1 }] });
  let peak = 0;
  for (let i = 1; i <= 8; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: r.x + i * 25, y: r.y + i * 4, id: 1 }] });
    await page.waitForTimeout(20);
    peak = Math.max(peak, await page.evaluate(() => window.__mock.state().speed));
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(120);
  const after = await page.evaluate(() => window.__mock.state().heroX);
  ok('平板触屏无 pointercancel', cancels === 0, 'cancels=' + cancels);
  ok('平板跟手且速度受控（不瞬移）', after - before > 55 && after - before < 200 && peak <= 430,
    `dx=${(after - before).toFixed(1)} peak=${peak}`);
  // 点按远处目标：也走限速 + 柔和加速，不瞬移
  const m0 = await page.evaluate(() => window.__mock.state().heroX);
  await page.evaluate(() => window.__mock.moveTo(900));
  await page.waitForTimeout(80);
  const m1 = await page.evaluate(() => window.__mock.state());
  ok('点按远处目标受限速（80ms 内不瞬移）', m1.heroX - m0 < 50 && m1.speed <= 430,
    `dx=${(m1.heroX - m0).toFixed(1)} speed=${m1.speed}`);
  await ctx.close();
}

// 2) 无 PointerEvent 的老 WebView 回退（touch 事件驱动）
{
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 640 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.addInitScript(() => { delete window.PointerEvent; });
  await page.goto(`${BASE}/sea/index.html`);
  await page.waitForTimeout(500);
  await page.evaluate(() => document.querySelector('#pkGo')?.click());
  const before = await page.evaluate(() => window.__mock.state().heroX);
  const r = await page.evaluate(() => { const h = document.querySelector('#hero').getBoundingClientRect(); return { x: h.x + h.width/2, y: h.y + h.height/2 }; });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r.x, y: r.y, id: 1 }] });
  for (let i = 1; i <= 8; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: r.x + i * 25, y: r.y + i * 4, id: 1 }] });
    await page.waitForTimeout(20);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(120);
  const after = await page.evaluate(() => window.__mock.state().heroX);
  ok('老 WebView(无 PointerEvent) touch 跟手', after - before > 55 && after - before < 200, 'dx=' + (after - before).toFixed(1));
  await ctx.close();
}

// 3) 店铺装车与发车兜底
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/#test`);
  await page.waitForTimeout(1200);
  await page.evaluate(() => localStorage.setItem('qiaqia_adventure_v1', JSON.stringify({ named: true, driverName: '恰恰', totalStars: 300, muted: true })));
  await page.reload(); await page.waitForTimeout(1200);
  await page.click('#start'); await page.waitForTimeout(600);
  const setup = () => page.evaluate(() => {
    const t = window.__t;
    t.account.orders.active = { id: 'test' + Date.now(), shop: 'fruit', items: [{ id: 'apple', n: 1 }, { id: 'banana', n: 1 }], gathered: { apple: 1, banana: 1 }, loaded: { apple: 0, banana: 0 }, stage: 'gather' };
    t.delivery.open({ shop: 'fruit', stage: 'load' });
    const d = t.delivery;
    const proj = (v) => { const p = v.clone().project(d.camera); return { x: (p.x + 1) / 2 * window.innerWidth, y: (1 - p.y) / 2 * window.innerHeight }; };
    return { truck: proj(new (d.camera.position.constructor)(3.9, 0.6, 1.4)), crates: d.crates.map(c => { const v = c.position.clone(); v.y = 0.5; return proj(v); }) };
  });

  // 正常装完两箱 -> 自动发车 -> 结算
  let g = await setup();
  for (const p of g.crates) { await page.mouse.click(p.x, p.y); await page.waitForTimeout(80); }
  await page.waitForFunction(() => window.__t.delivery.phase === 'drive' || window.__t.delivery.phase === 'done', { timeout: 3000 }).catch(() => {});
  ok('装齐后自动发车', await page.evaluate(() => window.__t.delivery.phase === 'drive' || window.__t.delivery.phase === 'done'));
  await page.waitForFunction(() => window.__t.delivery.phase === 'done', { timeout: 12000 });
  const fin = await page.evaluate(() => ({ stars: window.__t.account.totalStars, order: window.__t.account.orders.active, done: !document.querySelector('.dDone').hidden }));
  ok('自动送达并结算 +4 星', fin.stars === 304 && fin.order === null && fin.done, JSON.stringify(fin));

  // 装完但强制留住 load 阶段 -> 点车发车
  g = await setup();
  await page.evaluate(() => { const d = window.__t.delivery; d.crates.forEach(c => d.loadCrate(c)); d.flying.length = 0; d.crates.forEach(c => c.visible = false); d.phase = 'load'; d.loadDoneAt = d.time; });
  await page.evaluate(() => { const d = window.__t.delivery; d.beginDrive = ((orig) => function(){ return orig.call(this); })(window.__t.delivery.beginDrive); });
  await page.mouse.click(g.truck.x, g.truck.y);
  await page.waitForTimeout(100);
  ok('装齐后点货车立即发车', await page.evaluate(() => window.__t.delivery.phase === 'drive' || window.__t.delivery.phase === 'done'));

  // 未装完点车给提示，不发车
  await page.evaluate(() => window.__t.delivery.close());
  g = await setup();
  await page.mouse.click(g.truck.x, g.truck.y);
  await page.waitForTimeout(100);
  ok('未装完点车提示剩余箱数且不发车', await page.evaluate(() => window.__t.delivery.phase === 'load' && document.querySelector('.dText').textContent.includes('没搬上车')));
  await ctx.close();
}
await browser.close();
