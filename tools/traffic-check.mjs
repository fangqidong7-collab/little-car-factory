// 局部自检：NPC 车给星星水果让道 + 红绿灯前排队不穿模、不弹车不说教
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

await page.goto('file://' + path.join(root, 'index.html') + '#test');
await wait(1300);
await page.evaluate(() => localStorage.setItem('qiaqia_adventure_v1', JSON.stringify({ named: true, driverName: '恰恰', totalStars: 300, muted: true })));
await page.reload(); await wait(1200);
await page.click('#start'); await wait(500);
await page.click('#siteTask'); await wait(300); await page.click('#taskAdv'); await wait(900);

// 进入 run 阶段
await page.evaluate(() => window.__t.adventure.startRoad());
await wait(250);
ok('已进大冒险上路阶段', await page.evaluate(() => window.__t.adventure.phase === 'run'));

// 场景 A：星星/水果车道上摆一辆 NPC 车，看它是否主动让道、主角能否拾取且不被说教
const A = await page.evaluate(() => {
  const a = window.__t.adventure;
  const bonus = a.items.find((i) => !i.hit && (i.type === 'star' || /^fruit/.test(i.type)) && i.x > 90 && i.x < 400);
  if (!bonus) return { err: 'no bonus' };
  const cs = a.traffic.cars;
  cs.forEach((c, k) => { c.x = 2000 + k * 30; c.lane = 0; c.v = 0; c.on = false; });
  const c = cs[0];
  c.x = bonus.x + 1; c.lane = bonus.lane; c.z = (bonus.lane - 1) * 4.6; c.v = 0; c.on = true; c.hitAt = 9;
  // 相邻车道留空，方便让道
  a.x = bonus.x - 12; a.v = a.road ? 12 : 12; a.lane = bonus.lane; a.z = (bonus.lane - 1) * 4.6;
  a.bubbleUntil = 0;
  const bubbles = [];
  const oldBubble = a.bubble.bind(a);
  a.bubble = (t) => { bubbles.push(t); oldBubble(t); };
  const before = a.stars + a.fruitCount;
  for (let k = 0; k < 110; k++) a.frame(1 / 60);
  a.bubble = oldBubble;
  return {
    bonusType: bonus.type, bonusLane: bonus.lane, bonusHit: bonus.hit,
    carLane: c.lane, carZ: c.z, carPush: c.push, carX: c.x,
    got: a.stars + a.fruitCount > before, bubbles,
    overlap: bonus.hit === false && Math.abs(c.x - bonus.x) < 3 && Math.abs(c.z - (bonus.lane - 1) * 4.6) < 2,
  };
});
console.log('场景A', JSON.stringify(A));
ok('NPC 主动换道给星星水果让路', A.carLane !== A.bonusLane, `${A.bonusLane} → ${A.carLane}`);
ok('主角顺利拾到道具', A.got && A.bonusHit);
ok('没有弹开NPC车', A.carPush === 0, String(A.carPush));
ok('没有「碰到/旁边有车」说教', !A.bubbles.some((b) => /碰到|旁边有车/.test(b)), A.bubbles.join(' | '));

// 场景 B：红绿灯停车线前已有 NPC 车，主角应排在后头，不穿模不弹车
const B = await page.evaluate(() => {
  const a = window.__t.adventure;
  const gate = a.gates.find((g) => !g.open && g.kind !== 'tunnel');
  if (!gate) return { err: 'no gate' };
  const cs = a.traffic.cars;
  cs.forEach((c, k) => { c.x = 2000 + k * 30; c.lane = 0; c.v = 0; c.on = false; });
  // 三条车道都在红灯前排着，NPC 换不开道，主角必须跟在后面排队
  const c = cs[0];
  c.x = gate.x - 8.5; c.lane = 1; c.z = 0; c.v = 0; c.on = true; c.hitAt = 9; c.push = 0;
  [1, 2].forEach((k) => { cs[k].x = gate.x - 8.5; cs[k].lane = k === 1 ? 0 : 2; cs[k].z = (cs[k].lane - 1) * 4.6; cs[k].v = 0; cs[k].on = true; cs[k].hitAt = 9; });
  a.eventDone = true; a.eventState = { active: false, taps: 0, need: 3 };
  a.x = gate.x - 34; a.v = 14; a.lane = 1; a.z = 0; a.ask = null; a.bubbleUntil = 0;
  const bubbles = [];
  const oldBubble = a.bubble.bind(a);
  a.bubble = (t) => { bubbles.push(t); oldBubble(t); };
  // 三车道都排着车时主角只能低速跟车，给足 10 秒挪到排队触发线
  for (let k = 0; k < 600; k++) a.frame(1 / 60);
  a.bubble = oldBubble;
  return {
    gateX: gate.x, ask: !!a.ask, px: a.x, cx: c.x, cLane: c.lane, cPush: c.push,
    front: a.carMeta.front, len: a.carMeta.len,
    gap: (c.x - 2.5) - a.x, // 主角车头到前车车尾的距离，>0 即不穿模
    bubbles,
  };
});
console.log('场景B', JSON.stringify(B));
ok('红灯前正常触发答题', B.ask);
ok('主角停在前车后面、不穿模', B.gap > 0.5, `车距 ${B.gap?.toFixed?.(2)}m`);
ok('没有把红灯前的车弹开', B.cPush === 0 && Math.abs(B.cx - (B.gateX - 8.5)) < 1, `carX=${B.cx?.toFixed?.(2)} push=${B.cPush}`);
ok('没有「碰到/旁边有车」说教', !B.bubbles.some((b) => /碰到|旁边有车/.test(b)), B.bubbles.join(' | '));

// 绿灯后跟着前车起步：继续前进但始终不穿模
const C = await page.evaluate(() => {
  const a = window.__t.adventure;
  const gate = a.gates.find((g) => !g.open && g.kind !== 'tunnel');
  const c = a.traffic.cars[0];
  if (gate) gate.open = true;
  a.ask = null;
  const startX = a.x;
  let minGap = 999;
  for (let k = 0; k < 180; k++) {
    a.frame(1 / 60);
    minGap = Math.min(minGap, (c.x - 2.5) - a.x);
  }
  return { moved: a.x - startX, minGap, cLane: c.lane };
});
console.log('场景C', JSON.stringify(C));
ok('绿灯后顺利起步', C.moved > 5, `前进 ${C.moved?.toFixed?.(1)}m`);
ok('全程与前车保持车距', C.minGap > 0, `最小车距 ${C.minGap?.toFixed?.(2)}m`);

ok('无报错', errors.length === 0, errors.slice(0, 5).join(' | '));
await browser.close();
