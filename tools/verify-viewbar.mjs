// 主屏折叠式视角控件专项回归（默认折叠 / 展开旋转 / 缩放 / 点空白收起 / 小屏不越界）
import { chromium } from 'playwright-core';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const BASE_URL = process.env.VERIFY_BASE || 'file://' + path.join(ROOT, 'web', 'index.html') + '#test';
const ok = (name, pass, detail = '') => {
  console.log((pass ? 'PASS ' : 'FAIL ') + name, detail);
  if (!pass) process.exitCode = 1;
};
const near = (v, t, e = 0.02) => Math.abs(Number(v) - t) <= e;

const browser = await chromium.launch({
  executablePath: '/usr/bin/chromium',
  args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required',
    ...(BASE_URL.startsWith('file:') ? ['--allow-file-access-from-files'] : [])],
});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
await ctx.addInitScript(() => {
  try { localStorage.setItem('qiaqia_adventure_v1', JSON.stringify({ named: true, driverName: '恰恰', totalStars: 300, muted: true })); } catch (e) {}
});
const errs = [];
const page = await ctx.newPage();
page.on('pageerror', (e) => errs.push('pageerror ' + String(e).slice(0, 200)));
page.on('console', (m) => m.type() === 'error' && errs.push('console ' + m.text().slice(0, 200)));

await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1500);
await page.evaluate(() => document.querySelector('#start')?.click());
await page.waitForTimeout(1000);

const state = () => page.evaluate(() => {
  const bar = document.querySelector('#siteZoomBar');
  const pop = bar.querySelector('.popRot');
  const cam = document.querySelector('#siteCamBtn');
  return {
    barVisible: !bar.hidden && getComputedStyle(bar).display !== 'none',
    popVisible: !pop.hidden && getComputedStyle(pop).display !== 'none',
    expanded: cam.getAttribute('aria-expanded'),
    zoom: window.__t.site.zoomTo,
    yaw: window.__t.site.yawTo,
  };
});

let s = await state();
ok('视角控件默认显示且旋转面板折叠', s.barVisible && !s.popVisible && s.expanded === 'false', JSON.stringify(s));

const z0 = s.zoom;
await page.click('#siteZoomIn');
const z1 = (await state()).zoom;
await page.click('#siteZoomOut');
const z2 = (await state()).zoom;
ok('放大/缩小按钮生效且缩放比例回落', z1 < z0 && z2 > z1, `${z0.toFixed(3)} → ${z1.toFixed(3)} → ${z2.toFixed(3)}`);

await page.click('#siteCamBtn');
s = await state();
ok('点罗盘展开旋转面板', s.popVisible && s.expanded === 'true', JSON.stringify(s));

await page.click('#siteRotL');
s = await state();
ok('左转生效且自动收起', near(s.yaw, Math.PI / 4) && !s.popVisible, `yaw=${s.yaw.toFixed(4)}`);

await page.click('#siteCamBtn');
await page.click('#siteRotR');
s = await state();
ok('右转生效且自动收起', near(s.yaw, 0) && !s.popVisible, `yaw=${s.yaw.toFixed(4)}`);

await page.click('#siteCamBtn');
await page.click('#siteRotL');
await page.click('#siteCamBtn');
await page.click('#siteRot0');
s = await state();
ok('回正生效且自动收起', near(s.yaw, 0) && !s.popVisible, `yaw=${s.yaw.toFixed(4)}`);

await page.click('#siteCamBtn');
await page.mouse.click(400, 400);
s = await state();
ok('点空白处收起旋转面板', !s.popVisible && s.expanded === 'false', JSON.stringify(s));

await page.click('#siteCamBtn');
const layout = await page.evaluate(() => {
  const W = innerWidth, H = innerHeight;
  const ids = ['siteZoomIn', 'siteZoomOut', 'siteCamBtn', 'siteRotL', 'siteRot0', 'siteRotR', 'siteTask'];
  const rects = ids.map((id) => {
    const r = document.getElementById(id).getBoundingClientRect();
    return { id, x: Math.round(r.x), y: Math.round(r.y), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) };
  });
  const overlap = (a, b) => a.x < b.r && b.x < a.r && a.y < b.b && b.y < a.b;
  const ctl = rects.filter((r) => r.id !== 'siteTask');
  const task = rects.find((r) => r.id === 'siteTask');
  return {
    rects,
    inView: rects.every((r) => r.x >= 0 && r.y >= 0 && r.r <= W && r.b <= H),
    bigEnough: ctl.every((r) => r.w >= 38 && r.h >= 38),
    noOverlapTask: ctl.every((r) => !overlap(r, task)),
    noOverlapSelf: !overlap(ctl[0], ctl[1]),
  };
});
ok('展开态全部控件在视口内、点击区达标、不与出任务重叠',
  layout.inView && layout.bigEnough && layout.noOverlapTask && layout.noOverlapSelf,
  JSON.stringify(layout.rects.map((r) => `${r.id}:${r.w}x${r.h}`)));

for (const [w, h] of [[800, 480], [390, 844]]) {
  await page.setViewportSize({ width: w, height: h });
  await page.waitForTimeout(300);
  const small = await page.evaluate(() => {
    const W = innerWidth, H = innerHeight;
    const ids = ['siteZoomIn', 'siteZoomOut', 'siteCamBtn', 'siteRotL', 'siteRot0', 'siteRotR', 'siteTask'];
    const rects = ids.map((id) => {
      const r = document.getElementById(id).getBoundingClientRect();
      return { id, x: Math.round(r.x), y: Math.round(r.y), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) };
    });
    const ov = (a, b) => a.x < b.r && b.x < a.r && a.y < b.b && b.y < a.b;
    const ctl = rects.filter((r) => r.id !== 'siteTask');
    const task = rects.find((r) => r.id === 'siteTask');
    const street = document.querySelector('#siteStreet').getBoundingClientRect();
    const sr = { x: street.x, y: street.y, r: street.right, b: street.bottom };
    return {
      ok: rects.every((r) => r.x >= 0 && r.y >= 0 && r.r <= W && r.b <= H)
        && ctl.every((r) => r.w >= 38 && r.h >= 38 && !ov(r, task) && !ov(r, sr)),
      rects: rects.map((r) => `${r.id}:${r.x},${r.y},${r.w}x${r.h}`),
    };
  });
  ok(`${w}×${h} 展开态无越界、不遮挡出任务与底部工具条`, small.ok, small.rects.join(' '));
}

ok('全程无脚本报错', errs.length === 0, errs.slice(0, 5).join(' | '));
await browser.close();
