// 局部自检：出任务封面不再塌陷、选车面板能滑动看完全部 20 辆车、
// 红绿灯/高速口/出口/隧道/车祸全部改成英语启蒙题、撞到障碍弹出英语或数学小题
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const web = path.join(root, 'web');
const exe = path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const mime = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const f = path.join(web, u === '/' ? 'index.html' : u);
  if (!f.startsWith(web) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': mime[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/index.html#test`;

const browser = await chromium.launch({
  executablePath: exe,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror ' + e.message.slice(0, 220)));
page.on('console', (m) => m.type() === 'error' && errors.push('console ' + m.text().slice(0, 220)));
page.on('requestfailed', (r) => errors.push('reqfail ' + r.url().split('/').pop()));
const wait = (ms) => page.waitForTimeout(ms);
const ok = (n, v, more = '') => { console.log(n, v ? 'OK' : 'FAIL', more); if (!v) process.exitCode = 1; };

await page.goto(base);
await wait(1600);
await page.evaluate(() => localStorage.setItem('qiaqia_adventure_v1', JSON.stringify({ named: true, driverName: '恰恰', totalStars: 300, starPeak: 300, muted: true })));
await page.reload(); await wait(1400);
await page.click('#start'); await wait(900);

/* 1) 出任务三张封面：1024×768 学习机横屏 + 800×480 小屏，卡片都要立得住 */
await page.evaluate(() => document.querySelector('#siteTask').click()); await wait(350);
const measure = () => page.evaluate(() => [...document.querySelectorAll('#taskPick .taskCard')].map((b) => {
  const r = b.getBoundingClientRect();
  const im = b.querySelector('.taskArt');
  return { id: b.id, w: Math.round(r.width), h: Math.round(r.height), nat: im.naturalWidth, shown: im.clientWidth + 'x' + im.clientHeight };
}));
const big = await measure();
console.log('  1024×768 卡片', JSON.stringify(big));
ok('出任务封面在 1024×768 正常显示（不塌陷）',
  big.length === 3 && big.every((c) => c.h >= 200 && c.w >= 180 && c.nat > 100 && /^\d+x\d+$/.test(c.shown) && !c.shown.startsWith('0x')),
  big.map((c) => `${c.id}:${c.w}x${c.h}`).join(' '));
await page.screenshot({ path: path.join(root, 'tools/edu-tasks.png') });

await page.setViewportSize({ width: 800, height: 480 }); await wait(350);
const small = await measure();
console.log('  800×480 卡片', JSON.stringify(small));
ok('小屏 800×480 封面也不塌陷', small.length === 3 && small.every((c) => c.h >= 110 && c.w >= 130), small.map((c) => `${c.w}x${c.h}`).join(' '));
await page.screenshot({ path: path.join(root, 'tools/edu-tasks-small.png') });
await page.setViewportSize({ width: 1024, height: 768 }); await wait(300);
await page.evaluate(() => document.querySelector('#taskClose').click()); await wait(200);

/* 2) 选车面板：能接住手势、能滑动，20 辆车都能看到（1024×640 模拟学习机浏览器实际可视高度） */
await page.setViewportSize({ width: 1024, height: 640 }); await wait(300);
await page.evaluate(() => document.querySelector('#siteTask').click()); await wait(300);
await page.evaluate(() => document.querySelector('#taskAdv').click()); await wait(900);
const panel = await page.evaluate(() => {
  const p = document.querySelector('#advPick');
  const cs = getComputedStyle(p);
  const r = p.getBoundingClientRect();
  const hit = document.elementFromPoint(Math.round(r.left + r.width / 2), Math.round(r.top + 60));
  return {
    pe: cs.pointerEvents, touch: cs.touchAction, oy: cs.overflowY,
    sh: p.scrollHeight, ch: p.clientHeight, top: Math.round(r.top), bottom: Math.round(r.bottom),
    hitInPanel: !!hit && p.contains(hit),
    cars: document.querySelectorAll('#advCarGrid button').length,
  };
});
console.log('  面板', JSON.stringify(panel));
ok('选车面板接住点击且可纵向滑动', panel.pe === 'auto' && panel.touch === 'pan-y' && panel.oy === 'auto' && panel.hitInPanel, JSON.stringify(panel));
ok('20 辆车放得下需要滚动', panel.cars === 20 && panel.sh > panel.ch, `scrollH ${panel.sh} / clientH ${panel.ch}`);
ok('面板不超出屏幕', panel.top >= 0 && panel.bottom <= 640, `${panel.top}..${panel.bottom}`);

// 鼠标滚轮在面板上滚到底
await page.mouse.move(512, 420);
await page.mouse.wheel(0, 900); await wait(350);
await page.mouse.wheel(0, 900); await wait(350);
const scrolled = await page.evaluate(() => {
  const p = document.querySelector('#advPick');
  const last = document.querySelector('#advCarGrid button:last-child');
  const pr = p.getBoundingClientRect(), lr = last.getBoundingClientRect();
  const hit = document.elementFromPoint(Math.round(lr.left + lr.width / 2), Math.round(lr.top + lr.height / 2));
  return {
    scrollTop: Math.round(p.scrollTop), max: Math.round(p.scrollHeight - p.clientHeight),
    last: last.querySelector('span').textContent,
    lastVisible: lr.top >= pr.top && lr.bottom <= pr.bottom + 1,
    hitLast: !!hit && (hit === last || last.contains(hit)),
  };
});
console.log('  滚到底', JSON.stringify(scrolled));
ok('滚轮能滚到最后一辆车并看全', scrolled.scrollTop > 0 && scrolled.lastVisible && scrolled.hitLast,
  `scrollTop ${scrolled.scrollTop}/${scrolled.max}，最后一辆「${scrolled.last}」`);
await page.screenshot({ path: path.join(root, 'tools/edu-scroll.png') });

// 触屏手势（学习机上就是用手指滑）
const cdp = await page.context().newCDPSession(page);
await page.evaluate(() => { document.querySelector('#advPick').scrollTop = 0; }); await wait(150);
try {
  await cdp.send('Input.synthesizeScrollGesture', { x: 512, y: 560, yDistance: -260, gestureSourceType: 'touch', speed: 900 });
} catch (e) { console.log('  touch gesture error', e.message.slice(0, 120)); }
await wait(400);
const dragged = await page.evaluate(() => Math.round(document.querySelector('#advPick').scrollTop));
ok('触屏手指上滑也能滚动', dragged > 30, `scrollTop ${dragged}（可滚动 ${scrolled.max}px）`);

await page.setViewportSize({ width: 1024, height: 768 }); await wait(300);
/* 3) 真正上路：撞到障碍 → 弹出英语题并停车，答对奖励星星；下一次撞障碍 → 数学题 */
await page.evaluate(() => document.querySelector('#advCarGrid button').click()); await wait(1200);
await page.evaluate(() => { const a = window.__t.adventure; a.startRoad(); a.items.forEach((i) => i.m.removeFromParent()); a.items = []; }); await wait(500);
const startState = await page.evaluate(() => { const a = window.__t.adventure; return { phase: a.phase, car: a.carMeta.id, lane: a.lane, v: +a.v.toFixed(2) }; });
console.log('  上路', JSON.stringify(startState));
const stars0 = await page.evaluate(() => window.__t.adventure.stars);

await page.evaluate(() => { const a = window.__t.adventure; a.items.forEach((i) => i.m.removeFromParent()); a.items = []; a.drop('log', a.x + 6, a.lane); });
await page.waitForFunction(() => { const a = window.__t.adventure; return a.ask && a.ask.mode === 'word' && !a.ask.wait; }, null, { timeout: 20000 });
const afterBump1 = await page.evaluate(() => {
  const a = window.__t.adventure;
  return {
    ask: a.ask && { mode: a.ask.mode, step: !!a.ask.step },
    robot: !document.querySelector('#advRobot').hidden,
    text: document.querySelector('#advRobotText').textContent,
    opts: [...document.querySelectorAll('#advRobotCards .robotCard')].map((b) => b.textContent),
    stars: a.stars,
  };
});
console.log('  撞到木头', JSON.stringify(afterBump1));
ok('撞到障碍弹出英语单词题', afterBump1.ask?.mode === 'word' && afterBump1.robot && afterBump1.text.includes('木头') && afterBump1.text.includes('英语'),
  afterBump1.text);
ok('英语题三个选项里有 Wood', afterBump1.opts.some((o) => o.includes('Wood')) && afterBump1.opts.length === 3, afterBump1.opts.join(' / '));
await page.waitForFunction(() => window.__t.adventure.v < 2, null, { timeout: 20000 }).catch(() => {});
const stoppedV = await page.evaluate(() => +window.__t.adventure.v.toFixed(2));
ok('答题时车会停下来等', stoppedV < 2.2, `v=${stoppedV}`);
await page.screenshot({ path: path.join(root, 'tools/edu-bump-en.png') });

await page.evaluate(() => [...document.querySelectorAll('#advRobotCards .robotCard')].find((b) => b.dataset.ok === '1')?.click());
await page.waitForFunction(() => !window.__t.adventure.ask, null, { timeout: 45000 });
const freed = await page.evaluate(() => { const a = window.__t.adventure; return { ask: !!a.ask, stars: a.stars, bubble: document.querySelector('#advBubble').textContent }; });
ok('答对英语题后继续出发并奖励 1 颗星', !freed.ask && freed.stars === stars0 + 1, `stars ${freed.stars} ${freed.bubble}`);

// 再撞一次：应轮到数学题
await page.evaluate(() => { const a = window.__t.adventure; a.items.forEach((i) => i.m.removeFromParent()); a.items = []; a.drop('hay', a.x + 6, a.lane); });
await page.waitForFunction(() => { const a = window.__t.adventure; return a.ask && a.ask.mode === 'math' && !a.ask.wait; }, null, { timeout: 45000 });
const afterBump2 = await page.evaluate(() => {
  const a = window.__t.adventure;
  return {
    ask: a.ask && { mode: a.ask.mode, bump: a.ask.bump },
    math: !document.querySelector('#advMath').hidden,
    text: document.querySelector('#advMathText').textContent,
    dots: document.querySelector('#advMathDots').textContent,
    stars: a.stars,
  };
});
console.log('  撞到干草堆', JSON.stringify(afterBump2));
await page.waitForFunction(() => window.__t.adventure.v < 1.2, null, { timeout: 20000 }).catch(() => {});
const stoppedV2 = await page.evaluate(() => +window.__t.adventure.v.toFixed(2));
ok('再次撞障碍弹出数学题并停车', afterBump2.ask?.mode === 'math' && afterBump2.ask.bump && afterBump2.math && afterBump2.text.includes('碰到障碍') && stoppedV2 < 2.2,
  `${afterBump2.text} v=${stoppedV2}`);
await page.screenshot({ path: path.join(root, 'tools/edu-bump-math.png') });
await page.evaluate(() => [...document.querySelectorAll('#advMathCards .mathCard')].find((b) => b.dataset.ok === '1')?.click());
await page.waitForFunction(() => !window.__t.adventure.ask, null, { timeout: 45000 });
const freed2 = await page.evaluate(() => { const a = window.__t.adventure; return { ask: !!a.ask, stars: a.stars }; });
ok('答对数学题后继续出发并奖励 1 颗星', !freed2.ask && freed2.stars === afterBump2.stars + 1, `stars ${freed2.stars}`);

/* 4) 所有闸口都是英语启蒙题，逐步答完能正常放行 */
const gates = await page.evaluate(() => {
  const a = window.__t.adventure;
  const out = [];
  const run = (kind, extra = {}) => {
    a.ask = null;
    document.querySelector('#advRobot').hidden = true;
    document.querySelector('#advMath').hidden = true;
    a.x = -300; a.v = 0;
    const stars0 = a.stars;
    a.headlamp = false;
    document.querySelector('#advPass').hidden = true;
    const gate = { kind, x: -200, open: false, light: 'red', ...extra };
    a.startAsk(gate);
    const steps = [];
    for (let i = 0; i < 5 && a.ask; i++) {
      const vis = !document.querySelector('#advRobot').hidden;
      const ask = document.querySelector('#advRobotText').textContent;
      const opts = [...document.querySelectorAll('#advRobotCards .robotCard')].map((b) => ({ ok: b.dataset.ok === '1', txt: b.textContent }));
      steps.push({ vis, ask, opts });
      const right = document.querySelector('#advRobotCards .robotCard[data-ok="1"]');
      if (!right) break;
      right.click();
      a.updateAsk(20);
    }
    out.push({ kind, steps, open: gate.open, light: gate.light, headlamp: a.headlamp, pass: !document.querySelector('#advPass').hidden, tow: gate.tow, stars: a.stars - stars0 });
  };
  run('trafficLight');
  run('tollIn');
  run('tollOut');
  run('tunnel');
  run('accident');
  a.startAsk({ kind: 'robot', wordId: 'rock', open: false, x: -100 });
  const robotAsk = document.querySelector('#advRobotText').textContent;
  const robotOpts = [...document.querySelectorAll('#advRobotCards .robotCard')].map((b) => b.textContent);
  document.querySelector('#advRobotCards .robotCard[data-ok="1"]').click();
  a.updateAsk(20);
  a.ask = null;
  // 能量补给站（数学闸口）仍保留
  const mGate = { kind: 'math', open: false };
  const starsM = a.stars;
  a.startAsk(mGate);
  const mathShot = { vis: !document.querySelector('#advMath').hidden, text: document.querySelector('#advMathText').textContent };
  document.querySelector('#advMathCards .mathCard[data-ok="1"]').click();
  a.updateAsk(20);
  return { out, robotAsk, robotOpts, mathShot, mathOpen: mGate.open, mathStars: a.stars - starsM };
});
let gateTypesOk = true;
const want = { trafficLight: ['Red light', 'Green light'], tollIn: ['Highway'], tollOut: ['Exit', 'Pay'], tunnel: ['Tunnel'], accident: ['Police'] };
for (const g of gates.out) {
  const targets = want[g.kind];
  const okType = g.steps.length === targets.length && g.steps.every((s, i) => {
    const right = s.opts.find((o) => o.ok);
    return s.vis && right && right.txt.includes(targets[i]) && s.opts.length === 3 && s.ask.includes('英语');
  });
  const opened = g.open === true;
  console.log(`  ${g.kind}:`, g.steps.map((s) => s.ask).join(' → '), '| open', g.open, 'light', g.light, 'tow', g.tow, 'stars', g.stars);
  if (!okType || !opened) gateTypesOk = false;
}
ok('红绿灯/高速入口/出口/隧道/车祸全部是英语题且答完放行', gateTypesOk,
  gates.out.map((g) => `${g.kind}:${g.steps.length}题`).join(' '));
const byKind = Object.fromEntries(gates.out.map((g) => [g.kind, g]));
ok('红绿灯答对后变绿灯、隧道开车灯、车祸叫拖车、高速口拿卡/出口交卡',
  byKind.trafficLight.light === 'green' && byKind.tollIn.pass === true && byKind.tollOut.pass === false
  && byKind.tunnel.headlamp === true && byKind.accident.tow === true,
  JSON.stringify(gates.out.map((g) => ({ k: g.kind, open: g.open, light: g.light, headlamp: g.headlamp, pass: g.pass, tow: g.tow }))));
ok('小机器人搬路障仍是英语单词题', gates.robotAsk.includes('石头') && gates.robotOpts.some((o) => o.includes('Rock')) && gates.robotOpts.length === 3,
  gates.robotAsk);
ok('能量补给站数学题仍正常', gates.mathShot.vis && gates.mathOpen && gates.mathShot.text.includes('补给站') && gates.mathStars === 5,
  gates.mathShot.text);

// 截图：红绿灯英语题界面
await page.evaluate(() => {
  const a = window.__t.adventure;
  a.ask = null; a.x = -300; a.v = 0;
  a.startAsk({ kind: 'trafficLight', x: -200, open: false, light: 'red' });
}); await wait(500);
await page.screenshot({ path: path.join(root, 'tools/edu-gate.png') });
await page.evaluate(() => { const a = window.__t.adventure; a.ask = null; document.querySelector('#advRobot').hidden = true; });

/* 5) 新增语音都真的打包进了 web/ */
const voiceIds = ['en_word_red_light', 'en_word_green_light', 'en_word_stop', 'en_word_go', 'en_word_highway', 'en_word_exit', 'en_word_tunnel', 'en_word_pay', 'en_word_police', 'en_word_doctor', 'en_word_driver', 'en_word_sand', 'en_word_hay', 'en_word_ice', 'en_gate_redlight_ok', 'en_gate_highway_ok', 'adv_en_redlight_q', 'adv_en_highway_q', 'adv_en_tunnel_q', 'en_bump_tell', 'adv_bump_math_tell'];
const voices = await page.evaluate(async (ids) => {
  const out = [];
  for (const id of ids) {
    const r = await fetch(`audio/${id}.mp3`);
    const b = await r.blob();
    out.push({ id, ok: r.ok, size: b.size });
  }
  return out;
}, voiceIds);
const badVoice = voices.filter((v) => !v.ok || v.size < 2000);
/* 6) 加速带：数量更多、不与星星水果同位、捡到持续约 10 秒 */
await page.evaluate(() => { const a = window.__t.adventure; a.startRoad(); a.v = 0; }); await wait(500);
const boostGen = await page.evaluate(() => {
  const a = window.__t.adventure;
  const boosts = a.items.filter((i) => i.type === 'boost');
  const others = a.items.filter((i) => i.type !== 'boost');
  let minGap = 999;
  for (const b of boosts) for (const o of others) minGap = Math.min(minGap, Math.abs(o.x - b.x));
  return { n: boosts.length, minGap: +minGap.toFixed(1), lanes: [...new Set(boosts.map((b) => b.lane))].sort(), goods: a.items.filter((i) => i.type === 'star' || ['apple', 'banana', 'orange', 'grape', 'pear', 'peach'].includes(i.type)).length };
});
console.log('  加速带分布', JSON.stringify(boostGen));
ok('加速带数量变多且分散在各车道', boostGen.n >= 5 && boostGen.lanes.length >= 2, JSON.stringify(boostGen));
ok('加速带不与星星/水果/障碍同位', boostGen.minGap >= 4, `最近间距 ${boostGen.minGap}m`);
await page.evaluate(() => {
  const a = window.__t.adventure;
  const b = a.items.find((i) => i.type === 'boost');
  a.x = b.x - 1.5; a.lane = b.lane; a.z = (b.lane - 1) * 4.6; a.v = 14; a.boostUntil = 0;
});
await page.waitForFunction(() => window.__t.adventure.boostUntil > 0, null, { timeout: 30000 });
const boostNow = await page.evaluate(() => {
  const a = window.__t.adventure;
  return { left: +(a.boostUntil - a.time).toFixed(2), bubble: document.querySelector('#advBubble').textContent, fast: +(a.v / 19).toFixed(2) };
});
console.log('  捡到加速带', JSON.stringify(boostNow));
ok('加速效果持续约 10 秒', boostNow.left > 9.0 && boostNow.left <= 10.05, `剩余 ${boostNow.left}s ${boostNow.bubble}`);

ok('新增英语与提示语音全部可播放', badVoice.length === 0, `${voices.length} 条，最小 ${Math.min(...voices.map((v) => v.size))} 字节` + (badVoice.length ? ' 缺：' + badVoice.map((v) => v.id).join(',') : ''));

ok('无报错', errors.length === 0, errors.slice(0, 6).join(' | '));
await browser.close();
server.close();
