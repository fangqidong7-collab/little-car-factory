import './compat.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { PARTS, INTRO } from './data.js';
import { VEHICLES } from './vehicles.js';
import { account, isCarUnlocked, carPrice, unlockCar, onAccountChange, exportBackupCode, importBackupCode, isTestAll, setTestAll } from './account.js';
import { Builder, PAL, cyl } from './kit.js';
import { say, hush, talk, sfx } from './audio.js';
import { BuildGame } from './games.js';
import { Race } from './race.js';
import { Adventure } from './adventure.js';
import { Site } from './site.js';
import { renderGearIcons } from './levels.js';

const $ = (s) => document.querySelector(s);
const now = () => performance.now() / 1000;
const ease = (x) => 1 - (1 - x) ** 3;

/* ---------------- 场景 ---------------- */
const canvas = $('#scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 200);
const controls = new OrbitControls(camera, canvas);
Object.assign(controls, { enableDamping: true, enablePan: false, maxPolarAngle: 1.5, autoRotateSpeed: 2.4 });

scene.add(new THREE.HemisphereLight(0xffffff, 0xdfe6ff, 1.7));
const sun = new THREE.DirectionalLight(0xfff4e0, 2.3);
sun.position.set(5, 22, 9);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 60 });
scene.add(sun);

// 地面：和背景同色系的大圆台，加一圈虚线，像绘本里的展示台
const stage = new THREE.Group();
scene.add(stage);
const disc = (r, color, y) => {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 80), new THREE.MeshBasicMaterial({ color }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  stage.add(m);
  return m;
};
// 草地一直铺到天边，车停在水泥场地上，才有踩在地上的感觉
scene.fog = new THREE.Fog(0xe6f4fc, 65, 160);
disc(260, 0xcbe3b5, -0.06);
const rim = disc(1.035, 0xf3e3bd, -0.045);
const floor = disc(1, 0x9aa1ad, -0.03);
const shade = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ color: 0x141a28, opacity: 0.36, depthWrite: false }));
shade.rotation.x = -Math.PI / 2;
shade.position.y = 0;
shade.renderOrder = 1;
shade.receiveShadow = true;
stage.add(shade);
const dashes = new THREE.Group();
for (let i = 0; i < 44; i++) {
  const a = (i / 44) * Math.PI * 2;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.018, 0.075), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  m.rotation.set(-Math.PI / 2, 0, -a);
  m.position.set(Math.cos(a) * 0.93, 0, Math.sin(a) * 0.93);
  dashes.add(m);
}
dashes.position.y = -0.015;
stage.add(dashes);

// 几个路锥做装饰，跟车一样的墨线风格
const cones = [2.25, 3.3, 4.6, 5.5].map((a) => {
  const g = new THREE.Group();
  const b = new Builder('cone', g);
  b.box(0.8, 0.1, 0.8, PAL.orange, 0, 0.06, 0);
  b.add(cyl('y', 0.3, 0.07, 0.95), PAL.orange, { at: [0, 0.56, 0] });
  b.add(cyl('y', 0.245, 0.17, 0.26), PAL.white, { at: [0, 0.6, 0], ink: 0.02 });
  b.finish();
  g.userData.a = a;
  stage.add(g);
  return g;
});

/* ---------------- 状态 ---------------- */
const cache = new Map();
const state = { i: 0, ev: false, open: false, act: false, game: null, card: null, mode: null };
let cur = null;
let buildGame = null;
let race = null;
let adventure = null;
let site = null;
const photos = [];
let gearIcons = {};
let hl = null;
let actK = 0;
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

function fitStage() {
  const b = cur.boxClosed;
  const r = Math.max(b.max.x - b.min.x, 7) * 0.72 + 1.6;
  const cx = (b.max.x + b.min.x) / 2;
  floor.scale.setScalar(r);
  rim.scale.setScalar(r);
  dashes.scale.set(r, 1, r);
  rim.position.x = floor.position.x = dashes.position.x = cx;
  cones.forEach((c) => c.position.set(cx + Math.cos(c.userData.a) * r * 0.93, 0, Math.sin(c.userData.a) * r * 0.93));
}

/* ---------------- 切换车辆 ---------------- */
function stopModes() {
  if (buildGame) { buildGame.stop(); buildGame = null; }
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
  cur = rigOf(i, ev);
  scene.add(cur.root);
  fitStage();
  moveCamera(false, true);
  entry = { t0: now(), from: -(cur.boxClosed.max.x - cur.boxClosed.min.x) - 9 };
  sfxSafe('honk', speak);
  if (speak) say(`intro_${key()}`, { who: 'car' });
  setMood('happy', 4);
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
  if (act === 'race') {
    stopModes();
    state.game = null;
    closeCard();
    settle(cur);
    scene.remove(cur.root);
    race ||= new Race({ renderer, rigOf, photos, onExit: (i) => { document.body.classList.remove('racing'); show(i ?? state.i, i === null && state.ev); } });
    document.body.classList.add('racing');
    controls.enabled = false;
    race.open();
  }
  if (act === 'adv') {
    stopModes();
    state.game = null;
    closeCard();
    settle(cur);
    scene.remove(cur.root);
    adventure ||= new Adventure({ renderer, rigOf, photos, gearIcons, onExit: (i) => { document.body.classList.remove('adventuring'); show(i ?? state.i, false); } });
    document.body.classList.add('adventuring');
    controls.enabled = false;
    adventure.open(state.i);
  }
  if (act === 'site') {
    stopModes();
    state.game = null;
    closeCard();
    settle(cur);
    scene.remove(cur.root);
    site ||= new Site({ renderer, canvas, rigOf, photos, onExit: () => { document.body.classList.remove('building'); show(state.i, state.ev); } });
    document.body.classList.add('building');
    controls.enabled = false;
    site.open();
  }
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
    state.act = once ? false : !state.act;
    if (cur.act.honk) { sfx.honk(); hop = now(); }
    moveCamera(false, false, true);
    if (state.act || once) { say(cur.act.line, { who: 'car' }); setMood('happy', 3); }
    refresh();
  }
};
$('#buildUI').onclick = (e) => {
  if (e.target.closest('[data-exit]')) { stopModes(); refresh(); }
};
$('#power').onclick = (e) => {
  const b = e.target.closest('button');
  if (b) show(state.i, b.dataset.ev === '1');
};
$('#again').onclick = () => state.card && say(`part_${state.card}`);
$('#more').onclick = () => state.card && say(`fact_${state.card}`);
$('#close').onclick = () => { hush(); closeCard(); };
$('#askAgain').onclick = () => { const g = state.game; if (g && !g.busy) say(`find_${g.list[g.at]}`); };
$('#start').onclick = () => { $('#cover').hidden = true; show(state.i); };

/* ---------------- 点三维模型（和拖动区分开） ---------------- */
const ray = new THREE.Raycaster();
let down = null;
const mouse = { x: 0, y: 0 };
function hitAt(cx, cy) {
  ray.setFromCamera(new THREE.Vector2((cx / window.innerWidth) * 2 - 1, 1 - (cy / window.innerHeight) * 2), camera);
  return ray.intersectObject(cur.root, true)[0]?.object.userData.partId;
}
canvas.addEventListener('pointerdown', (e) => {
  if (site?.active) { down = null; return; } // 工地自己处理手势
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
  if (buildGame && buildGame.onClick(e.clientX, e.clientY)) return;
  const id = hitAt(e.clientX, e.clientY);
  if (id) pick(id);
});
window.addEventListener('pointermove', (e) => {
  mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
  mouse.y = (e.clientY / window.innerHeight) * 2 - 1;
});

/* ---------------- 循环 ---------------- */
function resize() {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  if (cur) moveCamera(state.open, true);
}
window.addEventListener('resize', resize);

let last = now();
let nextBlink = 2;
let hop = -9;
function frame() {
  requestAnimationFrame(frame);
  const t = now();
  const dt = Math.min(t - last, 0.05);
  last = t;
  if (race?.active) { race.frame(dt); return; }
  if (adventure?.active) { adventure.frame(dt); return; }
  if (site?.active) { site.frame(dt); return; }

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

  actK += ((state.act ? 1 : 0) - actK) * (1 - Math.exp(-dt * 3));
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
  controls.update();
  renderer.render(scene, camera);
}

/* ---------------- 车库栏：给每辆车拍一张小照片，不识字也能选 ---------------- */
function photo(i) {
  const rig = rigOf(i, false);
  scene.add(rig.root);
  rig.face?.update({ mood: 'cool' });
  const c = rig.boxClosed.getCenter(new THREE.Vector3());
  const s = rig.boxClosed.getSize(new THREE.Vector3());
  const cam = new THREE.PerspectiveCamera(30, 1.5, 0.5, 200);
  cam.position.copy(c).addScaledVector(new THREE.Vector3(1, 0.3, 0.95).normalize(), Math.max(s.x * 1.5, s.y * 2.4) + 3);
  cam.lookAt(c);
  renderer.render(scene, cam);
  const url = canvas.toDataURL('image/png');
  scene.remove(rig.root);
  return url;
}
stage.visible = false;
renderer.setPixelRatio(1);
renderer.setSize(300, 200, false);
VEHICLES.forEach((v, i) => {
  const b = document.createElement('button');
  const img = document.createElement('img');
  const url = photo(i);
  photos.push(url);
  img.src = url;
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
  });
}
onAccountChange(syncBank);
syncBank();
syncSlider();
if ($('#bankBackup')) {
  $('#bankBackup').onclick = () => { $('#backupCode').value = exportBackupCode(); $('#backupMsg').textContent = ''; $('#backupBox').hidden = false; };
  $('#backupClose').onclick = () => { $('#backupBox').hidden = true; };
  $('#backupCopy').onclick = () => { $('#backupCode').select(); try { document.execCommand('copy'); } catch {} $('#backupMsg').textContent = '已复制备份码！'; };
  $('#backupImport').onclick = () => {
    const ok = importBackupCode($('#backupCode').value);
    $('#backupMsg').textContent = ok ? '恢复成功！星星和车辆都回来啦！' : '备份码格式不对，请检查是否复制完整。';
    if (ok) syncBank();
  };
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

resize();
show(0, false, false);
frame();

// 仅供 tools/shot.mjs 自检使用
if (location.hash === '#test') {
  window.__t = { controls, get race() { return race; }, get adventure() { return adventure; }, get site() { return site; }, get build() { return buildGame; }, get cur() { return cur; }, state, hitAt, camera, THREE, renderer };
}
