// 水果大收集：俯视草地上开车收水果。吃 1 个挂 1 节小拖斗，满 3 节合成 1 辆小货车，60 秒一局，不会失败
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { VEHICLES } from './vehicles.js';
import { PARTS } from './data.js';
import { account, persistAccount, addStars, isCarUnlocked, carPrice, unlockCar, onAccountChange } from './account.js';
import { canDrive, brokenParts, recordTrip } from './fleet.js';
import { makeBaseProps } from './road.js';
import { FRUIT_COLOR, FRUIT_IDS } from './fruit3d.js';
import { buildField, placeFruit, truckSpot, makeTrailer, makeMiniTruck } from './fruitProps.js';
import { say, hush, sfx, bgm } from './audio.js';
import { bindMute } from './mute.js';
import { snapshot } from './snap.js';
import { FRUITS } from './edu.js';
import { active as activeOrder, needOf, progress as orderProgress, collectGood } from './orders.js';

/* ---------- 手感和规则：想调就改这里 ---------- */
export const TUNE = {
  seconds: 60, // 一局多久
  speed: 6.2, // 车速（每秒几米；场地大约 33 × 22 米）
  turn: 2.3, // 最快每秒转多少弧度，越大转得越急
  turnSoft: 9, // 方向盘跟手的快慢，越小越柔
  near: 2.0, // 手指离车头这么近就保持方向，不乱转
  reach: 2.2, // 水果离车头多近算吃到
  fruits: 10, // 地上同时有几个水果（手机上少 2 个）
  kinds: 4, // 一局出现几种水果；越少越容易凑出纯色
  stars: 6, // 一局路上最多几颗星星
  starEvery: 6, // 隔几秒出一颗星星
  maxTrucks: 6, // 最多拖几辆小货车
  safe: 1.6, // 碰到车尾以后几秒内不再碰
  baseStars: 4, // 玩完一局的保底星星；每辆小货车再加 1 颗
  maxStars: 20, // 一局总共最多几颗星
  tripRounds: 3, // 玩满几局算出车一次
};

const TRUCK = { type: 'truck', f: 2.9, b: 2.35 };
const CART = { type: 'cart', f: 1.95, b: 1.05 };
const { clamp } = THREE.MathUtils;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const any = (list) => list[Math.floor(Math.random() * list.length)];
const pop = (t) => (t >= 1 ? 1 : 1 - Math.cos(t * 13) * Math.exp(-t * 5)); // 弹一下再站稳
const $ = (s) => document.querySelector(s);

// 固定的页面骨架；会变的文字都用 textContent 填
const HTML = `
<div id="fruitUI" hidden>
  <div id="fruitTop">
    <div id="fruitHud"><span class="frPill">🍎<b id="fruitCount">0</b></span><span class="frPill frTime">⏱<b id="fruitTime">60</b></span><span class="frPill"><i class="star on"></i><b id="fruitStars">0</b></span><span class="frPill frDeliv">📦<b id="fruitDelivered">0</b></span><span class="frPill frOrder" id="fruitOrder" hidden></span></div>
    <div id="fruitTools">
      <button id="fruitMute" class="advMini" type="button" aria-label="静音">🔊</button>
      <button id="fruitExit" type="button" aria-label="退出">×</button>
    </div>
  </div>
  <div id="fruitBig" hidden></div>
  <div id="fruitToast" hidden></div>
  <div id="fruitPick" hidden><h2>开哪辆车去收水果？</h2><div id="fruitGrid"></div></div>
  <div id="fruitPause" class="frMask" hidden><div class="frBox"><h2>休息一下</h2><div class="frRow"><button id="fruitResume" type="button">继续开</button><button id="fruitQuit" type="button">回小镇</button></div></div></div>
  <div id="fruitDone" class="frMask" hidden><div class="frBox">
    <h2>镇长真棒！</h2>
    <div class="frSum"><span>🍎<b id="fruitSumFruit"></b><small>个水果</small></span><span>🚚<b id="fruitSumTruck"></b><small>辆小货车</small></span><span><i class="star on"></i><b id="fruitSumStar"></b><small>颗星星</small></span></div>
    <p id="fruitCare" hidden><span></span><button id="fruitFix" type="button">去修车</button></p>
    <div id="fruitQuiz" hidden>
      <h3 id="fruitQuizQ"></h3>
      <div id="fruitQuizCards"></div>
    </div>
    <div class="frRow"><button id="fruitAgain" type="button">再来一局</button><button id="fruitHome" type="button">回小镇</button></div>
  </div></div>
</div>`;

/* ---------- 全游戏共用的小零件，只做一份 ---------- */
const trailers = new Map();
let trainMat = null;
function trailerModel(id) {
  if (!trailers.has(id)) {
    const g = makeTrailer(id);
    trainMat ||= g.children[0].material;
    g.children[0].material = trainMat;
    trailers.set(id, g);
  }
  return trailers.get(id).clone();
}

// 看得见的水果箱：撞栏/追尾掉下来的散落箱，和运回卸货区堆起来的箱子都用这个
function crateModel(id) {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.0, 1.35), new THREE.MeshLambertMaterial({ color: 0xd9a45b }));
  box.position.y = 0.5;
  const rim = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.16, 1.46), new THREE.MeshLambertMaterial({ color: 0xb57c3c }));
  rim.position.y = 1.02;
  box.userData.crateWood = rim.userData.crateWood = true;
  g.userData.crate = true;
  g.add(box, rim);
  if (id) {
    const f = placeFruit(id, 1.0);
    f.position.y = 1.15;
    g.add(f);
  }
  return g;
}

function disposeCrate(g) {
  if (!g?.userData?.crate) return;
  g.traverse((o) => { if (o.userData.crateWood) { o.geometry.dispose(); o.material.dispose(); } });
}

// 小货车的形状都一样，只有三道条纹的颜色不同：形状只做一次，合体时换颜色，不会卡一下
let truckBase = null;
const paints = new Map();
function truckModel(ids) {
  if (!truckBase) {
    const [A, B] = ['apple', 'pear'];
    const make = (list) => makeMiniTruck(list);
    const base = make([A, A, A]);
    const col = base.children[0].geometry.attributes.color.array;
    const slot = new Int8Array(col.length / 3).fill(-1);
    for (let k = 0; k < 3; k++) {
      const probe = make([0, 1, 2].map((i) => (i === k ? B : A)));
      const c = probe.children[0].geometry.attributes.color.array;
      for (let i = 0; i < slot.length; i++) if (Math.abs(c[i * 3 + 1] - col[i * 3 + 1]) > 0.02) slot[i] = k;
      probe.children.forEach((m) => m.geometry.dispose());
    }
    truckBase = { base, col, slot, red: new THREE.Color(FRUIT_COLOR[A]).r };
    trainMat ||= base.children[0].material;
    base.children[0].material = trainMat;
  }
  const key = ids.join();
  const { base, col, slot, red } = truckBase;
  if (!paints.has(key)) {
    const cs = ids.map((id) => new THREE.Color(FRUIT_COLOR[id]));
    const arr = col.slice();
    for (let i = 0; i < slot.length; i++) {
      if (slot[i] < 0) continue;
      const c = cs[slot[i]];
      const shade = col[i * 3] / red;
      arr[i * 3] = c.r * shade; arr[i * 3 + 1] = c.g * shade; arr[i * 3 + 2] = c.b * shade;
    }
    const src = base.children[0].geometry;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', src.attributes.position);
    geo.setAttribute('normal', src.attributes.normal);
    geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    geo.boundingSphere = (src.boundingSphere || (src.computeBoundingSphere(), src.boundingSphere)).clone();
    paints.set(key, geo);
  }
  const g = base.clone();
  g.children[0].geometry = paints.get(key);
  return g;
}

let starProto = null;
function starModel() {
  if (!starProto) {
    starProto = new THREE.Group();
    const m = makeBaseProps().star;
    m.rotation.y = -Math.PI / 2;
    m.position.y = -1.5;
    const halo = new THREE.Mesh(new THREE.CircleGeometry(1.5, 24), new THREE.MeshBasicMaterial({ color: 0xfff3a0, transparent: true, opacity: 0.55, depthWrite: false }));
    halo.position.z = -0.7;
    const rays = [];
    [[-1.2, 0.8, 1], [1.25, 0.3, 0.75], [0.8, -1.1, 0.6]].forEach(([x, y, k]) => [0, Math.PI / 2].forEach((a) => {
      rays.push(new THREE.OctahedronGeometry(0.2).scale(0.45 * k, 1.7 * k, 0.45 * k).rotateZ(a).translate(x, y, 0.4));
    }));
    starProto.add(m, halo, new THREE.Mesh(mergeGeometries(rays), new THREE.MeshBasicMaterial({ color: 0xffffff })));
  }
  return starProto.clone();
}

export class FruitRush {
  constructor({ renderer, canvas, rigOf, photos }) {
    Object.assign(this, { renderer, canvas, rigOf, photos });
    this.active = false;
    this.paused = false;
    this.phase = 'pick'; // pick → count → run → done
    this.carIdx = 0;
    this.train = [];
    this.leaving = [];
    this.items = [];
    this.pointers = new Map();
    this.keys = new Set();
    this.camera = new THREE.PerspectiveCamera(34, 1, 1, 200);
    this.ray = new THREE.Raycaster();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.spot = new THREE.Vector3();
    document.body.insertAdjacentHTML('beforeend', HTML);
    this.bind();
  }

  /* ---------- 手指、鼠标、按钮 ---------- */
  bind() {
    const on = () => this.active && !this.paused && (this.phase === 'run' || this.phase === 'count');
    const time = () => performance.now();
    const palm = (e) => e.pointerType === 'touch' && Math.max(e.width || 0, e.height || 0) > 90; // 很大一片，多半是手掌
    // 正在用的手指停了半秒以上，新手指才能接手；这样手掌搭上来不会抢方向
    const free = () => { const p = this.pointers.get(this.finger); return !p || time() - p.t > 500; };
    this.canvas.addEventListener('pointerdown', (e) => {
      if (!on() || (e.pointerType === 'mouse' && e.button !== 0)) return;
      try { this.canvas.setPointerCapture(e.pointerId); } catch {}
      const p = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: time() };
      const take = !palm(e) && free();
      this.pointers.set(e.pointerId, p);
      if (take) this.finger = e.pointerId;
    });
    window.addEventListener('pointermove', (e) => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      if (e.pointerType === 'mouse' && !(e.buttons & 1)) { this.lift(e.pointerId); return; } // 在窗口外松开了鼠标
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > 2) p.t = time();
      p.x = e.clientX;
      p.y = e.clientY;
      if (this.finger !== e.pointerId && !palm(e) && free() && Math.hypot(p.x - p.x0, p.y - p.y0) > 24) this.finger = e.pointerId;
    });
    const up = (e) => this.lift(e.pointerId);
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((n) => window.addEventListener(n, up));
    // 屏幕上已经没有手指了，就一定不能还留着方向
    const none = (e) => { if (this.active && !e.touches.length) this.letGo(); };
    window.addEventListener('touchend', none);
    window.addEventListener('touchcancel', none);
    window.addEventListener('blur', () => this.letGo());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause(); });
    window.addEventListener('pagehide', () => this.pause());
    // 玩的时候页面不滚动、不缩放、不弹长按菜单（选车时列表仍可以滑）
    document.addEventListener('touchmove', (e) => { if (this.active && this.phase !== 'pick' && e.cancelable) e.preventDefault(); }, { passive: false });
    ['gesturestart', 'contextmenu'].forEach((n) => document.addEventListener(n, (e) => { if (this.active) e.preventDefault(); }));
    window.addEventListener('keydown', (e) => {
      if (!this.active || !/^Arrow/.test(e.key) || this.phase === 'pick') return;
      e.preventDefault();
      this.keys.add(e.key);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key));
    window.addEventListener('resize', () => { if (this.active) this.resize(); });

    // 玩到一半点退出，先停下来问一句，免得误碰
    bindMute($('#fruitMute'));
    $('#fruitExit').onclick = () => { sfx.pop(); if (this.phase === 'run' || this.phase === 'count') this.pause(); else this.close(); };
    $('#fruitResume').onclick = () => { sfx.pop(); this.resume(); };
    $('#fruitQuit').onclick = $('#fruitHome').onclick = () => { sfx.pop(); this.close(); };
    $('#fruitAgain').onclick = () => { sfx.pop(); this.ready(() => this.start(this.carIdx)); };
    $('#fruitFix').onclick = () => { sfx.pop(); this.repair(() => this.start(this.carIdx)); };
    $('#fruitQuizCards').onclick = (e) => {
      const b = e.target.closest('button');
      if (!b || b.disabled || this.quizDone) return;
      this.answerQuiz(Number(b.dataset.n), b);
    };
    $('#fruitGrid').replaceChildren(...VEHICLES.map((v, i) => {
      const b = document.createElement('button');
      const img = document.createElement('img');
      img.src = this.photos[i];
      img.alt = '';
      const s = document.createElement('span');
      s.textContent = v.name;
      b.type = 'button';
      b.append(img, s);
      b.dataset.car = v.id;
      const sync = () => {
        const locked = !isCarUnlocked(v.id);
        b.classList.toggle('lock', locked);
        if (locked) b.dataset.lock = `🔒${carPrice(v.id)}★`;
        else delete b.dataset.lock;
        b.classList.toggle('broken', !locked && !canDrive(v.id));
      };
      sync();
      onAccountChange(sync);
      b.onclick = () => {
        if (!isCarUnlocked(v.id)) {
          if (unlockCar(v.id)) { sfx.ding(); say('adv_unlock_ok'); }
          else { sfx.nope(); say('adv_unlock_need'); return; }
        }
        this.carIdx = i;
        sfx.pop();
        this.ready(() => this.start(i));
      };
      return b;
    }));
  }

  lift(id) { this.pointers.delete(id); if (this.finger === id) this.finger = null; }
  letGo() { this.pointers.clear(); this.finger = null; this.keys.clear(); }

  /* ---------- 进出 ---------- */
  open() {
    this.active = true;
    this.paused = false;
    $('#fruitUI').hidden = false;
    this.phase = 'pick';
    this.newField();
    this.ui('pick');
    this.resize();
    bgm.start();
  }

  // 趴窝的车不能出门：先去修，修好再接着玩
  ready(next) { if (canDrive(VEHICLES[this.carIdx].id)) next(); else this.repair(next); }
  repair(next) { this.leave(); this.onRepair(this.carIdx, next); }

  ui(phase) {
    this.phase = phase;
    $('#fruitHud').hidden = phase === 'pick';
    $('#fruitPick').hidden = phase !== 'pick';
    $('#fruitDone').hidden = phase !== 'done';
    $('#fruitExit').hidden = phase === 'done';
    $('#fruitBig').hidden = phase !== 'count';
    $('#fruitPause').hidden = true;
  }

  pause() {
    this.letGo();
    if (!this.active) return;
    bgm.stop();
    hush();
    this.paused = true;
    if (this.phase === 'run' || this.phase === 'count') $('#fruitPause').hidden = false;
    else this.waitBack = true; // 选车、结算页没有计时，回来直接接着用
  }
  resume() {
    if (!this.active) return;
    this.paused = false;
    this.waitBack = false;
    $('#fruitPause').hidden = true;
    bgm.start();
  }

  close() {
    this.leave();
    this.onExit(this.carIdx);
  }
  leave() {
    hush();
    bgm.stop();
    this.letGo();
    this.dropField();
    paints.forEach((g) => g.dispose());
    paints.clear();
    this.active = this.paused = false;
    this.renderer.shadowMap.autoUpdate = true;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    $('#fruitUI').hidden = true;
  }

  /* ---------- 场地 ---------- */
  // 场地的长宽比按屏幕来定，长边总是顺着屏幕的长边；转屏时只转镜头，场地和进度都不动
  newField() {
    this.dropField();
    const w = window.innerWidth;
    const h = window.innerHeight;
    const tall = h > w;
    this.small = Math.min(w, h) < 560;
    const seen = h - (this.small ? 62 : 96); // 顶上留给倒计时
    const ratio = clamp(tall ? seen / w / 0.93 : (w / seen) * 0.86, 1.25, 2.15);
    const area = this.small ? 128 : 178;
    this.X = Math.sqrt(area * ratio);
    this.Z = area / this.X;
    this.field = buildField([this.X, this.Z]);
    this.scene = this.field.scene;
    this.field.sun.shadow.mapSize.set(1024, 1024);
    this.blobs = new THREE.InstancedMesh(new THREE.CircleGeometry(0.75, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x3f6a2a, transparent: true, opacity: 0.25, depthWrite: false }), 24);
    this.blobs.frustumCulled = false;
    this.blobs.count = 0;
    this.scene.add(this.blobs);
    this.level = 0;
    this.slow = 0;
    this.kinds = [...FRUIT_IDS].sort(() => Math.random() - 0.5).slice(0, TUNE.kinds);
    // 有水果店供货单时，场上优先刷单子上要的水果
    const o = activeOrder();
    if (o?.shop === 'fruit' && o.stage === 'gather') {
      const want = o.items.map((i) => i.id);
      this.kinds = [...new Set([...want, ...this.kinds])].slice(0, TUNE.kinds);
    }
    this.head = null;
    this.time = 0;
    for (let i = 0; i < this.wantFruits(); i++) this.addFruit();
    truckModel(['apple', 'apple', 'apple']); // 先把小货车的形状备好
    // 场边卸货区：满 6 辆小货车就开到这里，把水果卸成一摞木箱堆
    this.dock = { x: this.X + 2.8, z: -this.Z + 3.4 };
    this.delivered = 0;
    const pad = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.12, 4.6), new THREE.MeshLambertMaterial({ color: 0xe7d6a8 }));
    pad.position.set(this.dock.x, 0.06, this.dock.z);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.4, 0.32), new THREE.MeshLambertMaterial({ color: 0x9c6b3b }));
    post.position.set(this.dock.x + 1.8, 1.2, this.dock.z - 1.8);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.9, 0.12), new THREE.MeshLambertMaterial({ color: 0xffe46b }));
    flag.position.set(this.dock.x + 1.1, 2.0, this.dock.z - 1.8);
    this.scene.add(pad, post, flag);
  }
  wantFruits() { return TUNE.fruits - (this.small ? 2 : 0); }

  dropField() {
    this.dropCar();
    this.train = [];
    this.leaving = [];
    this.mergeLid = null;
    this.items.forEach((i) => { i.m.removeFromParent(); disposeCrate(i.m); }); // 水果、星星和拖斗是共用的，只拿走不释放
    this.items = [];
    if (!this.field) return;
    this.scene.children.filter((o) => o.userData.train).forEach((o) => o.removeFromParent());
    this.scene.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      if (o.material.side === THREE.BackSide) return; // 墨线材质全游戏共用
      o.material.map?.dispose();
      o.material.dispose();
    });
    this.blobs.dispose();
    this.field.sun.shadow.map?.dispose();
    this.field.sun.dispose();
    this.field = this.scene = null;
  }

  dropCar() {
    if (!this.rig) return;
    const { root } = this.rig;
    root.removeFromParent();
    root.position.set(0, 0, 0);
    root.rotation.set(0, 0, 0);
    root.scale.setScalar(1);
    this.rig.wheels.forEach((w) => { w.steer.rotation.y = 0; });
    this.rig.updateGround(0);
    this.rig = null;
  }

  /* ---------- 开始一局 ---------- */
  start(i) {
    this.carIdx = i;
    this.newField();
    this.letGo();
    const rig = this.rig = this.rigOf(i, false);
    const b = rig.boxClosed;
    const len = b.max.x - b.min.x;
    const k = Math.min(1, (len > 10 ? 7.4 : 5.6) / len, 2.9 / (b.max.z - b.min.z)); // 特别长的车多留一点长度，不然太细
    this.car = new THREE.Group();
    this.car.add(rig.root);
    rig.root.scale.setScalar(k);
    rig.root.position.x = (-(b.max.x + b.min.x) / 2) * k;
    rig.face?.update({ mood: 'happy' });
    this.scene.add(this.car);
    Object.assign(this, { k, len: len * k, base: len * k * 0.55, left: TUNE.seconds, count: 3.6, stars: 0, starIn: 3, starsOut: 0, trucks: 0, merging: 0, mergeLid: null, inv: 0, touching: false, bump: -9, spin: 0, side: 1, hold: false, picked: {}, quizDone: false });
    $('#fruitQuiz').hidden = true;
    $('#fruitQuizCards').replaceChildren();
    // 轨迹：车头开过的路，后面每一节都沿着它走。先在车后面铺一段直路
    this.head = { x: -this.X * 0.25, z: 0, a: 0 };
    this.trail = [0, 80, 80].map((s) => ({ x: this.head.x - 80 + s, z: 0, s }));
    this.run = 80;
    this.ui('count');
    this.hud();
    this.beeped = null;
    this.big('3');
    this.resize();
    this.pose(0);
  }

  // 倒计时贴纸：3/2/1 是圆角数字牌，最后一拍换成太阳黄「出发！」胶囊
  big(text, go = false) {
    const el = $('#fruitBig');
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('go', go);
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
  }

  /* ---------- 水果和星星 ---------- */
  // 找一块空地：离别的东西、车头和车队都远一点
  empty() {
    let best = null;
    let most = -1;
    for (let n = 0; n < 24; n++) {
      const x = (Math.random() * 2 - 1) * (this.X - 2.2);
      const z = (Math.random() * 2 - 1) * (this.Z - 2.2);
      let d = 5;
      for (const i of this.items) d = Math.min(d, Math.hypot(i.x - x, i.z - z));
      for (const t of this.train) d = Math.min(d, Math.hypot(t.g.position.x - x, t.g.position.z - z) + 1);
      if (this.head) d = Math.min(d, Math.hypot(this.head.x - x, this.head.z - z) - 2);
      if (d > most) { most = d; best = { x, z }; }
      if (d >= 5) break;
    }
    return best;
  }
  addItem(type, m, at, wait = 0) {
    m.position.set(at.x, 0, at.z);
    this.scene.add(m);
    this.items.push({ type, m, x: at.x, z: at.z, born: this.time, wait });
  }
  addFruit(id = any(this.kinds), at = this.empty(), wait = 0) {
    this.addItem(id, placeFruit(id, 2.2), at, wait);
  }
  addStar() {
    this.starsOut++;
    this.addItem('star', starModel(), this.empty());
  }

  eat(i) {
    this.items.splice(this.items.indexOf(i), 1);
    i.m.removeFromParent();
    disposeCrate(i.m);
    if (i.type === 'star') {
      this.stars++;
      sfx.ding();
      this.beat('#fruitStars');
    } else {
      sfx.pop();
      this.picked[i.type] = (this.picked[i.type] || 0) + 1;
      if (collectGood(i.type, 1)) {
        const g = FRUITS[i.type];
        const p = orderProgress();
        if (p.done) this.toast(`供货单凑齐啦！快回小镇装车送回水果店吧！`);
        else this.toast(`为水果店抓到 ${g?.zh || i.type}！还差 ${p.total - p.got} 件`);
      }
      this.attach(CART, [i.type]);
      this.beat('#fruitCount');
      if (this.carts().length >= 3 && !this.merging) { this.merging = 0.45; this.openLid(); } // 先盖盖子装箱，再变成小货车
      if (this.items.filter((o) => o.type !== 'star').length < this.wantFruits()) this.addFruit();
    }
    this.hud();
  }

  toast(msg) {
    const el = $('#fruitToast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => { el.hidden = true; }, 1800);
  }

  addCrate(id, at, wait = 0) {
    this.addItem(id, crateModel(id), at, wait);
  }

  // 从车尾卸下 1 个真实装过的水果，做成散落箱落在地上，开回去还能捡回来
  dropOne(at) {
    for (let k = this.train.length - 1; k >= 0; k--) {
      const seg = this.train[k];
      if (!seg.ids.length) continue;
      const id = seg.ids.pop();
      const f = seg.loads.pop();
      f?.removeFromParent();
      if (!seg.ids.length) {
        seg.g.removeFromParent();
        this.train.splice(k, 1);
        if (seg.type === 'truck') this.trucks = Math.max(0, this.trucks - 1);
        if (this.carts().length < 3) this.merging = 0;
      }
      const pos = at || { x: clamp(seg.g.position.x, 2 - this.X, this.X - 2), z: clamp(seg.g.position.z, 2 - this.Z, this.Z - 2) };
      this.addCrate(id, pos, 0.55);
      this.goals();
      this.hud();
      return id;
    }
    return null;
  }

  /* ---------- 车队 ---------- */
  carts() { return this.train.filter((t) => t.type === 'cart'); }
  total() { return this.trucks * 3 + this.carts().length; }

  attach(kind, ids, at = this.train.length, off = null) {
    const g = kind === TRUCK ? truckModel(ids) : trailerModel(ids[0]);
    g.userData.train = true;
    const loads = ids.map((id, i) => {
      const f = placeFruit(id, kind === TRUCK ? 1.25 : 1.45);
      f.position.set(...(kind === TRUCK ? truckSpot(i) : [0, 0.6, 0]));
      g.add(f);
      return f;
    });
    this.scene.add(g);
    const seg = { ...kind, ids, g, loads, born: this.time, off };
    this.train.splice(at, 0, seg);
    if (off === null) { this.goals(); seg.off = seg.goal; }
    return seg;
  }
  // 每一节离车头应该有多远
  goals() {
    let s = this.base / 2 + this.len / 2 + 0.3;
    for (const t of this.train) { t.goal = s + t.f; s = t.goal + t.b; }
  }

  // 合体前 0.45 秒：给三节拖斗盖上一块木箱盖子，孩子看得见「装箱盖盖子」
  openLid() {
    const three = this.carts().slice(0, 3);
    if (three.length < 3 || this.mergeLid) return;
    const last = three[2].g;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.2, 1.6), new THREE.MeshLambertMaterial({ color: 0xb9855a }));
    lid.position.set(0, 2.9, 0);
    last.add(lid);
    this.mergeLid = lid;
  }
  clearLid() {
    if (this.mergeLid) { this.mergeLid.removeFromParent(); this.mergeLid = null; }
  }

  merge() {
    const three = this.carts().slice(0, 3);
    if (three.length < 3) { this.clearLid(); return; }
    this.clearLid();
    const at = this.train.indexOf(three[0]);
    const off = three[1].off;
    three.forEach((t) => t.g.removeFromParent());
    this.train.splice(at, 3);
    const ids = three.map((t) => t.ids[0]);
    this.attach(TRUCK, ids, at, off);
    this.trucks++;
    sfx.boost();
    this.toast('盖上盖子、装满箱，变成一辆小货车啦！');
    if (ids[0] === ids[1] && ids[1] === ids[2]) say(`en_yummy_${ids[0]}`); // 纯色：用大冒险已有的台词夸一句
    const list = this.train.filter((t) => t.type === 'truck');
    if (list.length >= TUNE.maxTrucks) this.sendHome(list[0]); // 满 6 辆就开一辆去卸货
    this.goals();
    this.hud();
  }

  // 满 6 辆小货车：最早的那辆开到场边卸货区，把水果卸成一摞木箱堆，不再凭空开走
  sendHome(t) {
    this.train.splice(this.train.indexOf(t), 1);
    sfx.honk();
    const to = Math.atan2(this.dock.z - t.g.position.z, this.dock.x - t.g.position.x);
    this.leaving.push({ g: t.g, loads: t.loads, ids: [...t.ids], a: -t.g.rotation.y, to, t: 0, dock: true, unloaded: false });
  }

  hitTail() {
    this.inv = TUNE.safe;
    this.bump = this.time;
    const last = this.train[this.train.length - 1];
    if (!last) { sfx.pop(); return; }
    const wasTruck = last.type === 'truck';
    if (!this.dropOne()) { sfx.pop(); return; }
    sfx.bonk();
    if (wasTruck) {
      this.left = Math.max(1, this.left - 1.5); // 撞上大货车：掉一箱，还耽误一点时间
      this.toast('追尾啦！掉了一箱水果，还耽误了 1 秒多！');
    } else {
      this.toast('追尾啦！拖斗里掉了一箱水果，开回去捡回来！');
    }
    this.hud();
  }

  // 轨迹上离车头 off 远的那个点
  back(off, out) {
    const s = this.run - off;
    const t = this.trail;
    let lo = 0;
    let hi = t.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (t[mid].s <= s) lo = mid; else hi = mid; }
    const a = t[lo];
    const b = t[hi];
    const k = b.s > a.s ? clamp((s - a.s) / (b.s - a.s), 0, 1) : 0;
    out.x = a.x + (b.x - a.x) * k;
    out.z = a.z + (b.z - a.z) * k;
    return out;
  }

  /* ---------- 方向 ---------- */
  // 想去的方向；没有手指就返回 null，保持现在的方向
  want() {
    const h = this.head;
    if (this.keys.size) {
      const x = (this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('ArrowLeft') ? 1 : 0);
      const y = (this.keys.has('ArrowDown') ? 1 : 0) - (this.keys.has('ArrowUp') ? 1 : 0);
      return x || y ? Math.atan2(y, x) - this.yaw : null;
    }
    const p = this.pointers.get(this.finger);
    if (!p) { this.hold = false; return null; }
    this.ray.setFromCamera({ x: (p.x / window.innerWidth) * 2 - 1, y: 1 - (p.y / window.innerHeight) * 2 }, this.camera);
    if (!this.ray.ray.intersectPlane(this.plane, this.spot)) return null;
    const dx = this.spot.x - h.x;
    const dz = this.spot.z - h.z;
    const d = Math.hypot(dx, dz);
    // 手指就在车头上：先保持方向，等离远一点再跟，免得左右乱抖
    if (d < TUNE.near) this.hold = true;
    else if (d > TUNE.near * 1.7) this.hold = false;
    return this.hold ? null : Math.atan2(dz, dx);
  }

  steer(dt) {
    const h = this.head;
    const to = this.want();
    let spin = 0;
    if (to !== null) {
      const d = wrap(to - h.a);
      if (Math.abs(d) < 2.6) this.side = Math.sign(d) || 1; // 目标在正后方时认准一边转，不来回摆
      spin = Math.abs(d) < 2.6 ? clamp(d * 4.5, -TUNE.turn, TUNE.turn) : this.side * TUNE.turn;
    }
    this.spin += (spin - this.spin) * (1 - Math.exp(-dt * TUNE.turnSoft));
    h.a = wrap(h.a + this.spin * dt);
  }

  // 碰到护栏：不往外冲，车头顺着栏杆转过去接着开
  fence(dt) {
    const h = this.head;
    const mx = this.X - 1.7;
    const mz = this.Z - 1.7;
    const ox = Math.abs(h.x) >= mx && Math.cos(h.a) * h.x > 0;
    const oz = Math.abs(h.z) >= mz && Math.sin(h.a) * h.z > 0;
    h.x = clamp(h.x, -mx, mx);
    h.z = clamp(h.z, -mz, mz);
    if (!ox && !oz) return false;
    let to;
    if (ox) {
      const s = Math.abs(h.z) > mz - 1 ? -Math.sign(h.z) : Math.sign(Math.sin(h.a)) || 1; // 在角落里就往场地里面拐
      to = Math.atan2(s, 0);
    } else {
      const s = Math.abs(h.x) > mx - 1 ? -Math.sign(h.x) : Math.sign(Math.cos(h.a)) || 1;
      to = Math.atan2(0, s);
    }
    const d = wrap(to - h.a);
    h.a = wrap(h.a + clamp(d, -7 * dt, 7 * dt));
    this.spin = 0;
    return true;
  }

  /* ---------- 规则：每一小步 ---------- */
  step(dt) {
    this.time += dt;
    if (this.phase === 'count') {
      this.count -= dt;
      const n = Math.ceil(this.count - 0.6);
      if (n !== this.beeped) {
        if (n > 0) sfx.pop(); else sfx.honk();
        this.beeped = n;
        this.big(n > 0 ? String(n) : '出发！', n <= 0);
      }
      if (this.count <= 0) this.ui('run');
      this.pose(dt);
      return;
    }
    if (this.phase !== 'run') { this.pose(dt); return; }

    const h = this.head;
    this.steer(dt);
    const x0 = h.x;
    const z0 = h.z;
    h.x += Math.cos(h.a) * TUNE.speed * dt;
    h.z += Math.sin(h.a) * TUNE.speed * dt;
    const bumped = this.fence(dt);
    if (bumped && !this.inv && this.dropOne({ x: clamp(h.x, 2 - this.X, this.X - 2), z: clamp(h.z, 2 - this.Z, this.Z - 2) })) {
      this.inv = TUNE.safe;
      this.bump = this.time;
      sfx.bonk();
      this.toast('哎呀！撞到护栏，掉了一箱水果，快开回去捡！');
    }
    const moved = Math.hypot(h.x - x0, h.z - z0);
    this.run += moved;
    // 最后一点一直跟着车头，每走 0.12 米留下一个脚印
    const n = this.trail.length;
    Object.assign(this.trail[n - 1], { x: h.x, z: h.z, s: this.run });
    if (this.run - this.trail[n - 2].s > 0.12) this.trail.push({ x: h.x, z: h.z, s: this.run });
    if (this.trail.length > 1400) this.trail.splice(0, 500);
    this.rig.roll(moved / this.k);

    if (this.merging > 0 && (this.merging -= dt) <= 0) {
      this.merging = 0;
      this.merge();
      if (this.carts().length >= 3) this.merging = 0.45;
    }
    this.pose(dt);

    // 吃东西
    const nose = this.len / 2 - this.base / 2;
    const ex = h.x + Math.cos(h.a) * nose * 0.5;
    const ez = h.z + Math.sin(h.a) * nose * 0.5;
    for (const i of [...this.items]) {
      if (this.time - i.born < i.wait) continue;
      if (Math.hypot(i.x - ex, i.z - ez) < TUNE.reach) this.eat(i);
    }
    this.starIn -= dt;
    if (this.starIn <= 0 && this.starsOut < TUNE.stars) { this.addStar(); this.starIn = TUNE.starEvery; }

    // 碰到自己的车尾：紧挨车头的、刚挂上或刚合体的都不算；一直挨着也只算一次
    this.inv = Math.max(0, this.inv - dt);
    const touch = this.train.some((t) => this.hits(t, h.x + Math.cos(h.a) * nose, h.z + Math.sin(h.a) * nose));
    if (touch && !this.touching && !this.inv) this.hitTail();
    this.touching = touch;

    this.left -= dt;
    const sec = Math.max(0, Math.ceil(this.left));
    if (sec !== this.shown) {
      if (sec <= 5 && sec > 0) sfx.beep();
      this.hud();
    }
    if (this.left <= 0) this.finish();
  }

  hits(t, x, z) {
    if (t.off < 9 || this.time - t.born < 0.9) return false;
    const half = t.type === 'truck' ? 1.9 : 0.5;
    const c = Math.cos(t.g.rotation.y);
    const s = -Math.sin(t.g.rotation.y);
    const dx = x - t.g.position.x;
    const dz = z - t.g.position.z;
    const along = clamp(dx * c + dz * s, -half, half);
    return Math.hypot(dx - c * along, dz - s * along) < 1.5;
  }

  finish() {
    // 正要合体的三节也算上
    while (this.carts().length >= 3) this.merge();
    this.merging = 0;
    const fruit = this.total();
    const { id } = VEHICLES[this.carIdx];
    const gain = Math.min(TUNE.maxStars, TUNE.baseStars + this.stars + this.trucks);
    this.gain = gain;
    this.letGo();
    this.ui('done');
    sfx.badge();
    // 同一辆车完整玩满 3 局，才算出车一次
    const rounds = (account.fruitRuns[id] || 0) + 1;
    if (rounds >= TUNE.tripRounds) delete account.fruitRuns[id];
    else account.fruitRuns[id] = rounds;
    addStars(gain);
    const bad = rounds >= TUNE.tripRounds ? recordTrip(id, this.rig.partIds) : null;
    const broken = brokenParts(id);
    const stuck = !canDrive(id);
    $('#fruitCare').hidden = !broken.length;
    $('#fruitCare span').textContent = `🔧 ${broken.map((p) => PARTS[p].name).join('、')}坏了，${stuck ? '修好才能再出门' : '还能跑，记得早点修'}`;
    if (bad) say(stuck ? 'fix_big' : 'fix_small');
    $('#fruitSumFruit').textContent = String(fruit);
    $('#fruitSumTruck').textContent = String(this.trucks);
    $('#fruitSumStar').textContent = String(gain);
    const o = activeOrder();
    if (o?.shop === 'fruit' && o.stage === 'gather') {
      $('#fruitQuiz').hidden = true; // 有供货单时不再弹结算算术题，改在装卸与送货里用知识
      $('#fruitHome').textContent = orderProgress().done ? '📦 回小镇装车' : '回小镇';
    } else {
      $('#fruitHome').textContent = '回小镇';
      this.showQuiz();
    }
    this.hud();
  }

  // 水果结算顺口算一算：这一局收得最多的两种水果，加起来一共几个？答对多给 1 颗星
  showQuiz() {
    const top = Object.entries(this.picked || {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 2);
    const [pa, pb] = top.length === 2 ? top : [['apple', 5], ['banana', 3]];
    const a = pa[1], b = pb[1];
    const ans = a + b;
    const fa = FRUITS[pa[0]], fb = FRUITS[pb[0]];
    $('#fruitQuizQ').textContent = `${a} 个${fa.icon}${fa.zh} + ${b} 个${fb.icon}${fb.zh}，一共几个？`;
    const opts = [ans, ans + 1, ans > 1 ? ans - 1 : ans + 2].filter((v, i, l) => l.indexOf(v) === i).sort(() => Math.random() - 0.5);
    $('#fruitQuizCards').replaceChildren(...opts.map((n) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.dataset.n = String(n);
      el.textContent = String(n);
      return el;
    }));
    this.quizAns = ans;
    this.quizDone = false;
    $('#fruitQuiz').hidden = false;
    say('fruit_quiz_ask');
  }

  answerQuiz(n, b) {
    if (n === this.quizAns) {
      this.quizDone = true;
      b.classList.add('right');
      [...$('#fruitQuizCards').children].forEach((el) => { el.disabled = true; });
      addStars(1);
      this.gain++;
      $('#fruitSumStar').textContent = String(this.gain);
      sfx.ding();
      say('fruit_quiz_ok');
    } else {
      b.disabled = true;
      b.classList.add('no');
      sfx.nope();
      say('fruit_quiz_no');
    }
  }

  hud() {
    this.shown = Math.max(0, Math.ceil(this.left));
    $('#fruitCount').textContent = String(this.total());
    $('#fruitStars').textContent = String(this.stars);
    $('#fruitTime').textContent = String(this.shown);
    $('#fruitDelivered').textContent = String(this.delivered || 0);
    const o = activeOrder();
    const ord = $('#fruitOrder');
    const show = !!(o && o.shop === 'fruit' && o.stage === 'gather');
    ord.hidden = !show;
    if (show) {
      const p = orderProgress();
      ord.textContent = `📋 水果店 ${p.got}/${p.total}`;
    }
    $('.frTime').classList.toggle('hurry', this.phase === 'run' && this.shown <= 10);
  }
  beat(sel) {
    const el = $(sel).parentNode;
    el.classList.remove('beat');
    void el.offsetWidth; // 让动画从头再来
    el.classList.add('beat');
  }

  /* ---------- 摆好每一节 ---------- */
  chord(g, front, rear, center) {
    const a = this.back(front, this.pa || (this.pa = {}));
    const b = this.back(rear, this.pb || (this.pb = {}));
    g.rotation.y = -Math.atan2(a.z - b.z, a.x - b.x);
    if (center === null) g.position.set((a.x + b.x) / 2, 0, (a.z + b.z) / 2);
    else { const c = this.back(center, this.pc || (this.pc = {})); g.position.set(c.x, 0, c.z); }
  }

  pose(dt) {
    if (this.head) {
      this.chord(this.car, 0, this.base, null);
      const hit = Math.max(0, 1 - (this.time - this.bump) / 0.5);
      this.car.position.y = Math.abs(Math.sin(hit * 9)) * 0.35 * hit;
      this.rig.wheels.forEach((w) => { if (w.x > 0.5) w.steer.rotation.y = -this.spin * 0.22; });
      const ease = 1 - Math.exp(-dt * 5);
      for (const t of this.train) {
        t.off += (t.goal - t.off) * ease;
        if (t.type === 'truck') this.chord(t.g, t.off - 1.4, t.off + 1.4, null);
        else this.chord(t.g, t.off - 1.8, t.off, t.off);
        const p = pop((this.time - t.born) / 0.9);
        t.g.scale.set(1 / Math.sqrt(Math.max(p, 0.3)), Math.max(p, 0.05), 1 / Math.sqrt(Math.max(p, 0.3)));
        for (const f of t.loads) f.rotation.y = this.yaw - t.g.rotation.y;
      }
      if (this.mergeLid) { // 盖子从高处往下盖，盖严实了才合体
        const k = Math.max(0, Math.min(1, this.merging / 0.45));
        this.mergeLid.position.y = 1.25 + 1.65 * k;
        this.mergeLid.scale.setScalar(0.72 + 0.28 * (1 - k));
      }
    }
    for (let i = this.leaving.length - 1; i >= 0; i--) {
      const l = this.leaving[i];
      l.t += dt;
      if (l.dock) {
        const p = l.g.position;
        const dx = this.dock.x - p.x, dz = this.dock.z - p.z;
        const d = Math.hypot(dx, dz);
        if (!l.unloaded && d > 1.2) {
          const want = Math.atan2(dz, dx);
          l.a = wrap(l.a + clamp(wrap(want - l.a), -4 * dt, 4 * dt));
          p.x += Math.cos(l.a) * Math.min(11 * dt, d);
          p.z += Math.sin(l.a) * Math.min(11 * dt, d);
          l.g.rotation.y = -l.a;
        } else if (!l.unloaded) {
          l.unloaded = true;
          l.ids.forEach((id, k) => {
            const crate = crateModel(id);
            const n = this.delivered + k; // 接着之前卸下的箱子往上摞：每运回 3 箱就高一层
            const col = n % 3, layer = Math.floor(n / 3);
            crate.position.set(this.dock.x + (col - 1) * 1.45, layer * 1.05, this.dock.z);
            this.scene.add(crate);
          });
          this.delivered += l.ids.length;
          this.hud();
          this.toast(`运回 ${l.ids.length} 箱水果！场边堆起来啦！`);
          l.g.visible = false;
        }
        if (l.t > 8) { l.g.removeFromParent(); this.leaving.splice(i, 1); }
        continue;
      }
      l.a = wrap(l.a + clamp(wrap(l.to - l.a), -3 * dt, 3 * dt));
      const p = l.g.position;
      p.x += Math.cos(l.a) * 9 * dt;
      p.z += Math.sin(l.a) * 9 * dt;
      const out = Math.max(Math.abs(p.z) - this.Z, Math.abs(p.x) - this.X); // 正好在护栏上方时跳得最高
      p.y = Math.max(0, 2.6 - (out - 0.4) ** 2 * 0.28);
      l.g.rotation.y = -l.a;
      l.g.scale.setScalar(clamp(1 - (out - 3) / 4, 0.01, 1));
      for (const f of l.loads) f.rotation.y = this.yaw + l.a;
      if (out > 7 || l.t > 9) { l.g.removeFromParent(); this.leaving.splice(i, 1); }
    }
    let n = 0;
    for (const i of this.items) {
      const k = Math.max(0.01, pop((this.time - i.born) / 0.8));
      const sway = Math.sin(this.time * 2.4 + i.x);
      if (i.type === 'star') { i.m.quaternion.copy(this.camera.quaternion); i.m.position.y = 2 + sway * 0.15; i.m.scale.setScalar(k * (1 + sway * 0.05)); } else { i.m.rotation.y = this.yaw + sway * 0.16; i.m.position.y = 0.1 + Math.abs(sway) * 0.12; i.m.scale.setScalar(k); }
      this.mt ||= new THREE.Matrix4();
      this.blobs.setMatrixAt(n++, this.mt.makeScale(k, 1, k).setPosition(i.x, 0.03, i.z));
    }
    this.blobs.count = n;
    this.blobs.instanceMatrix.needsUpdate = true;
  }

  /* ---------- 画面 ---------- */
  // 退到刚好装下整块场地；竖屏时镜头转 90 度，场地的长边还是顺着屏幕
  resize() {
    if (!this.field) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, [1.5, 1.2, 1][this.level]));
    this.renderer.setSize(w, h, false);
    const cam = this.camera;
    cam.clearViewOffset();
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    this.yaw = h > w ? Math.PI / 2 : 0;
    const top = this.phase === 'pick' ? 90 : $('#fruitTop').getBoundingClientRect().bottom + 4;
    const pitch = h > w ? 1.13 : 1.02;
    const dir = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(this.yaw) * Math.cos(pitch));
    const v = new THREE.Vector3();
    let x0; let x1; let y0; let y1;
    for (let d = 14; d < 170; d *= 1.015) {
      cam.position.copy(dir).multiplyScalar(d);
      cam.lookAt(0, 0, 0);
      cam.updateMatrixWorld();
      x0 = y0 = 1e9; x1 = y1 = -1e9;
      for (let c = 0; c < 8; c++) {
        v.set((c & 1 ? 1 : -1) * (this.X + 0.75), c & 4 ? 1.4 : 0, (c & 2 ? 1 : -1) * (this.Z + 0.75)).project(cam);
        const x = ((v.x + 1) / 2) * w;
        const y = ((1 - v.y) / 2) * h;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
      if (x1 - x0 <= w - 8 && y1 - y0 <= h - top - 6) break;
    }
    // 把场地挪到倒计时下面的正中间
    cam.setViewOffset(w, h, (x0 + x1) / 2 - w / 2, (y0 + y1) / 2 - (top + h - 6) / 2, w, h);
    cam.updateMatrixWorld();
    if (this.head) this.pose(0);
  }

  // 平板跑不动时自动省一点：先降清晰度，再隔一帧才更新影子
  watch() {
    const t = performance.now();
    const ms = t - (this.lastT || t);
    this.lastT = t;
    if (ms > 250) return;
    this.slow = clamp(this.slow + (ms > 27 ? ms : -ms * 1.5), 0, 3000);
    if (this.slow < 2000 || this.level >= 2) return;
    this.level++;
    this.slow = 0;
    this.resize();
  }

  frame(dt) {
    if (!this.field) return;
    if (this.waitBack && !document.hidden) this.resume();
    if (!this.paused) { this.step(dt); this.watch(); }
    const map = this.renderer.shadowMap;
    this.odd = !this.odd;
    map.autoUpdate = this.level < 2;
    if (this.level >= 2 && this.odd) map.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
  }
}

/* ---------- 出任务：天气大冒险，还是水果大收集 ---------- */
// 不识字也能选：左边是台风天的车，右边是装满水果的小货车
function truckPhoto(renderer) {
  const sc = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.3);
  sun.position.set(-3, 8, 5);
  sc.add(new THREE.HemisphereLight(0xffffff, 0xdfe6ff, 1.9), sun);
  const ids = ['apple', 'banana', 'grape'];
  const t = truckModel(ids);
  t.rotation.y = -0.5;
  ids.forEach((id, i) => { const f = placeFruit(id, 1.35); f.position.set(...truckSpot(i)); f.rotation.y = 0.5; t.add(f); });
  sc.add(t);
  const cam = new THREE.PerspectiveCamera(28, 1.5, 0.5, 60);
  cam.position.set(0, 6.4, 8.4);
  cam.lookAt(-0.1, 1.15, 0);
  return snapshot(renderer, sc, cam, 360, 240);
}

const starTag = (n) => `<svg class="taskNo" viewBox="0 0 64 64" aria-hidden="true"><path d="M32 5l8.5 17.2 19 2.8-13.7 13.4 3.2 18.9L32 48.4 15 57.3l3.2-18.9L4.5 25l19-2.8z" fill="#ffd84d" stroke="#17161d" stroke-width="4.5" stroke-linejoin="round"/><text x="32" y="43" text-anchor="middle" font-size="25" font-weight="900" fill="#17161d" font-family="Arial Black, Arial, sans-serif">${n}</text></svg>`;

export function askTask({ renderer, photos, onAdventure, onFruit, onRace, onOrders, onMake10, onSea, onFarm }) {
  if (!$('#taskPick')) {
    document.body.insertAdjacentHTML('beforeend', `
<div id="taskPick" class="frMask" hidden><div class="frBox taskBox">
  <button id="taskClose" type="button" aria-label="关闭">×</button>
  <h2>出任务</h2>
  <div class="taskRow">
    <button id="taskAdv" class="taskCard" type="button"><img class="taskArt" src="art/task-adv.jpg" alt=""><b class="taskName">大冒险</b>${starTag(1)}</button>
    <button id="taskFruit" class="taskCard" type="button"><img class="taskArt" src="art/task-fruit.jpg" alt=""><b class="taskName">抓水果</b>${starTag(2)}</button>
    <button id="taskRace" class="taskCard" type="button"><img class="taskArt" src="art/task-race.jpg" alt=""><b class="taskName">赛车</b>${starTag(3)}</button>
    <button id="taskOrders" class="taskCard" type="button"><div class="taskEmoji">📋</div><b class="taskName">店铺委托</b>${starTag(4)}</button>
    <button id="taskMake10" class="taskCard" type="button"><img class="taskArt" src="art/task-make10.jpg" alt=""><b class="taskName">凑十乐</b>${starTag(5)}</button>
    <button id="taskSea" class="taskCard" type="button"><img class="taskArt" src="art/task-sea.jpg" alt=""><b class="taskName">赶海小推车</b>${starTag(6)}</button>
    <button id="taskFarm" class="taskCard" type="button"><img class="taskArt" src="farm/art/cow.png" alt="" style="object-fit:contain;background:#dff0c8"><b class="taskName">阳光农场</b>${starTag(7)}</button>
  </div>
</div></div>`);
    $('#taskClose').onclick = () => { sfx.pop(); $('#taskPick').hidden = true; };
  }
  $('#taskAdv').onclick = () => { sfx.ding(); $('#taskPick').hidden = true; onAdventure(); };
  $('#taskFruit').onclick = () => { sfx.ding(); $('#taskPick').hidden = true; onFruit(); };
  $('#taskRace').onclick = () => { sfx.ding(); $('#taskPick').hidden = true; onRace?.(); };
  $('#taskOrders').onclick = () => { sfx.ding(); $('#taskPick').hidden = true; (onOrders || onFruit)?.(); };
  $('#taskMake10').onclick = () => { sfx.ding(); $('#taskPick').hidden = true; (onMake10 || onFruit)?.(); };
  $('#taskSea').onclick = () => { sfx.ding(); $('#taskPick').hidden = true; (onSea || onFruit)?.(); };
  $('#taskFarm').onclick = () => { sfx.ding(); $('#taskPick').hidden = true; (onFarm || onFruit)?.(); };
  $('#taskPick').hidden = false;
}
