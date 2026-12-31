// 全量体检：离线清单一致性 / 性能基线 / UI 布局 / 跨模块关联性交叉检查
// 用法：xvfb-run -a node tools/audit-all.mjs   （VERIFY_BASE 可指向线上）
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const WEB = path.join(ROOT, 'web');
const BASE = process.env.VERIFY_BASE || 'http://127.0.0.1:8080/';
const OUT = process.env.AUDIT_OUT || path.join(ROOT, 'tools', 'audit-out');
fs.mkdirSync(OUT, { recursive: true });
const report = { base: BASE, checks: [], metrics: {} };
const ok = (name, pass, detail = '') => {
  report.checks.push({ name, pass: !!pass, detail });
  console.log((pass ? 'PASS ' : 'FAIL ') + name, detail);
  if (!pass) process.exitCode = 1;
};
const walk = (dir, base = '') => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? walk(path.join(dir, e.name), base + e.name + '/') : [base + e.name]);

/* ---------- 1) 构建产物与离线缓存清单 ---------- */
const sw = fs.readFileSync(path.join(WEB, 'sw.js'), 'utf8');
const version = /const CACHE = 'car-factory-' \+ "([^"]+)"/.exec(sw)?.[1] || '';
const core = JSON.parse(/const CORE = (\[[\s\S]*?\]);/.exec(sw)?.[1] || '[]');
const voices = JSON.parse(/const VOICES = (\{[\s\S]*?\});/.exec(sw)?.[1] || '{}');
report.metrics.version = version;
const corePaths = core.map((u) => u.replace(/^\.\//, '').split('?')[0]);
const missing = corePaths.filter((p) => !fs.existsSync(path.join(WEB, p)));
ok('离线清单 CORE 中每个文件在构建产物里都存在', missing.length === 0, missing.join(','));

const assets = walk(WEB).filter((p) => !p.startsWith('audio/') && p !== 'sw.js');
const voiceSet = new Set(Object.keys(voices).map((p) => p.replace(/^\.\//, '')));
const coreSet = new Set(corePaths);
const uncached = assets.filter((p) => !coreSet.has(p) && !voiceSet.has(p));
ok('静态资源全部纳入离线缓存（语音走独立缓存）', uncached.length === 0,
  `${uncached.length} 个遗漏: ` + uncached.slice(0, 8).join(','));
report.metrics.assets = assets.length;
report.metrics.coreCount = core.length;
report.metrics.voiceCount = Object.keys(voices).length;

const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
ok('主页引用版本指纹与 SW 一致', html.includes(`app.js?v=${version}`) && html.includes(`style.css?v=${version}`));
ok('农场与赶海入口文件齐备', ['farm/index.html', 'farm/farm.js', 'farm/config.js', 'sea/index.html'].every((p) => fs.existsSync(path.join(WEB, p))));

/* ---------- 2) 浏览器性能与 UI 巡检 ---------- */
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
const errs = [];
const failed = [];
const slow = [];
ctx.on('page', (p) => {
  p.on('pageerror', (e) => errs.push('pageerror ' + String(e).slice(0, 200)));
  p.on('console', (m) => m.type() === 'error' && errs.push('console ' + m.text().slice(0, 200)));
});
await ctx.addInitScript(() => {
  window.__long = [];
  try { new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(Math.round(e.duration)))).observe({ entryTypes: ['longtask'] }); } catch (e) {}
  try { localStorage.setItem('qiaqia_adventure_v1', JSON.stringify({ named: true, driverName: '恰恰', totalStars: 300, muted: true })); } catch (e) {}
});
const page = await ctx.newPage();
page.on('requestfailed', (r) => failed.push(r.url().split('?')[0] + ' ' + (r.failure()?.errorText || '')));
page.on('response', (r) => r.status() >= 400 && failed.push(r.status() + ' ' + r.url().split('?')[0]));
const t0 = Date.now();
await page.goto(BASE + '#test', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2000);
report.metrics.firstPaintMs = Date.now() - t0;
await page.evaluate(() => document.querySelector('#start')?.click());
await page.waitForTimeout(1200);

const perf = await page.evaluate(async () => {
  const nav = performance.getEntriesByType('navigation')[0] || {};
  const res = performance.getEntriesByType('resource');
  const gaps = [];
  await new Promise((done) => {
    let last = 0, n = 0;
    const step = (t) => { if (last) gaps.push(t - last); last = t; if (++n < 90) requestAnimationFrame(step); else done(); };
    requestAnimationFrame(step);
  });
  gaps.sort((a, b) => a - b);
  // 逻辑帧率：暂停 WebGL 绘制后测纯 JS 循环，排除软件光栅化环境差异
  const r = window.__t.renderer, orig = r.render.bind(r);
  r.render = () => {};
  const logic = [];
  await new Promise((done) => {
    let last = 0, n = 0;
    const step = (t) => { if (last) logic.push(t - last); last = t; if (++n < 45) requestAnimationFrame(step); else done(); };
    requestAnimationFrame(step);
  });
  r.render = orig;
  return {
    domNodes: document.querySelectorAll('*').length,
    resourceCount: res.length,
    transferKB: Math.round(res.reduce((s, r) => s + (r.transferSize || 0), 0) / 1024),
    domContentLoaded: Math.round(nav.domContentLoadedEventEnd || 0),
    avgFrameMs: Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length * 10) / 10,
    p95FrameMs: Math.round(gaps[Math.floor(gaps.length * 0.95)] * 10) / 10,
    logicFrameMs: Math.round(logic.slice(5).reduce((a, b) => a + b, 0) / Math.max(1, logic.length - 5) * 10) / 10,
    drawCalls: r.info.render.calls,
    triangles: r.info.render.triangles,
    longTasks: window.__long || [],
    heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
  };
});
Object.assign(report.metrics, perf);
ok('首屏 DOM 节点数在合理范围（< 3000）', perf.domNodes < 3000, String(perf.domNodes));
ok('首屏传输体积 < 4MB（素材按需加载）', perf.transferKB < 4096, perf.transferKB + 'KB');
ok('DOMContentLoaded < 6s', perf.domContentLoaded < 6000, perf.domContentLoaded + 'ms');
ok('JS 逻辑帧间隔 < 33ms（纯代码循环无卡顿）', perf.logicFrameMs < 33, perf.logicFrameMs + 'ms');
// 软件 WebGL 首帧着色器编译本身 ~1s，硬阈值按该环境基线设 2.5s
ok('首屏无超 2.5s 的解析长任务', !perf.longTasks.slice(0, 5).some((x) => x > 2500), JSON.stringify(perf.longTasks.slice(0, 5)));

// UI 巡检：越界、文字截断、点击目标过小
const uiScan = async (label) => {
  const r = await page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight;
    const vis = (e) => { const s = getComputedStyle(e); const b = e.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0.05 && b.width > 0 && b.height > 0; };
    const over = [], clipped = [], tiny = [], overlap = [];
    for (const e of document.querySelectorAll('body *')) {
      if (e.closest('#farmUI') || e.closest('#seaUI') || e.tagName === 'CANVAS' || e.tagName === 'IFRAME') continue;
      if (!vis(e)) continue;
      const b = e.getBoundingClientRect();
      const s = getComputedStyle(e);
      if (s.position === 'fixed' || s.position === 'absolute') {
        if ((b.right > vw + 3 || b.bottom > vh + 3 || b.left < -3 || b.top < -3) && !e.id.includes('cover') && !e.className.toString().includes('sky'))
          over.push(`${e.tagName}#${e.id}.${e.className}`.slice(0, 80));
      }
      if (e.matches('button,.btn,button *') && s.overflow === 'hidden' && e.scrollWidth > e.clientWidth + 3) clipped.push((e.textContent || '').slice(0, 24));
      if (e.matches('button') && (b.width < 30 || b.height < 26)) tiny.push(`${(e.textContent || e.id).slice(0, 16)}:${Math.round(b.width)}x${Math.round(b.height)}`);
    }
    return { over: over.slice(0, 12), clipped: clipped.slice(0, 12), tiny: tiny.slice(0, 12), nodes: document.querySelectorAll('*').length };
  });
  await page.screenshot({ path: path.join(OUT, label + '.png') });
  ok(`UI 巡检 ${label}：无越界固定层`, r.over.length === 0, JSON.stringify(r.over));
  ok(`UI 巡检 ${label}：无按钮文字截断`, r.clipped.length === 0, JSON.stringify(r.clipped));
  ok(`UI 巡检 ${label}：无过小点击目标`, r.tiny.length === 0, JSON.stringify(r.tiny));
  return r;
};
await uiScan('town');

/* ---------- 3) 跨模块关联性交叉检查 ---------- */
const econ = await page.evaluate(() => {
  const a = window.__t.account;
  const before = a.totalStars;
  window.__t.save.addStars(10);
  const mid = window.__t.account.totalStars;
  const spent = window.__t.save.spendStars(4);
  const after = window.__t.account.totalStars;
  const saved = JSON.parse(localStorage.getItem('qiaqia_adventure_v1'));
  return { before, mid, after, spent, saved: saved.totalStars };
});
ok('星星经济：加星/扣星与存档一致', econ.mid === econ.before + 10 && econ.after === econ.before + 6 && econ.saved === econ.after && econ.spent !== false, JSON.stringify(econ));

const cross = await page.evaluate(() => {
  const a = window.__t.account;
  const k0 = '-2,-1', k1 = '-1,-1';
  a.townGrid[k0] = 'a'; a.townGrid[k1] = 'a';
  a.farm.active = true;
  a.farm.plots = [{ key: k0, gx: -2, gz: -1, decor: ['roof'] }, { key: k1, gx: -1, gz: -1, decor: [] }];
  a.farm.animals = [{ id: 'x1', kind: 'cat', variant: 'orange', plot: k0, slot: 0, full: 80, clean: 80, mood: 80, day: a.farm.day, count: 0, bond: 0, lastTick: Date.now() }];
  return { plots: a.farm.plots.length, cells: [a.townGrid[k0], a.townGrid[k1]], ready: window.__t.farmReady(), weather: window.__t.weather };
});
ok('小镇网格 / 农场地块 / 入场判定一致', cross.cells.every((c) => c === 'a') && cross.ready === true, JSON.stringify(cross));

await page.evaluate(() => window.__t.setTownWeather('rain'));
await page.evaluate(() => window.__t.openFarm());
await page.waitForFunction(() => !!document.querySelector('#farmFrame')?.contentWindow?.__farm, { timeout: 12000 });
const ff = page.frames().find((f) => f.url().includes('farm/index.html'));
await ff.waitForFunction(() => window.__farm.state().weather === 'rain', { timeout: 6000 });
const farmState = await ff.evaluate(() => window.__farm.state());
ok('小镇天气 ↔ 农场页同步（含顶棚保护）', farmState.weather === 'rain' && farmState.farm.animals.every((a) => !a.wet), JSON.stringify({ weather: farmState.weather, wet: farmState.farm.animals.map((a) => a.wet) }));
await uiScan('farm');

// 农场退出后父档回写 + 徽章 + 小镇天气一致
await ff.evaluate(() => window.__farm.exit());
await page.waitForTimeout(600);
const afterFarm = await page.evaluate(() => {
  const a = window.__t.account;
  return { active: window.__t.farmActive, weather: window.__t.weather, savedWeather: JSON.parse(localStorage.getItem('qiaqia_adventure_v1')).weather, animals: a.farm.animals.length, badges: a.badges.filter((x) => x.startsWith('farm_')) };
});
ok('退出农场后父档天气/动物/徽章一致', afterFarm.active === false && afterFarm.weather === 'rain' && afterFarm.savedWeather === 'rain' && afterFarm.animals >= 1 && afterFarm.badges.includes('farm_first'), JSON.stringify(afterFarm));

// Service Worker 安装与缓存命中
const swKeys = await page.evaluate(async () => {
  const names = await caches.keys();
  const target = names.find((n) => n.startsWith('car-factory-'));
  return target ? { name: target, count: (await (await caches.open(target)).keys()).length } : null;
});
ok('Service Worker 已安装且核心缓存齐全', !!swKeys && swKeys.name === 'car-factory-' + version && swKeys.count >= core.length - 1,
  JSON.stringify({ swKeys, core: core.length }));

ok('全程无脚本报错', errs.length === 0, errs.slice(0, 5).join(' | '));
ok('全程无资源加载失败', failed.length === 0, failed.slice(0, 5).join(' | '));
report.errors = errs; report.failed = failed;
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
console.log('\n体检报告：' + path.join(OUT, 'report.json'));
console.log(`通过 ${report.checks.filter((c) => c.pass).length}/${report.checks.length}`);
await browser.close();
