import './compat.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { PARTS, INTRO } from './data.js';
import { VEHICLES } from './vehicles.js';
import { account, persistAccount, isCarUnlocked, carPrice, unlockCar, onAccountChange, exportBackupCode, importBackupCode, isTestAll, setTestAll, addStars, spendStars, addLot, addRoad, flattenLot, addHouse, paintHouse, moveHouse, recordWord, recordMath, setMathStartLevel, buyShopDecor, checkBadges, townRoadPrice, NEW_LOT_STARS, HOUSE_BUILD_STARS, PAINT_STARS, DECOR_STARS, ROAD_COST, CAR_PRICES, SHOP_DECOR } from './account.js';
import { brokenParts, canDrive, dropMissing, recordTrip, fixPart, fixPrice, SMALL_FIX_PRICE, CORE_FIX_PRICE } from './fleet.js';
import { Repair } from './repair.js';
import { Builder, PAL, cyl } from './kit.js';
import { say, hush, talk, sfx, pauseSound, resumeSound } from './audio.js';
import { bindMute, applyMute } from './mute.js';
import { BuildGame } from './games.js';
import { Race } from './race.js';
import { Adventure } from './adventure.js';
import { LEVELS } from './levels.js';
import { FruitRush, askTask } from './fruit.js';
import { Make10 } from './make10.js';
import * as Orders from './orders.js';
const { openSheet: openOrders, active: activeOrder } = Orders;
import { Site } from './site.js';
import { Rescue } from './rescue.js';
import { Delivery } from './delivery.js';
import { buildHomeStage } from './homeStage.js';
import { renderGearIcons } from './levels.js';
import { snapshot } from './snap.js';
import { farmToolPhotos } from './farmTools.js';
import { KnowledgeShop, parentWeekLines } from './knowledgeShop.js';
import { farmReady, farmSave, farmTodaySync, townWeather, setTownWeather } from './farmData.js';

const $ = (s) => document.querySelector(s);
const now = () => performance.now() / 1000;
const ease = (x) => 1 - (1 - x) ** 3;

/* ---------------- 场景 ---------------- */
const canvas = $('#scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 200);
const controls = new OrbitControls(camera, canvas);
Object.assign(controls, { enableDamping: true, enablePan: false, maxPolarAngle: 1.5, autoRotateSpeed: 2.4 });

scene.add(new THREE.HemisphereLight(0xffffff, 0xdfe6ff, 1.7));
const sun = new THREE.DirectionalLight(0xfff4e0, 2.3);
sun.position.set(5, 22, 9);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024); // 柔影场景 1024 足够清晰，低端安卓平板省 4 倍阴影填充
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 60 });
scene.add(sun);

// 工厂布景：室内修车工坊（转盘、工具墙、拱窗、零件箱、吊灯），都在 homeStage.js
const stage = new THREE.Group();
scene.add(stage);
scene.fog = new THREE.Fog(0xdcf1f8, 65, 160);
const home = buildHomeStage(scene, stage);
const shade = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ color: 0x141a28, opacity: 0.36, depthWrite: false }));
shade.rotation.x = -Math.PI / 2;
shade.position.y = 0;
shade.renderOrder = 1;
shade.receiveShadow = true;
stage.add(shade);

/* ---------------- 状态 ---------------- */
const cache = new Map();
const state = { i: 0, ev: false, open: false, act: false, game: null, card: null, mode: null };
let cur = null;
let buildGame = null;
let race = null;
let adventure = null;
let seaActive = false;
let farmActive = false;
let fruit = null;
let make10 = null;
let site = null;
let repair = null;
let rescue = null;
let delivery = null;
let shop = null;
const photos = [];
let gearIcons = {};
let hl = null;
let actK = 0;
let actAt = 0;
let entry = null;
let camTween = null;
let assembleRun = 0;
let mood = { name: 'cool', until: 0 };

const key = () => (state.ev && VEHICLES[state.i].ev ? 'ev' : VEHICLES[state.i].id);
function rigOf(i, ev) {
  const v = VEHICLES[i];
  const k = ev && v.ev ? 'ev' : v.id;
  if (!cache.has(k)) {
    const rig = (ev && v.ev ? v.ev : v.build)();
    rig.act.fn(0, 0, 0);
    rig.root.updateMatrixWorld(true);
    rig.boxClosed = new THREE.Box3().setFromObject(rig.root);
    rig.act.fn(1, 0, 0);
    rig.root.updateMatrixWorld(true);
    rig.boxAct = new THREE.Box3().setFromObject(rig.root).union(rig.boxClosed);
    rig.act.fn(0, 0, 0);
    rig.nodes.forEach((n) => n.position.copy(n.userData.home).add(n.userData.dir));
    rig.root.updateMatrixWorld(true);
    rig.boxOpen = new THREE.Box3().setFromObject(rig.root);
    rig.nodes.forEach((n) => n.position.copy(n.userData.home));
    rig.ground();
    rig.updateGround(0);
    cache.set(k, rig);
  }
  return cache.get(k);
}

/* ---------------- 镜头：自动退到刚好装下整辆车 ---------------- */
function fit(box, dir) {
  const target = box.getCenter(new THREE.Vector3());
  const d = new THREE.Vector3(...dir).normalize();
  const probe = camera.clone();
  const w = window.innerWidth;
  const h = window.innerHeight;
  const narrow = w < 820;
  // 留出按钮和车库栏的位置
  const mx = narrow ? 0.94 : 1 - 270 / w;
  const top = 1 - (2 * (narrow ? 150 : 118)) / h;
  const bottom = 1 - (2 * (narrow ? 215 : 158)) / h;
  const v = new THREE.Vector3();
  let dist = 6;
  for (let i = 0; i < 90; i++, dist *= 1.035) {
    probe.position.copy(target).addScaledVector(d, dist);
    probe.lookAt(target);
    probe.updateMatrixWorld(true);
    let ok = true;
    for (let c = 0; c < 8 && ok; c++) {
      v.set(c & 1 ? box.max.x : box.min.x, c & 2 ? box.max.y : box.min.y, c & 4 ? box.max.z : box.min.z).project(probe);
      ok = Math.abs(v.x) < mx && v.y < Math.max(0.3, top) && v.y > -Math.max(0.3, bottom);
    }
    if (ok) break;
  }
  dist *= 0.84; // 包围盒的八个角通常是空的，可以再凑近一点
  return { target, pos: target.clone().addScaledVector(d, dist) };
}

function moveCamera(open, instant = false, keepAngle = false) {
  const dir = keepAngle ? camera.position.clone().sub(controls.target).toArray() : cur.view;
  const to = fit(open ? cur.boxOpen : state.act ? cur.boxAct : cur.boxClosed, dir);
  if (instant) {
    camera.position.copy(to.pos);
    controls.target.copy(to.target);
    camTween = null;
  } else {
    camTween = { from: { pos: camera.position.clone(), target: controls.target.clone() }, to, t0: now() };
  }
}

function fitStage() { home.fit(cur.boxClosed, cur.boxOpen); }

/* ---------------- 切换车辆 ---------------- */
function stopModes() {
  if (buildGame) { buildGame.stop(); buildGame = null; }
  if (repair) { repair.stop(); repair = null; document.body.classList.remove('fixing'); }
  state.mode = null;
  controls.enabled = true;
  $('#buildUI').hidden = true;
}

function show(i, ev = false, speak = true) {
  stopModes();
  if (cur) { settle(cur); scene.remove(cur.root); }
  assembleRun++;
  Object.assign(state, { i, ev, open: false, act: false, game: null, card: null });
  setLight(null);
  actK = 0;
  actAt = 0;
  cur = rigOf(i, ev);
  scene.add(cur.root);
  fitStage();
  moveCamera(false, true);
  const { id } = VEHICLES[i];
  const runs = canDrive(id);
  entry = runs ? { t0: now(), from: -(cur.boxClosed.max.x - cur.boxClosed.min.x) - 9 } : null; // 趴窝的车开不进来，停在原地
  sfxSafe('honk', speak && runs);
  if (speak && brokenParts(id).length) say(runs ? 'fix_small' : 'fix_big');
  else if (speak) say(`intro_${key()}`, { who: 'car' });
  setMood(runs ? 'happy' : 'wow', runs ? 4 : 1e9);
  $('#card').hidden = true;
  renderChips();
  refresh();
}
const sfxSafe = (n, on = true) => { if (on) sfx[n](); };

function settle(rig) {
  rig.nodes.forEach((n) => { Object.assign(n.userData, { k: 0, target: 0 }); n.position.copy(n.userData.home); });
  rig.act.fn(0, 0, 0);
  rig.wheels.forEach((w) => { w.steer.rotation.y = 0; });
  rig.root.position.set(0, 0, 0);
  rig.root.rotation.set(0, 0, 0);
  rig.root.scale.setScalar(1);
  rig.updateGround(0);
}

function setMood(name, secs) { mood = { name, until: now() + secs }; }

/* ---------------- 拆开 / 组装 ---------------- */
function setOpen(open, { speak = true } = {}) {
  assembleRun++;
  state.open = open;
  state.act = false;
  const t = now();
  cur.nodes.forEach((n, i) => { n.userData.target = open ? 1 : 0; n.userData.startAt = t + (i % 9) * 0.03; });
  moveCamera(open, false, true);
  sfx.whoosh();
  if (speak) say(open ? 'explode' : 'together');
  setMood(open ? 'wow' : 'happy', open ? 1e9 : 2.5);
  refresh();
}

function assemble() {
  closeCard();
  const run = ++assembleRun;
  state.open = false;
  state.act = false;
  const t = now();
  // 同名零件一组，从下往上装
  const groups = [...new Set(cur.nodes.filter((n) => n.userData.dir.lengthSq() > 0).map((n) => n.userData.id))]
    .map((id) => cur.nodes.filter((n) => n.userData.id === id))
    .sort((a, b) => Math.min(...a.map((n) => n.userData.dir.y)) - Math.min(...b.map((n) => n.userData.dir.y)));
  cur.nodes.forEach((n) => { n.userData.target = 1; n.userData.startAt = t; });
  moveCamera(true, false, true);
  sfx.whoosh();
  say('assemble');
  setMood('wow', 1e9);
  groups.forEach((g, i) => {
    setTimeout(() => {
      if (run !== assembleRun) return;
      sfx.click();
      g.forEach((n) => { n.userData.target = 0; n.userData.startAt = now(); });
    }, 2300 + i * 480);
  });
  setTimeout(() => {
    if (run !== assembleRun) return;
    sfx.ding();
    say('done');
    setMood('happy', 4);
    moveCamera(false, false, true);
    confetti(cur.boxClosed.getCenter(new THREE.Vector3()), 50);
  }, 2300 + groups.length * 480 + 500);
  refresh();
}

/* ---------------- 高亮 / 彩纸 ---------------- */
function setLight(id, color = 0xffc83d) {
  if (hl && cur) cur.builders.forEach((b) => b.id === hl.id && b.meshes.forEach((m) => { m.material.emissive.setHex(0); m.material.emissiveIntensity = 1; }));
  hl = id ? { id, color } : null;
}

const bits = [];
const bitGeo = new THREE.PlaneGeometry(0.24, 0.16);
function confetti(at, n = 30) {
  const colors = [PAL.red, PAL.yellow, PAL.teal, PAL.purple, PAL.orange, PAL.blue];
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(bitGeo, new THREE.MeshBasicMaterial({ color: colors[i % 6], side: THREE.DoubleSide }));
    m.position.copy(at);
    scene.add(m);
    bits.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 9, 4 + Math.random() * 6, (Math.random() - 0.5) * 9), life: 1.8 });
  }
}

/* ---------------- 点零件 ---------------- */
function pick(id) {
  if (state.game) return guess(id);
  const p = PARTS[id];
  state.card = id;
  $('#pname').textContent = p.name;
  $('#pdesc').textContent = p.desc;
  $('#pfact').textContent = p.fact;
  $('#card').hidden = false;
  setLight(id);
  sfx.pop();
  say(`part_${id}`);
  refresh();
}
function closeCard() {
  state.card = null;
  $('#card').hidden = true;
  setLight(null);
  refresh();
}

/* ---------------- 找一找 ---------------- */
function startGame() {
  closeCard();
  setOpen(true, { speak: false });
  const ids = cur.partIds.filter((id) => !['frame', 'platform', 'drumbase'].includes(id)).sort(() => Math.random() - 0.5).slice(0, 5);
  state.game = { list: ids, at: 0, miss: 0, busy: false };
  ask();
}
function ask() {
  const g = state.game;
  g.miss = 0;
  setLight(null);
  say(`find_${g.list[g.at]}`);
  refresh();
}
function guess(id) {
  const g = state.game;
  if (g.busy) return;
  const want = g.list[g.at];
  if (id !== want) {
    g.miss++;
    sfx.nope();
    say(g.miss > 1 ? 'wrong2' : 'wrong1');
    if (g.miss > 1) setLight(want); // 错两次才给提示
    return;
  }
  g.busy = true;
  setLight(id, 0x3ddc84);
  sfx.ding();
  const b = cur.builders.find((x) => x.id === id && x.meshes.length);
  confetti(new THREE.Box3().setFromObject(b.group).getCenter(new THREE.Vector3()));
  setMood('happy', 2.5);
  g.at++;
  refresh();
  say(`right_${id}`);
  setTimeout(() => {
    if (state.game !== g) return;
    g.busy = false;
    if (g.at < g.list.length) return ask();
    endGame();
    say('win');
    setMood('happy', 5);
    confetti(cur.boxClosed.getCenter(new THREE.Vector3()), 90);
  }, 2600);
}
function endGame() {
  state.game = null;
  setLight(null);
  setOpen(false, { speak: false });
}

/* ---------------- 界面 ---------------- */
function renderChips() {
  $('#chips').replaceChildren(...cur.partIds.map((id) => {
    const b = document.createElement('button');
    b.className = 'chip';
    b.dataset.id = id;
    b.textContent = PARTS[id].name;
    b.onclick = () => pick(id);
    return b;
  }));
}

function refresh() {
  const g = state.game;
  document.querySelectorAll('.garage button').forEach((b, i) => b.classList.toggle('on', i === state.i));
  $('[data-act=open]').classList.toggle('on', state.open);
  $('[data-act=open] span').textContent = state.open ? '合起来' : '拆开';
  $('[data-act=play] span').textContent = cur.act.label;
  $('[data-act=play]').classList.toggle('on', state.act);
  $('[data-act=build]').classList.toggle('on', state.mode === 'build');
  $('[data-act=spin]').classList.toggle('on', controls.autoRotate);
  $('[data-act=game]').classList.toggle('on', !!g);
  document.body.classList.toggle('gaming', state.mode === 'build');
  $('#power').hidden = !VEHICLES[state.i].ev || !!state.mode;
  document.querySelectorAll('#power button').forEach((b) => b.classList.toggle('on', (b.dataset.ev === '1') === state.ev));
  const bad = brokenParts(VEHICLES[state.i].id);
  $('#fixBtn').hidden = !bad.length || !!state.mode || !!g;
  $('#fixBtn span').textContent = `修车：${bad.map((p) => PARTS[p].name).join('、')}`;
  $('#name').textContent = VEHICLES[state.i].ev ? (state.ev ? '电动小轿车' : '燃油小轿车') : VEHICLES[state.i].name;
  $('#intro').textContent = INTRO[key()];
  $('#head').hidden = !!g;
  $('#chips').hidden = !!g || !!state.mode;
  $('#game').hidden = !g;
  if (g) {
    $('#ask').textContent = g.at < g.list.length ? `${PARTS[g.list[g.at]].name}在哪里？` : '全都找到啦！';
    $('#stars').replaceChildren(...g.list.map((_, i) => {
      const s = document.createElement('i');
      s.className = i < g.at ? 'star on' : 'star';
      return s;
    }));
  }
  document.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c.dataset.id === state.card));
}

function gameEnv() {
  return {
    scene, camera, cur, confetti, setMood,
    triggerAction: () => {
      if (cur.act.honk) { sfx.honk(); hop = now(); }
      else { state.act = true; moveCamera(false, false, true); }
      refresh();
    },
  };
}

/* ---------------- 去哪儿：小镇是家，工厂在停车楼里，大冒险和赛跑从哪来回哪去 ---------------- */
function leaveFactory() {
  stopModes();
  state.game = null;
  closeCard();
  assembleRun++; // 组装动画还在排队的话，不要再响
  settle(cur);
  scene.remove(cur.root);
  controls.enabled = false;
}
const place = (cls) => {
  ['factorying', 'building', 'racing', 'adventuring', 'fruiting', 'make10ing', 'searing', 'farming'].forEach((c) => document.body.classList.toggle(c, c === cls));
  $('#factoryUI').hidden = cls !== 'factorying'; // [hidden] 会盖掉样式，进工厂时要拿掉
  // 离开某个玩法时顺手收起它的整层界面，避免切场景时残留叠在小镇上
  [['#advUI', 'adventuring'], ['#fruitUI', 'fruiting'], ['#raceUI', 'racing'], ['#m10UI', 'make10ing'], ['#seaUI', 'searing'], ['#farmUI', 'farming']].forEach(([sel, mode]) => {
    const el = $(sel);
    if (el && cls !== mode) el.hidden = true;
  });
};

// 知识小铺：词卡架、徽章图鉴、星星布置与家长周报（小镇里的 3D 小铺或右上角 📚 都能打开）
function openShop(showTab = null) {
  shop ||= new KnowledgeShop({
    gearIcons,
    onFarmPick: (kind) => site?.beginFarmPick(kind),
    onFarmOpen: () => openFarm(),
  });
  if (showTab) shop.tab = showTab;
  shop.gearIcons = gearIcons;
  shop.shopModel = site?.shop || null;
  shop.show();
}

// 家长备份面板顶部的「本周学习」摘要
function renderParentWeek() {
  const box = $('#parentWeek');
  if (!box) return;
  box.replaceChildren();
  const title = document.createElement('b');
  title.textContent = '本周学习';
  box.append(title);
  parentWeekLines().forEach(([k, v]) => {
    const row = document.createElement('div');
    const key = document.createElement('b');
    key.textContent = `${k}：`;
    row.append(key, document.createTextNode(v));
    box.append(row);
  });
}

function goTown(quiet = false) {
  if (make10?.active) make10.close();
  leaveFactory();
  delivery ||= new Delivery({
    renderer, canvas,
    onTask: (act) => {
      site?.quietPhone(20);
      if (act === 'fruit') { site?.close(); openFruit(); }
      else if (act === 'adventure') { site?.close(); openAdventure(); }
    },
    onExit: () => site?.syncOrderShops?.(),
  });
  site ||= new Site({
    renderer, canvas, rigOf, photos,
    onFactory: () => { goFactory(); say('town_garage'); },
    onFarm: () => {
      if (!farmReady()) { openShop('badges'); return; }
      openFarm();
    },
    onTask: (act) => {
      site.quietPhone(20); // 正在选去哪儿，电话先别响
      if (act === 'fruit') { site.close(); openFruit(); return; }
      if (act === 'adventure') { site.close(); openAdventure(); return; }
      askTask({
        renderer, photos,
        onAdventure: () => { site.close(); openAdventure(); },
        onFruit: () => { site.close(); openFruit(); },
        onRace: () => { site.close(); openRace(); },
        onOrders: () => {
          const o = activeOrder();
          delivery.open({ shop: o?.shop || (Math.random() < 0.5 ? 'fruit' : 'bakery'), stage: o && Orders.progress().done ? 'load' : 'ask' });
        },
        onMake10: () => { site.close(); openMake10(); },
        onSea: () => { site.close(); openSea(); },
        onFarm: () => {
          if (!farmReady()) {
            goTown(); // 还没圈地，回到小镇打开知识小铺「徽章图鉴」申请
            openShop('badges');
            site?.say('site_farm_guide', '先去「知识小铺 → 徽章图鉴」激活畜牧站、申请农场用地吧！', null);
            return;
          }
          site.close();
          openFarm();
        },
      });
    },
    onRepair: (i, next) => goRepair(i, () => { goTown(true); site.wake(false); next(); }),
    openRescue,
    onDelivery: (opt) => delivery.open(opt),
    onShop: () => openShop(),
  });
  place('building');
  site.open(quiet);
  // 从抓水果 / 大冒险弄齐货回来，直接进 3D 搬箱上车，不再弹供货单
  const o = activeOrder();
  if (o && o.stage === 'gather' && Orders.progress().done) delivery.open({ stage: 'load' });
}
// 车车工厂：停车楼里的支线任务，右上角叉回小镇（风格和天气大冒险一致）
function goFactory(i = state.i, ev = state.ev, speak = false) {
  if (site?.active) site.close();
  place('factorying');
  show(i, ev, speak);
}
// 修好以后回到刚才的地方；半路不修了，就留在工厂
function goRepair(i, next, told = false) {
  goFactory(i, false);
  startRepair(next, told);
}

// 出任务：天气大冒险、水果大收集、车车大赛跑都从小镇出发，也都回小镇
function openRace() {
  ensurePhotos();
  leaveFactory();
  race ||= new Race({ renderer, rigOf, photos });
  race.onExit = () => goTown();
  race.onRepair = (i) => goRepair(i, () => openRace(), true);
  $('#raceQuit').textContent = '回小镇';
  place('racing');
  race.open();
}
function openAdventure(car = state.i) {
  ensurePhotos();
  leaveFactory();
  adventure ||= new Adventure({ renderer, rigOf, photos, gearIcons });
  adventure.onExit = (i) => { state.i = i; state.ev = false; goTown(); };
  adventure.onRepair = (i, next) => goRepair(i, () => { openAdventure(i); next(); }, true);
  $('#advQuit').textContent = '回小镇';
  place('adventuring');
  adventure.open(car);
}

// 赶海小推车：独立全屏玩法页，从「出任务」进入，退出回小镇
function openSea() {
  leaveFactory();
  place('searing');
  const el = document.getElementById('seaUI');
  const f = document.getElementById('seaFrame');
  if (!f) el.innerHTML = '<iframe id="seaFrame" src="sea/index.html" allow="autoplay"></iframe>';
  else f.src = 'sea/index.html?r=' + Date.now(); // 每次进入重新开局
  el.hidden = false;
  seaActive = true;
}
function closeSea() {
  if (!seaActive) return;
  seaActive = false;
  document.getElementById('seaUI').hidden = true;
  goTown();
}
// 农场派车卡片里直接使用小镇真实车辆照片，强化「小镇车车来帮忙」的联动感
// 农场派车直接用小镇同一套 3D 车车建模渲染的透明小图，按需即刻拍好，不等后台慢慢排队
function farmCarPhotos() {
  const out = {};
  for (const id of ['sprinkler', 'dump', 'garbage']) {
    const i = VEHICLES.findIndex((v) => v.id === id);
    if (i < 0) continue;
    try { out[id] = ensurePhoto(i) || ''; } catch { out[id] = ''; }
  }
  return out;
}
function farmToolPhotoPack() {
  try { return farmToolPhotos(renderer, photoScene); } catch { return {}; }
}
// 阳光农场：独立全屏玩法页，从知识小铺「徽章图鉴」或「出任务」进入，退出回小镇
function openFarm() {
  leaveFactory();
  place('farming');
  farmTodaySync();
  const el = document.getElementById('farmUI');
  const f = document.getElementById('farmFrame');
  if (!f) el.innerHTML = '<iframe id="farmFrame" src="farm/index.html" allow="autoplay"></iframe>';
  else f.src = 'farm/index.html?r=' + Date.now(); // 每次进入重新刷新农场状态
  el.hidden = false;
  farmActive = true;
}
function closeFarm(data) {
  if (!farmActive) return;
  farmActive = false;
  if (data) farmSave(data);
  document.getElementById('farmUI').hidden = true;
  goTown();
}
window.addEventListener('message', (e) => {
  if (!e.data || typeof e.data !== 'object') return;
  if (e.data.type === 'sea-exit') {
    const gain = Math.max(0, Math.min(30, Number(e.data.stars) || 0));
    if (gain > 0) { addStars(gain); persistAccount(); }
    closeSea();
  } else if (e.data.type === 'farm-hello') {
    farmTodaySync();
    e.source?.postMessage({ type: 'farm-sync', stars: account.totalStars, farm: account.farm, weather: townWeather(), carPhotos: farmCarPhotos(), toolPhotos: farmToolPhotoPack() }, '*');
  } else if (e.data.type === 'farm-delta') {
    const d = Math.trunc(Number(e.data.delta) || 0);
    let ok = true;
    if (d > 0) addStars(Math.min(9999, d));
    else if (d < 0) ok = spendStars(Math.min(9999, -d));
    e.source?.postMessage({ type: 'farm-sync', id: e.data.id, ok, stars: account.totalStars, weather: townWeather(), carPhotos: farmCarPhotos() }, '*');
  } else if (e.data.type === 'farm-dispatch') {
    const v = e.data.vehicle === 'garbage' ? 'garbage' : e.data.vehicle === 'dump' ? 'dump' : 'sprinkler';
    site?.farmDispatch?.(v);
    e.source?.postMessage({ type: 'farm-dispatch-ack', vehicle: v, count: Number(e.data.count) || 0 }, '*');
  } else if (e.data.type === 'farm-save') {
    farmSave(e.data.data);
    if (checkBadges()) say('farm_badge', '阳光农场的新徽章解锁啦，快去知识小铺「徽章图鉴」看看！', null);
  } else if (e.data.type === 'farm-weather-report') {
    const w = e.data.weather === 'rain' ? 'rain' : 'sunny';
    if (setTownWeather(w)) site?.applyWeather?.(w);
  } else if (e.data.type === 'farm-exit') {
    closeFarm(e.data.data);
  }
});

// 凑十乐：从小镇出发的拍牌小游戏，全屏 DOM 图层，回小镇时保存当前这盘
function openMake10() {
  leaveFactory();
  make10 ||= new Make10({ onExit: () => goTown() });
  place('make10ing');
  make10.open();
}

// 水果大收集：从小镇去，回小镇
function openFruit() {
  ensurePhotos();
  leaveFactory();
  fruit ||= new FruitRush({ renderer, canvas, rigOf, photos });
  fruit.onExit = (i) => { state.i = i; state.ev = false; goTown(); };
  fruit.onRepair = (i, next) => goRepair(i, () => { openFruit(); next(); }, true);
  place('fruiting');
  fruit.open();
}

/* ---------------- 修车 ---------------- */
function startRepair(next = null, told = false) {
  const { id } = VEHICLES[state.i];
  if (state.ev) show(state.i, false, false); // 车况记在油车上
  if (state.game) endGame();
  stopModes();
  closeCard();
  if (state.open) setOpen(false, { speak: false });
  dropMissing(id, cur.partIds);
  if (!brokenParts(id).length) { refresh(); next?.(); return; }
  assembleRun++;
  state.act = false;
  entry = null;
  cur.root.position.x = 0;
  state.mode = 'repair';
  controls.enabled = false; // 修车时镜头不动，手指只管干活
  moveCamera(false);
  repair = new Repair({
    scene, camera, cur, id, told, partIcon, confetti, setMood,
    onDone: () => { stopModes(); refresh(); next?.(); },
    onExit: () => { hush(); stopModes(); refresh(); },
  });
  document.body.classList.add('fixing');
  repair.start();
  refresh();
}
$('#fixBtn').onclick = () => { sfx.pop(); startRepair(); };

// 单个零件的小照片，不识字也能选
function partIcon(rig, id) {
  const sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight(0xffffff, 0xdfe6ff, 2.2), new THREE.DirectionalLight(0xfff4e0, 2));
  rig.nodes.filter((n) => n.userData.id === id).forEach((n) => {
    const c = n.clone(true);
    c.visible = true;
    c.position.copy(n.userData.home);
    sc.add(c);
  });
  const ball = new THREE.Box3().setFromObject(sc).getBoundingSphere(new THREE.Sphere());
  const cam = new THREE.PerspectiveCamera(30, 1.5, 0.05, 200);
  cam.position.copy(ball.center).addScaledVector(new THREE.Vector3(1, 0.5, 1).normalize(), ball.radius * 3.9);
  cam.lookAt(ball.center);
  return snapshot(renderer, sc, cam, 240, 160);
}

$('.tools').onclick = (e) => {
  const act = e.target.closest('button')?.dataset.act;
  if (!act) return;
  if (act === 'open') { stopModes(); if (state.game) state.game = null; closeCard(); setOpen(!state.open); }
  if (act === 'build') {
    const on = state.mode === 'build';
    stopModes();
    state.game = null;
    closeCard();
    if (!on) {
      if (state.open) setOpen(false, { speak: false });
      state.mode = 'build';
      $('#buildUI').hidden = false;
      buildGame = new BuildGame(gameEnv());
      buildGame.start();
    }
    refresh();
  }
  if (act === 'town') goTown();
  if (act === 'spin') { controls.autoRotate = !controls.autoRotate; sfx.pop(); refresh(); }
  if (act === 'game') { stopModes(); if (state.game) { hush(); endGame(); } else startGame(); }
  if (act === 'play') {
    stopModes();
    state.game = null;
    closeCard();
    if (state.open) setOpen(false, { speak: false });
    assembleRun++;
    cur.nodes.forEach((n) => { n.userData.target = 0; });
    const once = cur.act.honk;
    if (cur.act.autoReturn) { state.act = true; actAt = now(); }
    else state.act = once ? false : !state.act;
    if (cur.act.honk) { sfx.honk(); hop = now(); }
    moveCamera(false, false, true);
    if (state.act || once) { say(cur.act.line, { who: 'car' }); setMood('happy', 3); }
    refresh();
  }
};

// 救援任务：没有自己的按钮，由小镇地图上的电话打开。
// 只从小镇地图的电话打开，小镇停在后面；openRescue({ mission, house, streets, answered, onExit })，onExit 离开时只调用一次
function openRescue({ onExit, ...job } = {}) {
  if (rescue?.active) return false;
  rescue ||= new Rescue({ renderer, canvas, rigOf, photos });
  document.body.classList.add('rescuing');
  return rescue.open({ ...job, onExit: (result) => {
    document.body.classList.remove('rescuing');
    onExit?.(result);
  } });
}
$('#buildUI').onclick = (e) => {
  if (e.target.closest('[data-exit]')) { stopModes(); refresh(); }
};
$('#power').onclick = (e) => {
  const b = e.target.closest('button');
  if (b) show(state.i, b.dataset.ev === '1');
};
$('#factoryExit').onclick = () => { sfx.pop(); hush(); goTown(); };
// 顶栏喇叭：所有页面共用一份静音状态，点一下真的静音
['#bankMute', '#factoryMute', '#raceMute', '#siteMute'].forEach((s) => bindMute($(s)));
applyMute();
$('#again').onclick = () => state.card && say(`part_${state.card}`);
$('#more').onclick = () => state.card && say(`fact_${state.card}`);
$('#close').onclick = () => { hush(); closeCard(); };
$('#askAgain').onclick = () => { const g = state.game; if (g && !g.busy) say(`find_${g.list[g.at]}`); };
// 点开始：第一次先给镇长取名字，然后进小镇
const enterTown = () => { $('#cover').hidden = true; site.wake(); };
$('#start').onclick = () => {
  if (account.named) { enterTown(); return; }
  $('#start').hidden = true;
  $('#nameInput').value = account.driverName;
  $('#nameBox').hidden = false;
  say('town_name');
};
$('#nameBox').onsubmit = (e) => {
  e.preventDefault();
  account.driverName = $('#nameInput').value.trim().slice(0, 8) || '恰恰';
  account.named = true;
  persistAccount();
  $('#nameInput').blur();
  sfx.badge();
  enterTown();
};

/* ---------------- 点三维模型（和拖动区分开） ---------------- */
const ray = new THREE.Raycaster();
let down = null;
const mouse = { x: 0, y: 0 };
function hitAt(cx, cy) {
  ray.setFromCamera(new THREE.Vector2((cx / window.innerWidth) * 2 - 1, 1 - (cy / window.innerHeight) * 2), camera);
  return ray.intersectObject(cur.root, true)[0]?.object.userData.partId;
}
canvas.addEventListener('pointerdown', (e) => {
  if (site?.active || fruit?.active) { down = null; return; } // 小镇自己处理手势
  const game = race?.active ? race : adventure?.active ? adventure : null;
  if (game) { down = null; game.tap(e.clientX, e.clientY); return; }
  down = [e.clientX, e.clientY];
  camTween = null;
});
canvas.addEventListener('pointerup', (e) => {
  if (!down) return;
  const far = Math.hypot(e.clientX - down[0], e.clientY - down[1]);
  down = null;
  if (far > 12) return; // 小手会抖，放宽一点
  if (repair) { repair.onClick(e.clientX, e.clientY); return; }
  if (buildGame && buildGame.onClick(e.clientX, e.clientY)) return;
  const id = hitAt(e.clientX, e.clientY);
  if (id) pick(id);
});
window.addEventListener('pointermove', (e) => {
  mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
  mouse.y = (e.clientY / window.innerHeight) * 2 - 1;
  if (down && repair) repair.rub(e.clientX, e.clientY); // 按住擦一擦也能洗掉泥巴
});

/* ---------------- 循环 ---------------- */
let maxPixelRatio = 2; // 连续慢帧时自动降到 1，低端安卓平板也能顺滑跑
function resize() {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, maxPixelRatio));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  if (cur) moveCamera(state.open, true);
}
window.addEventListener('resize', resize);

let last = now();
let nextBlink = 2;
let hop = -9;
let slowFrames = 0;
function frame() {
  requestAnimationFrame(frame);
  if (seaActive) { last = now(); return; } // 赶海全屏玩法时暂停小镇 3D 循环
  const t = now();
  const rawDt = t - last;
  if (rawDt > 45 && rawDt < 1000 && maxPixelRatio > 1 && renderer.getPixelRatio() > 1) {
    if (++slowFrames >= 20) { maxPixelRatio = 1; slowFrames = 0; resize(); }
  } else slowFrames = 0;
  const dt = Math.min(rawDt, 0.05);
  last = t;
  if (rescue?.active) { rescue.frame(dt); return; } // 从小镇里打开时，小镇先停在后面
  if (delivery?.active) { delivery.frame(dt); return; }
  if (race?.active) { race.frame(dt); return; }
  if (adventure?.active) { adventure.frame(dt); return; }
  if (fruit?.active) { fruit.frame(dt); return; }
  if (site?.active) { site.frame(dt); return; }
  if (make10?.active) return; // 凑十乐是全屏 DOM 小游戏，小镇先停着省电

  for (const n of cur.nodes) {
    const u = n.userData;
    if (t >= u.startAt) u.k += (u.target - u.k) * (1 - Math.exp(-dt * 7));
    n.position.copy(u.home).addScaledVector(u.dir, u.k);
  }

  // 开进来：轮子真的跟着路程转
  let speed = 0;
  if (entry) {
    const k = Math.min(1, (t - entry.t0) / 1.7);
    const x = entry.from * (1 - ease(k));
    speed = (x - cur.root.position.x) / Math.max(dt, 0.001);
    cur.root.position.x = x;
    if (k >= 1) entry = null;
  }
  cur.roll(speed * dt);

  // 怠速时轻轻抖动，说话和按喇叭时蹦一蹦
  const calm = cur.nodes.every((n) => n.userData.k < 0.05);
  const h = Math.max(0, 1 - (t - hop) / 0.9);
  cur.root.position.y = calm ? Math.abs(Math.sin(t * 9)) * 0.35 * h + (talk.on && talk.who === 'car' ? Math.abs(Math.sin(t * 8)) * 0.05 : 0) : 0;
  cur.root.scale.y = calm ? 1 + Math.sin(t * 16) * 0.0035 : 1;

  if (state.act && cur.act.autoReturn && t - actAt > cur.act.autoReturn) {
    state.act = false;
    refresh();
  }
  actK += ((state.act ? 1 : 0) - actK) * (1 - Math.exp(-dt * (cur.act.autoReturn ? 5 : 3)));
  cur.act.fn(actK, t, dt);

  cur.updateGround(state.open || !calm ? Math.max(...cur.nodes.map((n) => n.userData.k)) : 0);

  // 表情
  if (cur.face) {
    if (t > nextBlink + 0.18) nextBlink = t + 2 + Math.random() * 3;
    const b = t > nextBlink ? Math.sin(((t - nextBlink) / 0.18) * Math.PI) : 0;
    const talking = talk.on && talk.who === 'car';
    cur.face.update({
      blink: Math.max(0, b),
      lx: THREE.MathUtils.clamp(mouse.x, -1, 1) * 0.8,
      ly: THREE.MathUtils.clamp(mouse.y, -1, 1) * 0.6,
      mood: t < mood.until ? mood.name : 'cool',
      open: talking ? 0.25 + 0.75 * Math.abs(Math.sin(t * 11) * Math.sin(t * 5.3)) : 0,
    });
  }

  if (hl) {
    const v = 0.3 + 0.25 * Math.sin(t * 7);
    cur.builders.forEach((b) => b.id === hl.id && b.meshes.forEach((m) => { m.material.emissive.setHex(hl.color); m.material.emissiveIntensity = v; }));
  }

  for (let i = bits.length - 1; i >= 0; i--) {
    const p = bits[i];
    p.life -= dt;
    p.v.y -= 11 * dt;
    p.m.position.addScaledVector(p.v, dt);
    p.m.rotation.x += dt * 9;
    p.m.rotation.y += dt * 6;
    if (p.life <= 0) { scene.remove(p.m); p.m.material.dispose(); bits.splice(i, 1); }
  }

  if (camTween) {
    const k = Math.min(1, (t - camTween.t0) / 0.9);
    camera.position.lerpVectors(camTween.from.pos, camTween.to.pos, ease(k));
    controls.target.lerpVectors(camTween.from.target, camTween.to.target, ease(k));
    if (k >= 1) camTween = null;
  }
  repair?.update(dt);
  controls.update();
  home.update(camera, controls.target, Math.min(1, Math.max(...cur.nodes.map((n) => n.userData.k))));
  renderer.render(scene, camera);
}

/* ---------------- 车库栏：给每辆车拍一张小照片，不识字也能选 ---------------- */
// 拍车库小照用单独的轻量场景，不碰主场景，也不用在首帧前一次拍完 20 张
const photoScene = new THREE.Scene();
photoScene.add(new THREE.HemisphereLight(0xffffff, 0xdfe6ff, 1.7));
const photoSun = new THREE.DirectionalLight(0xfff4e0, 2.3);
photoSun.position.set(5, 22, 9);
photoScene.add(photoSun);
function photo(i) {
  const rig = rigOf(i, false);
  // 这辆车可能正被小镇车流开着跑（或在大冒险里），拍小照前先摆正，拍完把位置/朝向/大小原样还回去
  const home = rig.root.position.clone(), quat = rig.root.quaternion.clone(), scale = rig.root.scale.clone();
  const parent = rig.root.parent, vis = rig.root.visible;
  rig.root.position.set(0, 0, 0);
  rig.root.quaternion.identity();
  rig.root.scale.setScalar(1);
  rig.root.visible = true;
  photoScene.add(rig.root);
  rig.face?.update({ mood: 'cool' });
  const c = rig.boxClosed.getCenter(new THREE.Vector3());
  const s = rig.boxClosed.getSize(new THREE.Vector3());
  const cam = new THREE.PerspectiveCamera(30, 1.5, 0.5, 200);
  cam.position.copy(c).addScaledVector(new THREE.Vector3(1, 0.3, 0.95).normalize(), Math.max(s.x * 1.5, s.y * 2.4) + 3);
  cam.lookAt(c);
  const url = snapshot(renderer, photoScene, cam, 300, 200);
  photoScene.remove(rig.root);
  if (parent) parent.add(rig.root);
  rig.root.position.copy(home);
  rig.root.quaternion.copy(quat);
  rig.root.scale.copy(scale);
  rig.root.visible = vis;
  return url;
}
function ensurePhoto(i) {
  if (photos[i]) return photos[i];
  const url = photo(i);
  photos[i] = url;
  const img = document.querySelector(`.garage button[data-car="${VEHICLES[i].id}"] img`);
  if (img) img.src = url;
  // 照片补齐后把停车楼里对应的小车卡片刷出来
  if (site?.active) { site.carTex.delete(i); site.parkCars(); }
  return url;
}
function ensurePhotos() { VEHICLES.forEach((_, i) => ensurePhoto(i)); }
const ROLLER_I = VEHICLES.findIndex((v) => v.id === 'roller');
stage.visible = false;
renderer.setPixelRatio(1);
renderer.setSize(300, 200, false);
VEHICLES.forEach((v, i) => {
  const b = document.createElement('button');
  const img = document.createElement('img');
  photos.push('');
  if (i === 0 || i === ROLLER_I) img.src = ensurePhoto(i); // 首屏只拍当前车和压路机（坑洼地圆牌要用），其余后台补
  img.alt = '';
  img.draggable = false;
  const s = document.createElement('span');
  s.textContent = v.name;
  b.append(img, s);
  b.dataset.car = v.id;
  b.onclick = () => {
    if (!isCarUnlocked(v.id)) {
      if (unlockCar(v.id)) { sfx.ding(); say('adv_unlock_ok'); syncBank(); }
      else { sfx.nope(); say('adv_unlock_need'); return; }
    }
    show(i); b.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  };
  $('.garage').append(b);
});
// 车库滑动条：看得见还有多少车，拖一拖、点箭头都能翻
const garage = $('.garage');
const slider = $('#garageSlider');
const garageMax = () => Math.max(0, garage.scrollWidth - garage.clientWidth);
function syncSlider() {
  const max = garageMax();
  slider.max = String(max);
  slider.value = String(Math.round(garage.scrollLeft));
  $('#garagePrev').disabled = garage.scrollLeft < 4;
  $('#garageNext').disabled = garage.scrollLeft > max - 4;
}
garage.addEventListener('scroll', syncSlider, { passive: true });
window.addEventListener('resize', syncSlider);
slider.addEventListener('input', () => { garage.scrollLeft = Number(slider.value); });
$('#garagePrev').onclick = () => garage.scrollBy({ left: -garage.clientWidth * 0.8, behavior: 'smooth' });
$('#garageNext').onclick = () => garage.scrollBy({ left: garage.clientWidth * 0.8, behavior: 'smooth' });
function syncBank() {
  const open = VEHICLES.filter((v) => isCarUnlocked(v.id)).length;
  $('#garageCount').textContent = isTestAll() ? `试车模式：${VEHICLES.length} 辆全开` : `共 ${VEHICLES.length} 辆，已有 ${open} 辆`;
  const el = $('#bankStars');
  if (el) el.textContent = String(account.totalStars);
  document.querySelectorAll('.garage button[data-car]').forEach((b) => {
    const id = b.dataset.car;
    const locked = !isCarUnlocked(id);
    b.classList.toggle('lock', locked);
    if (locked) b.dataset.lock = `🔒${carPrice(id)}★`;
    else delete b.dataset.lock;
    b.classList.toggle('broken', !locked && !canDrive(id));
    b.classList.toggle('hurt', !locked && canDrive(id) && brokenParts(id).length > 0);
  });
}
onAccountChange(syncBank);
syncBank();
syncSlider();
if ($('#bankBackup')) {
  $('#bankBackup').onclick = () => { $('#backupCode').value = exportBackupCode(); $('#backupMsg').textContent = ''; renderParentWeek(); $('#backupBox').hidden = false; };
  if ($('#shopBtn')) $('#shopBtn').onclick = () => openShop();
  $('#backupClose').onclick = () => { $('#backupBox').hidden = true; };
  $('#backupCopy').onclick = async () => {
    const el = $('#backupCode');
    const text = el.value;
    let ok = false;
    // 优先用系统剪贴板接口；旧内核不支持或被拒时，再退回选中 + 复制命令
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); ok = true; }
    } catch {}
    if (!ok) {
      try {
        el.focus();
        el.setSelectionRange(0, el.value.length);
        ok = document.execCommand('copy');
      } catch { ok = false; }
    }
    $('#backupMsg').textContent = ok
      ? `已复制备份码（共 ${text.length} 个字符），到另一台设备整段粘贴就能恢复！`
      : '没有复制上，请长按上面的框，全选后点“复制”。';
  };
  $('#backupImport').onclick = () => {
    const ok = importBackupCode($('#backupCode').value);
    if (ok) {
      $('#backupCode').value = exportBackupCode(); // 清掉粘贴时带进来的换行/脏字符，之后再复制也是干净的备份码
      syncBank();
      renderParentWeek();
      site?.shop?.userData?.refresh?.();
    }
    $('#backupMsg').textContent = ok ? '恢复成功！星星和车辆都回来啦！' : '备份码格式不对或没复制完整，请回旧设备重新点“复制备份码”，整段粘贴后再试。';
  };
  const mathLvBtns = [0, 1, 2, 3].map((lv) => $(`#mathLv${lv}`));
  const syncMathLv = () => mathLvBtns.forEach((b, lv) => b?.classList.toggle('on', (account.mathStartLevel || 0) === lv));
  syncMathLv();
  mathLvBtns.forEach((b, lv) => {
    if (b) b.onclick = () => { setMathStartLevel(lv); syncMathLv(); };
  });
  // 试车模式要先答一道乘法题，孩子不会误开
  let answer = 0;
  const syncTest = () => { $('#testToggle').textContent = isTestAll() ? '关闭试车模式' : '试车模式：打开全部车辆'; $('#testAsk').hidden = true; };
  syncTest();
  $('#testToggle').onclick = () => {
    if (isTestAll()) {
      setTestAll(false);
      syncTest();
      if (!isCarUnlocked(VEHICLES[state.i].id)) show(0);
      $('#testMsg').textContent = '已关闭，没买的车重新上锁。';
      return;
    }
    const a = 6 + Math.floor(Math.random() * 4);
    const b = 6 + Math.floor(Math.random() * 4);
    answer = a * b;
    $('#testQ').textContent = `家长请回答：${a} × ${b} = `;
    $('#testAnswer').value = '';
    $('#testMsg').textContent = '';
    $('#testAsk').hidden = false;
  };
  $('#testOk').onclick = () => {
    if (Number($('#testAnswer').value) !== answer) { $('#testMsg').textContent = '不对哦，再算算。'; return; }
    setTestAll(true);
    syncTest();
    $('#testMsg').textContent = '已打开全部 20 辆车，不花星星。';
  };
}
gearIcons = renderGearIcons(renderer);
stage.visible = true;
home.showSky();

resize();
show(0, false, false);
goTown(true); // 封面后面就是小镇
frame();
// 让小镇先画出第一帧，再淡入封面 UI
requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.remove('booting')));
// 剩下的车库小照分批补，不堵住首屏
let photoNext = 0;
(function photoStep() {
  while (photoNext < VEHICLES.length && photos[photoNext]) photoNext++;
  if (photoNext >= VEHICLES.length) return;
  const idx = photoNext++;
  ensurePhoto(idx);
  // 后台补齐车库照片时，若阳光农场正开着，把真实建模图补发过去（不覆盖农场存档）
  if (farmActive && ['sprinkler', 'dump', 'garbage'].includes(VEHICLES[idx].id)) {
    document.getElementById('farmFrame')?.contentWindow?.postMessage({ type: 'farm-sync', carPhotos: farmCarPhotos() }, '*');
  }
  setTimeout(photoStep, 0);
})();

// 息屏或切到后台时停掉声音（网页可见性变化和安卓壳的 onPause 都会走到这里）
const onVisibility = () => { if (document.hidden) pauseSound(); else resumeSound(); };
document.addEventListener('visibilitychange', onVisibility);
window.addEventListener('pagehide', pauseSound);
window.__appPause = pauseSound;
window.__appResume = resumeSound;

// 仅供 tools/shot.mjs 自检使用
if (location.hash === '#test') {
  window.__t = { controls, goFactory, goTown, rigOf, photos, levels: LEVELS, vehicles: VEHICLES, get account() { return account; }, get race() { return race; }, get adventure() { return adventure; }, get site() { return site; }, get fruit() { return fruit; }, get sea() { return seaActive; }, get repair() { return repair; }, get build() { return buildGame; }, get cur() { return cur; }, get rescue() { return rescue; }, get delivery() { return delivery; }, openRescue, state, hitAt, camera, THREE, renderer, scene,
    get shop() { return shop; }, openShop, openOrders, activeOrder, orders: Orders, openFruit, openAdventure, openRace,
    get make10() { return make10; }, openMake10,
    get farmActive() { return farmActive; }, openFarm, farmReady, farmCarPhotos, openSea, closeSea,
    get weather() { return townWeather(); }, setTownWeather,
    get siteShop() { return site?.shop || null; },
    save: { addStars, spendStars, addLot, addRoad, flattenLot, addHouse, paintHouse, moveHouse, recordWord, recordMath, recordTrip, unlockCar, buyShopDecor, fixPart, exportBackupCode, importBackupCode },
    prices: { NEW_LOT_STARS, ROAD_COST, HOUSE_BUILD_STARS, PAINT_STARS, DECOR_STARS, SMALL_FIX_PRICE, CORE_FIX_PRICE, CAR_PRICES, SHOP_DECOR, carPrice, fixPrice, townRoadPrice } };
}
