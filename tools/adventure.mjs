// 天气大冒险自检：11 种车 × 3 关、选错高亮、小本领、图鉴、存档、退出还原与影子贴地检查
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const exe = path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const out = path.join(root, 'tools', 'adv-shots');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && errors.push(m.text().slice(0, 300)));
const wait = (ms) => page.waitForTimeout(ms);
const shot = (n) => page.screenshot({ path: path.join(out, n + '.png') });

await page.goto('file://' + path.join(root, 'index.html') + '#test');
await wait(1200);
await page.evaluate(() => { const k = 'qiaqia_adventure_v1'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) || '{}'), named: true })); });
await page.reload(); await wait(1200);
await page.click('#start'); await page.evaluate(() => window.__t.goFactory());
await wait(600);

// 1. 检查两栖巴士“下水啦”时柔影是否不再穿地
await page.locator('.garage button').nth(9).click();
await wait(400);
await page.click('[data-act=play]');
await wait(500);
const minBlobY = await page.evaluate(() => {
  const { cur, THREE } = window.__t;
  cur.root.updateMatrixWorld(true);
  let minY = 9;
  cur.shadow.children.forEach((m) => {
    const p = m.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).y;
      if (y < minY) minY = y;
    }
  });
  return +minY.toFixed(4);
});
console.log('两栖巴士柔影最低 Y:', minBlobY, minBlobY >= 0 ? 'OK' : 'FAIL');

// 2. 打开天气大冒险，检查默认名字、选错 2 次高亮、静音、图鉴、存档
await page.evaluate(() => { document.querySelector('#siteTask').click(); document.querySelector('#taskAdv').click(); });
await wait(400);
await shot('01-pick');
const title = await page.textContent('#advPickTitle');
console.log('默认标题:', title);

// 选第 1 辆车进第 1 关改装站
await page.locator('#advCarGrid button').nth(0).click();
await wait(300);
await shot('02-garage');

// 出发前车况检查：点一次检查卡后收起卡片、亮出出发按钮
await page.locator('#advCards button').first().click();
await wait(150);
const checkOk = await page.evaluate(() => document.querySelector('#advCards').hidden && !document.querySelector('#advGo').hidden);
console.log('出发前车况检查:', checkOk ? 'OK' : 'FAIL');

// 3. 11 种车 × 3 关全流程（快速推进道路以覆盖所有组合）
const totalCars = await page.locator('#advCarGrid button').count();
console.log('车辆池总数:', totalCars, totalCars === 20 ? 'OK' : 'FAIL');
let passedRuns = 0;
let skillChecks = { strong: false, clean: false, normal: false };

const runs = [
  ...Array.from({ length: 8 }, (_, lv) => [0, lv]),
  ...Array.from({ length: totalCars - 1 }, (_, i) => [i + 1, i % 8]),
  [6, 6], // strong 推雪 1 下
  [8, 3], // clean 吹沙 1 下
];
// 全程 29 趟要一个多小时；node tools/adventure.mjs 2 只抽最后 2 趟快速看看
const few = Number(process.argv[2]) || runs.length;
for (const [car, lv] of runs.slice(-few)) {
    const ok = await page.evaluate(({ car, lv }) => {
      const a = window.__t.adventure;
      a.carIdx = car;
      a.enterGarage(lv);
      // 新版：出发前只做车况检查，装备在路上的突发天气里临时选择
      document.querySelector('#advCards button')?.click();
      a.startRoad();
      // 逐帧真开完全程，不瞬移；遇到按钮就点，其余时间自己捡星星
      let need = 0;
      let t = 0;
      let tap = 0;
      let specials = 0;
      let asks = 0;
      let crash = 0;
      let wrongPass = 0;
      const wantAsks = a.gates.reduce((sum, g) => sum + (g.kind === 'trafficLight' || g.kind === 'tollOut' ? 2 : 1), 0);
      // 纯逻辑仿真：软件 WebGL 下每帧光栅化 ~0.8s，会拖垮全程跑图；截图阶段再恢复真实渲染
      const origRender = a.renderer.render;
      a.renderer.render = () => {};
      const seen = new Set();
      while (a.phase === 'run' && t < 400) {
        a.frame(1 / 30);
        t += 1 / 30;
        // 直接答对：新版答题卡有 1.05s 防穷举冷却，等冷却结束再点正确项
        if (a.ask && !a.ask.wait && (tap += 1 / 30) > 0.25) {
          tap = 0;
          const btn = document.querySelector('#advAskCards button[data-ok="1"], #advRobotCards button[data-ok="1"], #advMathCards button[data-ok="1"], #advSignCards button[data-ok="1"], #advColorCards button[data-ok="1"]');
          if (btn && !btn.classList.contains('cool') && !btn.classList.contains('dimmed')) { asks++; btn.click(); }
        }
        if (a.gates.some((g) => !g.open && a.x > g.x)) wrongPass++;
        crash = Math.max(crash, a.traffic.cars.filter((c) => c.on && c.hitAt < 0.04).length ? ++crash : crash);
        if (a.eventState?.active) {
          if (!seen.has(a.eventState)) { seen.add(a.eventState); if (!a.eventState.zone) need = a.eventState.need; }
          if (a.eventState.phase === 'gear') {
            document.querySelector('#advGearCards button[data-ok="1"]')?.click();
          } else if ((tap += 1 / 30) > 0.8) { tap = 0; a.tapEvent(); }
        }
      }
      a.renderer.render = origRender;
      specials = a.zones.filter((z) => z.done).length;
      return { gates: a.gates.map((g) => g.kind).join(' '), done: a.phase === 'done' && asks > 0 && !wrongPass, asks, crash, wrongPass, sec: Math.round(t), stars: a.stars, specials, need, skill: a.carMeta.skill.id };
    }, { car, lv });
    if (ok.done) passedRuns++;
    console.log(`车${car} 关${lv + 1}: ${ok.sec} 秒, 专属场景 ${ok.specials}/2, 星 ${ok.stars}, 答题 ${ok.asks}, 碰车 ${ok.crash}, 闯关 ${ok.wrongPass}, [${ok.gates}] ${ok.done ? 'OK' : 'FAIL'}`);
    if (lv === 6 && ok.skill === 'strong' && ok.need === 1) skillChecks.strong = true;
    if (lv === 3 && ok.skill === 'clean' && ok.need === 1) skillChecks.clean = true;
    if (lv === 6 && ok.skill === 'steady' && ok.need === 3) skillChecks.normal = true;
}
console.log(`8关全覆盖通关: ${passedRuns}/${runs.slice(-few).length}`, '本领检查:', skillChecks);

// 拍几张图：结算页、道具图鉴、上路中
await shot('03-done');
await page.locator('#advDoneDex').click({ timeout: 3000 }).catch(() => {});
await wait(250);
await shot('04-dex');
await page.locator('#advDexClose').click({ timeout: 3000 }).catch(() => {});

// 拍一张暴雪上路图
await page.evaluate(() => {
  const a = window.__t.adventure;
  a.carIdx = 0;
  a.enterGarage(6);
  a.installed = ['chain', 'tarp'];
  a.startRoad();
  a.x = 80;
  a.frame(0.016);
});
await wait(200);
await shot('05-road-snow');

// 不碰屏幕时车必须走直线；真实点击三条车道，车要去到对应车道；履带要跟着走
const drift = await page.evaluate(() => {
  const a = window.__t.adventure;
  a.carIdx = 3; a.enterGarage(0); a.startRoad();
  const belt = a.rig.belts[0].mesh.instanceMatrix.array.slice();
  const roller = a.rig.rollers[0].g.rotation.z;
  let z = 0; let yaw = 0;
  while (a.x < a.gates[0].x - 70) { a.frame(1 / 60); z = Math.max(z, Math.abs(a.z)); yaw = Math.max(yaw, Math.abs(a.rig.root.rotation.y)); }
  return { z, yaw, belt: a.rig.belts[0].mesh.instanceMatrix.array.some((v, i) => Math.abs(v - belt[i]) > 0.01), roller: a.rig.rollers[0].g.rotation.z !== roller };
});
console.log('不操作时偏移:', drift.z, '转角:', drift.yaw, '履带动:', drift.belt, '履带轮动:', drift.roller, drift.z === 0 && drift.yaw === 0 && drift.belt && drift.roller ? 'OK' : 'FAIL');
for (const [w, h] of [[1280, 800], [800, 1280]]) {
  await page.setViewportSize({ width: w, height: h });
  await page.evaluate(() => { const a = window.__t.adventure; a.carIdx = 3; a.enterGarage(0); a.startRoad(); });
  await wait(1200);
  const got = [];
  for (const lane of [2, 0, 1, 2]) {
    const at = await page.evaluate((l) => { const a = window.__t.adventure; const v = new window.__t.THREE.Vector3(a.x + 12, 0, (l - 1) * 4.6).project(a.road.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }, lane);
    await page.mouse.click(...at);
    await wait(150);
    if (lane === 0) await shot(`06-tap-${w}`);
    await wait(800);
    got.push(await page.evaluate((l) => { const a = window.__t.adventure; return a.lane === l && Math.abs(a.z - (l - 1) * 4.6) < 0.3; }, lane));
  }
  console.log(`点车道 ${w}x${h}:`, got.every(Boolean) ? 'OK' : 'FAIL', got);
}
await page.setViewportSize({ width: 1280, height: 800 });

// 测试退出还原
await page.click('#advExit');
await wait(300);
const restored = await page.evaluate(() => !window.__t.cur._advGear && window.__t.cur.root.scale.x === 1);
console.log('退出还原:', restored ? 'OK' : 'FAIL');

// 测试存档
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('qiaqia_adventure_v1') || '{}'));
console.log('存档解锁关:', saved.unlocked, '徽章数:', saved.badges?.length, '图鉴数:', saved.gears?.length);

await browser.close();
console.log('errors:', errors.length ? [...new Set(errors)] : 'none');
