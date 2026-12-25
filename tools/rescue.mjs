// 救援中心自检：用真实手势玩完五个小游戏，检查选错、借车和自己的车的星星、中途退出、再次进入。
// 用法：node tools/rescue.mjs [宽] [高] [只跑哪个：fire ambulance police-traffic police-chase tow rules]
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';

const [W, H] = [Number(process.argv[2]) || 1024, Number(process.argv[3]) || 640];
const KINDS = ['fire', 'ambulance', 'police-traffic', 'police-chase', 'tow'];
const only = [...KINDS, 'rules'].find((k) => k === process.argv[4]);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const exe = path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-mac-arm64/chrome-headless-shell');
const out = path.join(root, 'tools', 'rescue-shots');
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.stack.slice(0, 400)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)));
page.on('requestfailed', (r) => { if (!/ERR_ABORTED/.test(r.failure()?.errorText)) errors.push('load ' + r.url().slice(-60)); });
const wait = (ms) => page.waitForTimeout(ms);
const shot = (n) => page.screenshot({ path: path.join(out, `${W}-${n}.png`) });
const ok = (name, v, more = '') => { console.log(name, v ? 'OK' : 'FAIL', more); if (!v) process.exitCode = 1; return v; };
const save = () => page.evaluate(() => JSON.parse(localStorage.getItem('qiaqia_adventure_v1') || '{}'));
const until = async (fn, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await wait(60); } return false; };
// 读游戏里的状态：g 是当前小游戏，r 是救援模式
const get = (js) => page.evaluate(`(() => { const r = window.__t.rescue, g = r.game, T = window.__t.THREE; return (${js}); })()`);
const at = (js) => get(`(() => { const v = (${js}).clone().project(r.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; })()`);
const phase = () => get('r.phase');
const step = () => get('g && g.step');
const isStep = (...s) => async () => s.includes(await step());
const drag = async (a, b, n = 16) => { await page.mouse.move(...a); await page.mouse.down(); for (let i = 1; i <= n; i++) { await page.mouse.move(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n); await wait(25); } await page.mouse.up(); };
const holdBtn = async (done) => { const b = await page.locator('.rHold').boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); const v = await done(); await page.mouse.up(); return v; };

async function boot(data) {
  await page.goto('file://' + path.join(root, 'index.html') + '#test');
  await page.evaluate((d) => { localStorage.clear(); localStorage.setItem('qiaqia_adventure_v1', JSON.stringify(d)); }, data);
  await page.reload();
  await wait(1200);
  await page.click('#start');
  await wait(300);
  // 第一次进小镇会先取名字（主页改成小镇后的流程），测试里直接填一个名字
  if (await page.locator('#nameBox').isVisible()) {
    await page.fill('#nameInput', '测试');
    await page.click('#nameBox button[type=submit]');
    await wait(300);
  }
}
const launch = (o = {}) => page.evaluate((opt) => { window.__exits = 0; return window.__t.openRescue({ ...opt, onExit: () => { window.__exits++; } }); }, o);
// 接电话、听完、选对车
async function pickRight(tag, { wrong = 0, shots = false } = {}) {
  await wait(500);
  if (shots) await shot(`${tag}-1-ring`);
  await page.click('.rPhone', { force: true });
  await until(async () => page.locator('.rCall').isVisible());
  await wait(500);
  if (shots) await shot(`${tag}-2-call`);
  ok(`${tag} 三辆车可选`, await until(async () => (await phase()) === 'pick') && (await page.locator('.rPick button').count()) === 3);
  await wait(300);
  if (shots) await shot(`${tag}-3-pick`);
  const car = await get('r.call.car');
  for (let i = 0; i < wrong; i++) {
    const before = (await save()).totalStars;
    await page.locator(`.rPick button:not([data-id="${car}"]):not([disabled])`).first().click();
    await wait(300);
    ok(`${tag} 选错第 ${i + 1} 次不扣星`, (await save()).totalStars === before && (await phase()) === 'pick');
    ok(`${tag} 选错 ${i + 1} 次后高亮=${i === 1}`, (await page.locator('.rPick .glow').count()) === (i === 1 ? 1 : 0));
  }
  if (wrong) await shot(`${tag}-3-wrong`);
  await page.click(`.rPick [data-id="${car}"]`, { force: true });
  await until(async () => (await phase()) === 'play');
}

const play = {
  async fire(tag) {
    await until(() => get('g.car.x > -9.3 && g.car.q > 0.3'));
    const n = await get('g.fires.length');
    ok(`${tag} 3 到 4 个火苗`, n === 3 || n === 4, n);
    for (let i = 0; i < n; i++) {
      const p = await at(`g.fires[${i}].m.position.clone().add(new T.Vector3(0,0.7,0))`);
      await page.mouse.move(...p); await page.mouse.down(); await wait(800);
      if (i === 1) {
        await shot(`${tag}-5-water`);
        const d = await get('(() => { const m = new T.Matrix4(); const a = g.nozzle(); let best = 99; for (let i = 0; i < 64; i++) { g.drops.getMatrixAt(i, m); best = Math.min(best, new T.Vector3().setFromMatrixPosition(m).distanceTo(a)); } return best; })()');
        ok(`${tag} 水从车上的喷头出来`, d < 0.8, d.toFixed(2));
        await page.mouse.up(); await wait(300);
        const hp = await get(`g.fires[${i}].hp`); await wait(300);
        ok(`${tag} 松手就停，火苗不会变回去`, hp > 0 && hp < 1 && hp === await get(`g.fires[${i}].hp`), hp.toFixed(2));
        await page.mouse.down();
      }
      ok(`${tag} 第 ${i + 1} 个火苗灭了`, await until(() => get(`g.fires[${i}].hp === 0`), 6000));
      if (i === 1) await shot(`${tag}-6-steam`);
      await page.mouse.up();
    }
  },
  async ambulance(tag) {
    await until(isStep('door')); await wait(500); await shot(`${tag}-5-door`);
    await page.mouse.click(...await at('g.back()'));
    await until(isStep('band')); await wait(300); await shot(`${tag}-6-band`);
    await drag(await at('g.roll.position.clone().add(new T.Vector3(0,0.6,0))'), await at('g.pet.position.clone().add(new T.Vector3(0,0.5,0))'));
    ok(`${tag} 绷带包好`, await get('g.wrap.visible'));
    await until(isStep('bed')); await wait(300); await shot(`${tag}-7-bed`);
    await drag(await at('g.bed.position.clone().add(new T.Vector3(0,1.2,0))'), await at('g.back()'));
    ok(`${tag} 上车`, await until(isStep('load', 'shut', 'drive'), 3000)); await wait(500); await shot(`${tag}-7-load`);
    for (let i = 0; i < 3; i++) {
      ok(`${tag} 岔路 ${i + 1} 停下来等孩子选`, await until(isStep('fork'), 20000)); await wait(1200); await shot(`${tag}-8-fork${i}`);
      if (i === 0) {
        await page.mouse.click(...await at('g.forks[0].other.position.clone().add(new T.Vector3(0,4.6,0))')); await wait(500);
        ok(`${tag} 走错方向不会开过去`, (await step()) === 'fork');
      }
      await page.mouse.click(...await at(`g.forks[${i}].sign.position.clone().add(new T.Vector3(0,4.6,0))`));
      ok(`${tag} 选对就出发`, await until(isStep('drive'), 1500));
      await wait(1500); if (i === 0) await shot(`${tag}-9-drive`);
    }
    ok(`${tag} 到医院`, await until(isStep('out'), 25000)); await wait(500); await shot(`${tag}-10-hospital`);
    await page.mouse.click(...await at('g.back()'));
    await wait(2600); await shot(`${tag}-11-deliver`);
  },
  async 'police-traffic'(tag) {
    // 每一帧检查：小动物在马路上时，附近不能有开着的车
    await page.evaluate(() => { window.__near = 99; const tick = () => { const g = window.__t.rescue?.game; if (g?.groups) for (const p of g.groups.flat()) if (p.go && !p.done && Math.abs(p.m.position.z) < 4) for (const c of g.cars) if (Math.abs(c.l.z - p.m.position.z) < 2) window.__near = Math.min(window.__near, Math.abs(c.x - p.m.position.x) - 2.5); if (g) requestAnimationFrame(tick); }; tick(); });
    for (let k = 0; k < 2; k++) {
      await until(isStep('stop')); await wait(700); if (!k) await shot(`${tag}-5-cars`);
      if (!k) { await page.mouse.click(...await at('g.group[0].m.position.clone().setY(1.1)')); await wait(200); ok(`${tag} 车没停，小动物不走`, !(await get('g.group[0].go'))); }
      await page.click('.rStop', { force: true });
      ok(`${tag} 车都停下来`, await until(isStep('walk'), 12000)); await wait(300); await shot(`${tag}-6-stopped${k}`);
      for (let i = 0; i < 3; i++) {
        await page.mouse.click(...await at(`g.group[${i}].m.position.clone().setY(1.1)`)); await wait(500);
        if (i === 1) { await page.click('.rGo', { force: true }); await wait(200); ok(`${tag} 还在过马路时不放车`, await get('g.stop')); await shot(`${tag}-7-walk${k}`); }
      }
      ok(`${tag} 第 ${k + 1} 拨都过去了`, await until(isStep('go'), 9000)); await wait(300); if (!k) await shot(`${tag}-8-go`);
      await page.click('.rGo', { force: true }); await wait(1300); if (!k) await shot(`${tag}-9-flow`);
    }
    const near = await page.evaluate(() => window.__near);
    ok(`${tag} 过马路时车离得远`, near > 0.8, near.toFixed(2));
  },
  async 'police-chase'(tag) {
    await page.evaluate(() => { window.__hit = 99; const tick = () => { const r = window.__t.rescue; const g = r?.game; if (g?.slow && g.car) { for (const s of [...g.slow.filter((q) => q.on), { x: g.x + g.gap, z: g.fz }]) if (Math.abs(s.z - g.car.z) < 2) window.__hit = Math.min(window.__hit, Math.abs(s.x - g.x) - 5); } if (g) requestAnimationFrame(tick); }; tick(); });
    await wait(900); await shot(`${tag}-5-start`);
    let turns = 0;
    const t0 = Date.now();
    while (Date.now() - t0 < 70000 && (await step()) === 'chase') {
      const l = await get('g.block && g.want === g.lane ? g.free() : -1');
      if (l >= 0) { await page.mouse.click(...await at(`new T.Vector3(g.x + 11, 0, ${(l - 1) * 4.6})`)); turns++; await wait(350); if (turns === 2) await shot(`${tag}-6-steer`); }
      await wait(80);
    }
    ok(`${tag} 换道追上了`, (await step()) === 'near' && turns > 0, `${turns} 次换道 ${Math.round((Date.now() - t0) / 1000)} 秒`);
    await wait(500); await shot(`${tag}-7-near`);
    await holdBtn(() => until(isStep('pull'), 5000)); await wait(1200); await shot(`${tag}-8-pull`);
    ok(`${tag} 快车靠边停好`, await until(isStep('over'), 12000)); await wait(1500); await shot(`${tag}-9-sorry`);
    const hit = await page.evaluate(() => window.__hit);
    ok(`${tag} 全程没有碰到别的车`, hit > 0, hit.toFixed(2));
  },
  async tow(tag) {
    await until(isStep('back')); await wait(600); await shot(`${tag}-5-back`);
    for (let i = 0; i < 6 && (await step()) === 'back'; i++) { await drag(await at('new T.Vector3(g.car.x,1,g.car.z)'), await at('new T.Vector3(g.dock-1,1,0)'), 24); await wait(1300); if (!i) await shot(`${tag}-6-backing`); }
    ok(`${tag} 倒车对正`, await until(isStep('arm'), 6000)); await wait(300);
    await holdBtn(() => until(isStep('hook'), 5000)); await wait(400); await shot(`${tag}-7-hook`);
    await page.mouse.click(...await at('g.hook()'));
    ok(`${tag} 挂上钩子`, await until(isStep('go'), 5000)); await wait(300); await shot(`${tag}-8-lifted`);
    ok(`${tag} 拖到修车店`, await holdBtn(async () => { await wait(2500); await shot(`${tag}-9-tow`); return until(isStep('drop', 'fix'), 25000); }));
    await until(isStep('fix')); await wait(500); await shot(`${tag}-10-fix`);
    for (let i = 0; i < 3; i++) { await page.mouse.click(...await at('g.at.clone().setY(1.2)')); await wait(500); }
    ok(`${tag} 修好开走`, await until(isStep('bye'), 4000)); await wait(2200); await shot(`${tag}-11-bye`);
  },
};

async function job(tag, kind, { house, extra = 0, wrong = 0, shots = true } = {}) {
  const before = (await save()).totalStars;
  const t0 = Date.now();
  await launch({ mission: kind, house });
  await pickRight(tag, { wrong, shots });
  ok(`${tag} 选对车 +1`, (await save()).totalStars === before + 1);
  await wait(500);
  if (shots) await shot(`${tag}-4-arrive`);
  await play[kind](tag);
  ok(`${tag} 完成`, await until(async () => ['cheer', 'done'].includes(await phase()), 12000));
  ok(`${tag} 结束面板`, await until(async () => (await phase()) === 'done', 12000));
  await wait(400);
  if (shots) await shot(`${tag}-12-done`);
  await wait(1200);
  ok(`${tag} 一共 +${5 + extra} 星`, (await save()).totalStars === before + 5 + extra, (await save()).totalStars - before);
  console.log(`${tag} 用时`, Math.round((Date.now() - t0) / 1000), '秒');
  await page.click('.rBack', { force: true });
  await wait(300);
  ok(`${tag} 只回去一次，车都还了`, await page.evaluate(() => window.__exits === 1 && !window.__t.rescue.active && window.__t.rescue.cars.length === 0 && window.__t.rescue.timers.length === 0 && !document.body.classList.contains('rescuing') && document.querySelector('#rescueUI').hidden));
}

const poor = { driverName: '恰恰', totalStars: 20, badges: ['typhoon'], unlockedCars: [] };
await boot(poor);
ok('导航还是 8 个按钮', (await page.locator('.tools button').count()) === 8);
for (const kind of KINDS) if (!only || only === kind) await job(kind, kind, { wrong: kind === 'fire' ? 2 : 0, house: kind === 'fire' ? { t: 'castle', c: 'yellow', p: 0 } : undefined });
if (!only || only !== 'rules') ok('借车不解锁', !['police', 'ambulance', 'tow'].some((c) => (poor.unlockedCars).includes(c)) && (await save()).unlockedCars.every((c) => !['police', 'ambulance', 'tow'].includes(c)));

if (!only || only === 'rules') {
  // 自己的车多 1 颗；试车模式不算自己的车；消防车一直是 5 颗（上面已经测过）
  await boot({ ...poor, unlockedCars: ['tow'] });
  await job('own-tow', 'tow', { extra: 1, shots: false });
  await boot(poor);
  await page.evaluate(() => localStorage.setItem('qiaqia_test_all_cars', '1'));
  await page.reload(); await wait(1200); await page.click('#start');
  await job('trial-tow', 'tow', { shots: false });
  await page.evaluate(() => localStorage.removeItem('qiaqia_test_all_cars'));

  // 火警发生在自己的房子上；坏数据用默认房子
  for (const [house, want] of [[{ t: 'tower', c: 'yellow', p: 3 }, 'tower yellow'], [{ t: 'school', c: 'blue', p: 1 }, 'school blue']]) {
    await launch({ mission: 'fire', house });
    ok(`自己的房子 ${want}`, (await get('r.call.house + " " + r.call.roof')) === want);
    await page.evaluate(() => window.__t.rescue.close());
  }
  await launch({ mission: 'fire', house: { t: '__proto__', c: 'x' } });
  ok('坏的房子数据用默认房子', await get('["cabin","bakery","school","tower","castle"].includes(r.call.house)'));
  await page.evaluate(() => window.__t.rescue.close());

  // 中途退出：每个阶段都试一次，星星不多发、定时器和监听都清掉，再次进入正常
  const listeners = () => page.evaluate(() => window.__live);
  await page.evaluate(() => { window.__live = 0; const a = window.addEventListener; const d = window.removeEventListener; window.addEventListener = function (...x) { window.__live++; return a.apply(this, x); }; window.removeEventListener = function (...x) { window.__live--; return d.apply(this, x); }; });
  for (const kind of KINDS) {
    for (const stage of ['ring', 'call', 'pick', 'play']) {
      const before = (await save()).totalStars;
      // 小镇首页里车不一定在场景里，所以拿进入前的状态来比
      const wasIn = await page.evaluate(() => !!window.__t.cur.root.parent);
      await launch({ mission: kind });
      if (stage === 'play') { await pickRight(`退出-${kind}`); await wait(900); await page.mouse.move(W / 2, H / 2); await page.mouse.down(); await wait(200); } else if (stage !== 'ring') { await page.click('.rPhone', { force: true }); await until(async () => (await phase()) === stage); }
      await page.evaluate(() => document.querySelector('.rExit').click());
      if (stage === 'play') await page.mouse.up();
      await wait(500);
      const parts = await page.evaluate((was) => { const r = window.__t.rescue; const c = window.__t.cur.root; return { exits: window.__exits === 1, off: !r.active, cars: !r.cars.length, timers: !r.timers.length, bits: !r.bits.length, scene: !r.scene, back: !!c.parent === was, scale: c.scale.x === 1, y: c.position.y >= 0 }; }, wasIn);
      const clean = Object.values(parts).every(Boolean);
      const got = (await save()).totalStars - before;
      ok(`${kind} 在 ${stage} 退出`, clean && got === (stage === 'play' ? 1 : 0) && (await listeners()) === 0, `星 ${got} 监听 ${await listeners()} ${clean ? '' : JSON.stringify(parts)}`);
    }
  }
  await wait(4000);
  ok('退出后不再偷偷发星', (await save()).totalStars === 20 + 5 + KINDS.length, (await save()).totalStars);
  // 随机来电：不连着重复，五种都会来
  const seen = [];
  for (let i = 0; i < 40; i++) { await launch(); seen.push(await get('r.call.id')); await page.evaluate(() => window.__t.rescue.close()); }
  ok('来电不连着重复', seen.every((s, i) => s !== seen[i - 1]));
  ok('随机来电样子多', new Set(seen).size >= 9, new Set(seen).size);
  // 首页的车还原好了，按钮都能用
  await page.evaluate(() => window.__t.goFactory()); await wait(500);
  ok('回工厂后正常', await page.evaluate(() => window.__t.controls.enabled));
  // 没有声音也能走完：语音文件全部加载失败
  await page.route('**/audio/*.mp3', (r) => r.abort());
  const old = errors.length;
  await job('no-audio', 'fire', { shots: false });
  errors.length = old;
}
ok('没有报错', !errors.length, [...new Set(errors)].join('\n'));
await browser.close();
