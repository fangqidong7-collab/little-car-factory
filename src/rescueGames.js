// 五个现场小游戏。每个都有 scene、photo（来电图片的镜头）、view（现场镜头）、start()、update(dt)，
// 以及需要时的 down / move / up / command / hint。r 是 Rescue，工具都在它身上。
import * as THREE from 'three';
import { PAL } from './kit.js';
import { model, buildRoadScene, laneAt } from './road.js';
import { fullHouse, HOUSES } from './siteProps.js';
import { makeTrafficCar } from './traffic.js';
import { talk, sfx } from './audio.js';
import {
  place, flat, tree, road, zebra, curveRoad, curveDashes, animal, flame, bandageRoll, bandageWrap, stretcher, rearDoors,
  roadSign, hospital, garage, slide, bike, paddle, pond,
} from './rescueProps.js';
import { EXTRA } from './rescueExtra.js';
import { SERVICE } from './rescueService.js';
import { HEAVY } from './rescueHeavy.js';

const { lerp, clamp, smoothstep } = THREE.MathUtils;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ease = (dt, k) => 1 - Math.exp(-dt * k);
const hop = (m, t, h = 0.35, f = 8) => { m.position.y = Math.abs(Math.sin(t * f)) * h; };
const toward = (a, b, step) => a + clamp(b - a, -step, step);

/* ================= 1. 消防车：按住对准，喷水灭火 ================= */
// 小火苗站在门窗和屋顶边上：[x, y, 大小]
const FIRES = {
  cabin: [[1.2, 1.35, 1], [-1.35, 0.35, 0.95], [0.2, 3.5, 1.05]],
  bakery: [[1.5, 1.35, 1], [-1.4, 0.35, 1], [-0.4, 3.6, 1.05], [2.7, 3.0, 0.8]],
  school: [[-2.4, 1.35, 1], [0, 0.35, 0.95], [2.4, 1.35, 1], [-0.8, 3.8, 1]],
  tower: [[-1.2, 3.3, 0.9], [1.2, 3.3, 0.9], [-1.2, 0.35, 1], [1.3, 0.9, 0.85]],
  castle: [[0, 2.6, 0.95], [0, 0.35, 0.95], [1.5, 3.9, 0.85]],
};
const DROPS = 64;
class Fire {
  constructor(r, call) {
    this.r = r;
    const s = (this.scene = place());
    const { d } = HOUSES[call.house];
    this.K = 1.3;
    this.at = V(5.2, 0, -3.5);
    const home = fullHouse(call.house, call.roof);
    home.scale.setScalar(this.K);
    home.position.copy(this.at);
    this.home = home;
    this.wall = this.at.z + (d / 2 + 0.75) * this.K; // 火苗所在的竖直面
    s.add(home, road(-70, 70, 3.4, 7), flat(9, 5, 0xead6ab, 5.2, -0.05, -0.6));
    s.add(tree('tree', 8, -12, -12), tree('poplar', 10, 15, -12), tree('pine', 8, -19, -15), tree('willow', 8, 21, -10), tree('tree', 7, -4, -15));
    this.fires = FIRES[call.house].map(([x, y, k], i) => {
      const m = flame();
      m.position.set(this.at.x + x * this.K, y * this.K, this.wall);
      s.add(m);
      return { m, k: k * 1.12, hp: 1, i, show: 1 };
    });
    this.pals = [call.who, call.who === 'bunny' ? 'duckling' : 'bunny'].map((kind, i) => { const m = animal(kind); m.position.set(12.4 + i * 1.7, 0, 0.4 + i * 0.5); m.rotation.y = -0.5; s.add(m); return m; });
    // 水柱：一颗颗水珠连成一条弧线
    const drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.26, 1), new THREE.MeshBasicMaterial(), DROPS);
    for (let i = 0; i < DROPS; i++) drops.setColorAt(i, new THREE.Color(i % 3 ? 0x58bdf2 : 0xc9efff));
    drops.frustumCulled = false;
    drops.visible = false;
    s.add(drops);
    this.drops = drops;
    this.o = new THREE.Object3D();
    this.photo = { eye: [8.5, 5.5, 22], look: [5.6, 3.8, -3] };
    this.view = { look: [-0.2, 3.7, -1], off: [-0.5, 3.2, 27] };
    this.n = 0;
    this.aim = null;
    this.head = V(5, 3, this.wall);
    this.left = 0;
  }
  start() {
    const c = (this.car = this.r.take('fire', 8.2));
    Object.assign(c, { x: -36, z: 2.6 });
    const gun = model((b) => { b.cyl('x', 0.2, 1.1, PAL.red, 0.3, 0, 0, { r1: 0.14, ink: 0.03 }); b.cyl('x', 0.22, 0.2, PAL.yellow, 0.9, 0, 0, { ink: 0.025 }); });
    this.tip = c.rig.builders.filter((b) => b.id === 'ladder')[1].group; // 云梯伸出去的那一节
    gun.position.set(5.0, 0.55, 0);
    this.tip.add(gun);
    c.extra.push(gun);
    this.gun = gun;
    this.r.count(this.fires.length);
    this.r.tell('resc_fire', '按住小火苗，喷水！');
  }
  nozzle() { return this.gun.localToWorld(V(1.1, 0, 0)); }
  down(x, y) { this.aim = [x, y]; }
  move(x, y) { if (this.aim) this.aim = [x, y]; }
  up() { this.aim = null; }
  hint() { const f = this.fires.find((q) => q.hp > 0); return f && { kind: 'hold', a: f.m.position.clone().add(V(0, 0.8, 0)) }; }
  update(dt) {
    const { r, car: c } = this;
    c.x = lerp(c.x, -8.6, ease(dt, 2.2));
    const here = c.x > -9.4;
    c.q = lerp(c.q, here && r.phase === 'play' ? 0.42 : r.phase === 'play' ? 0.06 : 0.02, ease(dt, 2.4));
    if (!here) r.siren(dt);
    r.pose(c, dt);
    // 瞄准：手指点到的地方，火苗附近会自动吸一下
    const on = !!this.aim && here && c.q > 0.25 && r.phase === 'play';
    if (on) {
      const p = r.spot(this.aim[0], this.aim[1], 'z', this.wall);
      p.set(clamp(p.x, -3, 12), clamp(p.y, 0.2, 10), this.wall);
      const near = this.fires.filter((f) => f.hp > 0).map((f) => ({ f, d: Math.hypot(f.m.position.x - p.x, f.m.position.y + 0.8 - p.y) })).sort((a, b) => a.d - b.d)[0];
      if (near && near.d < 2) p.lerp(near.f.m.position.clone().add(V(0, 0.75, 0)), 0.7);
      this.head.lerp(p, ease(dt, 9));
    }
    this.left = on ? Math.min(1, this.left + dt * 3) : Math.max(0, this.left - dt * 5);
    this.spray(dt);
    for (const f of this.fires) {
      if (f.hp > 0 && this.left > 0.9 && Math.hypot(f.m.position.x - this.head.x, f.m.position.y + 0.75 - this.head.y) < 1.5) {
        f.hp = Math.max(0, f.hp - dt / 1.7);
        if (Math.random() < dt * 16) r.puff(f.m.position.x, f.m.position.y + 1.2, this.wall + 0.5, 1, 0xffffff, 0.45, 2.6);
        if (f.hp === 0) {
          this.n++;
          sfx.steam();
          r.puff(f.m.position.x, f.m.position.y + 0.7, this.wall + 0.5, 12, 0xffffff, 0.6, 2.8);
          r.counted(this.n);
          if (this.n === this.fires.length) { this.aim = null; r.after(1, () => r.finish('resc_fire_ok', '火全灭啦，大家安全啦！')); }
        }
      }
      f.show = lerp(f.show, f.hp > 0 ? 0.42 + 0.58 * f.hp : 0, ease(dt, 7));
      const k = f.k * f.show;
      f.m.visible = k > 0.03;
      f.m.scale.set(k * (1 + Math.sin(r.time * 9 + f.i) * 0.07), k * (1 + Math.sin(r.time * 11 + f.i * 2) * 0.12), k);
      f.m.rotation.z = Math.sin(r.time * 5 + f.i * 2) * 0.09;
    }
    this.pals.forEach((m, i) => hop(m, r.time + i * 0.3, r.phase === 'play' ? 0.12 : 0.7, r.phase === 'play' ? 6 : 7));
  }
  spray(dt) {
    const { r } = this;
    this.drops.visible = this.left > 0.02;
    if (!this.drops.visible) return;
    const a = this.nozzle();
    const b = this.head;
    const m = a.clone().lerp(b, 0.5);
    m.y = Math.max(a.y, b.y) + 1.5;
    for (let i = 0; i < DROPS; i++) {
      const t = (i / DROPS + r.time * 1.5) % 1;
      const u = 1 - t;
      this.o.position.set(u * u * a.x + 2 * u * t * m.x + t * t * b.x, u * u * a.y + 2 * u * t * m.y + t * t * b.y, u * u * a.z + 2 * u * t * m.z + t * t * b.z);
      const w = 0.1 * t;
      this.o.position.x += Math.sin(i * 7.1) * w * 2;
      this.o.position.y += Math.cos(i * 5.3) * w * 2;
      this.o.scale.setScalar(t > this.left ? 0.001 : 0.62 + t * 0.75);
      this.o.updateMatrix();
      this.drops.setMatrixAt(i, this.o.matrix);
    }
    this.drops.instanceMatrix.needsUpdate = true;
    // 炮口朝着水飞出去的方向
    const w = this.tip.worldToLocal(a.clone().lerp(m, 0.5)).sub(this.gun.position);
    this.gun.rotation.set(0, -Math.atan2(w.z, w.x), Math.atan2(w.y, Math.hypot(w.x, w.z)), 'YZX');
    if (this.left > 0.9) {
      if (Math.random() < dt * 20) r.puff(b.x, b.y, b.z + 0.4, 1, 0x9fdcf7, 0.6);
      if ((this.beat = (this.beat || 0) - dt) < 0) { this.beat = 0.13; sfx.splash(); }
    }
  }
}

/* ================= 2. 救护车：开后门、包绷带、上担架、跟着红十字走 ================= */
class Ambulance {
  constructor(r, call) {
    this.r = r;
    this.call = call;
    const s = (this.scene = place());
    s.add(road(-70, 34, 0, 6.6));
    s.add(tree('tree', 8, -14, -12), tree('willow', 8, 8, -12), tree('pine', 8, -20, -9), tree('poplar', 9, 1, -14));
    const prop = { slide, bike, tree: () => tree('tree', 7, 0, 0), pond }[call.place]();
    prop.position.set(...{ slide: [-12, 0, 0.5], bike: [-9.2, 0, 1.6], tree: [-10.4, 0, -1], pond: [-11.4, 0, -0.6] }[call.place]);
    if (call.place === 'bike') prop.rotation.x = -1.15;
    s.add(prop, flat(12, 7.6, 0xe6d9ae, -8, -0.012, 0));
    // 受伤的小动物坐在担架旁边，等着包脚
    this.pet = new THREE.Group();
    this.pet.add(animal(call.hurt));
    this.pet.position.set(-6.3, 0, 2);
    this.wrap = bandageWrap();
    this.wrap.visible = false;
    this.pet.add(this.wrap);
    this.ouch = model((b) => [[-0.35, 0.5, 0.2], [0.1, 0.75, -0.2], [0.5, 0.45, 0.2]].forEach(([x, y, a]) => b.box(0.09, 0.34, 0.05, 0xf2a23a, x, y, 0.5, { rot: [0, 0, -a * 2], r: 0.03, ink: 0.015, shade: 0 })));
    this.ouch.position.set(0.3, 0.05, 0);
    this.pet.add(this.ouch);
    this.roll = bandageRoll();
    this.roll.position.set(-9.4, 0, 3.4);
    this.bed = new THREE.Group();
    this.bed.add(stretcher());
    this.bed.position.set(-5.2, 0, -1.2);
    s.add(this.pet, this.roll, this.bed);
    this.buildRoute();
    this.photo = { eye: [-5, 4, 13], look: [-7.4, 1.6, 0.6] };
    this.view = { look: [-3.2, 1.9, 0], off: [-6.5, 6, 18] };
    this.step = 'come';
    this.door = this.doorTo = 0;
    this.wrong = 0;
  }
  // 三个岔路口：一边有红十字，一边通往别的地方
  buildRoute() {
    const s = this.scene;
    const forks = [];
    let [x, z] = [34, 0];
    const path = [V(-70, 0, 0), V(0, 0, 0), V(18, 0, 0)];
    const dashes = [];
    const others = ['tree', 'fish', 'ice'].sort(() => Math.random() - 0.5);
    let before = 0;
    for (let i = 0; i < 3; i++) {
      let side = Math.random() < 0.5 ? -1 : 1;
      if (i === 2 && before === side * 2) side = -side; // 不会三次都在同一边
      before += side;
      const arm = (k) => new THREE.CatmullRomCurve3([V(x - 8, 0, z), V(x, 0, z), V(x + 9, 0, z + k * 5), V(x + 20, 0, z + k * 12), V(x + 32, 0, z + k * 14), V(x + 44, 0, z + k * 14)]);
      for (const k of [side, -side]) {
        const pts = arm(k).getSpacedPoints(48);
        s.add(curveRoad(pts, 6.6));
        dashes.push(pts.slice(14));
        const sign = roadSign(k === side ? 'cross' : others[i]);
        sign.position.set(x + 13, 0, z + k * 13.5);
        s.add(sign);
        if (k === side) forks[i] = { x, z, side, sign, open: false };
        else {
          forks[i].other = sign;
          const end = i === 2 ? 'poplar' : ['tree', 'pine'][i];
          [0, 1, 2].forEach((n) => s.add(tree(end, 7, x + 49 + n * 2, z + k * 14 - 4 + n * 4, 0)));
        }
      }
      s.add(tree('tree', 7.5, x + 21, z, 0), tree('pine', 7, x + 27, z + 2.5, 0));
      path.push(V(x, 0, z), V(x + 9, 0, z + side * 5), V(x + 20, 0, z + side * 12), V(x + 32, 0, z + side * 14));
      [x, z] = [x + 44, z + side * 14];
    }
    s.add(road(x - 2, x + 90, z, 6.6));
    path.push(V(x, 0, z), V(x + 16, 0, z), V(x + 40, 0, z));
    dashes.forEach((p) => s.add(curveDashes(p)));
    this.curve = new THREE.CatmullRomCurve3(path);
    this.curve.arcLengthDivisions = 900;
    const N = 900;
    const pts = this.curve.getSpacedPoints(N);
    this.len = this.curve.getLength();
    const where = (q) => { let [bi, bd] = [0, 1e9]; pts.forEach((p, i) => { const d = p.distanceTo(q); if (d < bd) { bd = d; bi = i; } }); return (bi / N) * this.len; };
    forks.forEach((f) => { f.stop = where(V(f.x, 0, f.z)) - 8; });
    this.forks = forks;
    this.park = V(x + 14, 0, z);
    this.begin = where(V(0.4, 0, 0));
    this.end = where(this.park);
    const h = hospital();
    h.position.set(this.park.x - 5, 0, z - 9.5);
    this.doc = animal('dog', 'doctor');
    this.doc.position.set(this.park.x - 2.9, 0, z - 5.4);
    s.add(h, this.doc, flat(16, 5, 0xe6e3da, this.park.x - 5, -0.02, z - 5.5), tree('tree', 8, this.park.x + 7, z - 12), tree('willow', 8, this.park.x - 17, z - 12));
  }
  start() {
    const c = (this.car = this.r.take('ambulance', 6.8));
    Object.assign(c, { x: -44, z: 0, q: 1 });
    this.doors = rearDoors();
    c.rig.root.add(this.doors);
    c.extra.push(this.doors);
    this.ring = this.r.makeRing();
    this.goal = 1.6;
  }
  next(step, id, text) { this.step = step; this.r.tell(id, text); }
  back() { return V(this.car.x - 3.3 * this.car.k, 2, this.car.z); } // 车尾门口
  down(x, y) {
    const { r } = this;
    if (this.step === 'door' && r.near(this.back(), x, y, 0.17)) { this.openDoor(); r.after(0.9, () => this.next('band', 'resc_amb_band', '把绷带拉到它的脚上！')); this.step = 'wait'; }
    else if (this.step === 'band' && r.near(this.roll.position.clone().add(V(0, 0.6, 0)), x, y)) { this.held = this.roll; sfx.pop(); }
    else if (this.step === 'bed' && r.near(this.bed.position.clone().add(V(0, 1.4, 0)), x, y, 0.16)) { this.held = this.bed; sfx.pop(); }
    else if (this.step === 'fork') this.choose(x, y);
    else if (this.step === 'out' && r.near(this.back(), x, y, 0.17)) { this.openDoor(); this.step = 'roll'; this.t = 0; }
  }
  move(x, y) {
    if (!this.held) return;
    const p = this.r.spot(x, y, 'y', 0.6);
    const [a, b] = this.held === this.roll ? [-12, -3] : [-7.5, this.back().x];
    this.to = V(clamp(p.x, a, b), 0, clamp(p.z, -2.5, 4));
    if (this.held === this.roll) { if (this.to.distanceTo(this.pet.position) < 1.9) this.patch(); } else if (this.atDoor()) this.load();
  }
  up() { this.held = null; }
  // 车门比地面高，手指指着车门时担架会落在偏后面的地上，所以前后放宽
  atDoor() { return this.bed.position.x > this.back().x - 2.6 && Math.abs(this.bed.position.z) < 2.7; }
  openDoor() { this.doorTo = 1; sfx.click(); sfx.whoosh(); this.ring.visible = false; }
  patch() {
    this.held = null;
    this.step = 'wait';
    this.roll.visible = this.ouch.visible = false;
    this.wrap.visible = true;
    sfx.ding();
    this.r.puff(this.pet.position.x, 0.8, 2.6, 8, 0xffffff, 0.6);
    this.cheer = 1.2;
    this.r.after(1.2, () => { this.step = 'lie'; this.t = 0; });
  }
  load() { this.held = null; this.step = 'load'; this.t = 0; this.from = this.bed.position.clone(); sfx.whoosh(); }
  choose(x, y) {
    const f = this.forks[this.no];
    const d = (s) => { const [a, b] = this.r.screen(s.position.clone().add(V(0, 4, 0))); return Math.hypot(a - x, (b - y) * 0.6); };
    if (d(f.sign) <= d(f.other)) {
      sfx.ding();
      f.open = true;
      this.step = 'drive';
      this.wrong = 0;
      this.ring.visible = false;
      this.r.tell('resc_amb_right', '对啦，往这边走！');
      return;
    }
    this.wrong++;
    this.shake = 0.6;
    sfx.nope();
    this.r.tell('resc_amb_wrong', '找一找红十字！');
  }
  hint() {
    const g = { door: () => ({ kind: 'tap', a: this.back() }), out: () => ({ kind: 'tap', a: this.back() }), band: () => ({ kind: 'swipe', a: this.roll.position.clone().add(V(0, 0.5, 0)), b: this.pet.position.clone().add(V(0.3, 0.3, 0)) }), bed: () => ({ kind: 'swipe', a: this.bed.position.clone().add(V(0, 1.2, 0)), b: this.back() }), fork: () => ({ kind: 'tap', a: this.forks[this.no].sign.position.clone().add(V(0, 4.6, 0)) }) }[this.step];
    return g && g();
  }
  // 躺在担架上：头朝左、脸朝镜头
  lay(k) {
    this.pet.position.set(lerp(-6.3, this.bed.position.x + 1, k), Math.sin(k * Math.PI) * 1.4 + 1.55 * k, lerp(2, this.bed.position.z + 0.1, k));
    this.pet.rotation.z = (Math.PI / 2) * k;
  }
  drive(dt) {
    const { car: c } = this;
    const f = this.forks[this.no];
    const stop = f ? (f.open ? Infinity : f.stop) : this.end;
    const want = Math.min(15, Math.max(0, (Math.min(stop, this.end) - this.s) * 1.3));
    this.v = lerp(this.v, want, ease(dt, 3));
    this.s = Math.min(this.s + this.v * dt, this.end);
    const u = clamp(this.s / this.len, 0, 1);
    const p = this.curve.getPointAt(u);
    const q = this.curve.getTangentAt(u);
    Object.assign(c, { x: p.x, z: p.z, yaw: Math.atan2(-q.z, q.x) });
    if (f && f.open && this.s > f.stop + 24) this.no++;
    if (f && !f.open && f.stop - this.s < 0.6 && this.step === 'drive') this.next('fork', 'resc_amb_fork', '红十字在哪边？点一点！');
    if (!f && this.end - this.s < 0.4 && this.step === 'drive') {
      c.yaw = 0;
      this.r.view = { look: [this.park.x - 4.2, 2.6, this.park.z - 3], off: [-5, 6.5, 21] };
      this.step = 'wait';
      this.r.after(1.4, () => this.next('out', 'resc_amb_out', '医院到啦！点一点后门！'));
      return;
    }
    const w = this.step === 'fork' ? 0.35 : 1; // 看路口时镜头朝正前方，两块牌子都看得见
    this.face = lerp(this.face, c.yaw * w, ease(dt, 2.4));
    const [fx, fz] = [Math.cos(this.face), -Math.sin(this.face)];
    this.r.view = { look: [c.x + fx * 9, 2.2, c.z + fz * 9], off: [-fx * 25, 9, -fz * 25], fov: 46, speed: 6 };
  }
  update(dt) {
    const { r, car: c } = this;
    this.t = (this.t || 0) + dt;
    this.door = lerp(this.door, this.doorTo, ease(dt, 5));
    this.doors.userData.open(this.door);
    if (this.step === 'come') {
      c.x = lerp(c.x, this.goal, ease(dt, 2));
      r.siren(dt);
      if (c.x > this.goal - 0.3) this.next('door', 'resc_amb_door', '点一点后门，打开它！');
    }
    c.q = lerp(c.q, ['come', 'drive', 'fork'].includes(this.step) ? 1 : 0, ease(dt, 3));
    this.ring.visible = this.step === 'door' || this.step === 'out' || (this.step === 'fork' && this.wrong >= 2);
    if (this.ring.visible) { this.ring.position.copy(this.step === 'fork' ? this.forks[this.no].sign.position.clone().add(V(0, 5, 0)) : this.back()); this.ring.userData.k = this.step === 'fork' ? 2.4 : 1.3; }
    r.pulse(this.ring);
    if (this.held && this.to) this.held.position.lerp(this.to, ease(dt, 14));
    if (this.held === this.bed && this.step === 'bed') { this.lay(1); if (this.atDoor()) this.load(); }
    this.cheer = Math.max(0, (this.cheer || 0) - dt);
    if (['come', 'door', 'band', 'wait'].includes(this.step) && this.pet.rotation.z === 0) this.pet.position.y = this.cheer ? Math.abs(Math.sin(this.t * 9)) * 0.4 : 0;
    this.ouch.scale.setScalar(1 + Math.sin(r.time * 6) * 0.12);
    if (this.step === 'lie') { this.lay(smoothstep(this.t, 0, 0.8)); if (this.t > 0.9) this.next('bed', 'resc_amb_bed', '把担架拉到车里来！'); }
    if (this.step === 'load') {
      const k = smoothstep(this.t, 0, 1.1);
      this.bed.position.set(lerp(this.from.x, c.x - 1.4, k), Math.sin(Math.min(1, k * 1.6) * Math.PI * 0.5) * 0.5, lerp(this.from.z, 0, Math.min(1, k * 2)));
      this.bed.scale.setScalar(1 - 0.22 * k);
      this.lay(1);
      this.pet.position.y += this.bed.position.y;
      this.pet.scale.setScalar(1 - 0.3 * k);
      if (this.t > 1.2) { this.doorTo = 0; this.bed.visible = this.pet.visible = false; sfx.click(); this.step = 'shut'; this.t = 0; }
    }
    if (this.step === 'shut' && this.t > 0.9) {
      this.door = 0;
      Object.assign(this, { s: this.begin + (c.x - 0.4), v: 0, no: 0, face: 0 });
      this.next('drive', 'resc_amb_drive', '跟着红十字，去医院！');
    }
    if (this.step === 'drive' || this.step === 'fork') { this.drive(dt); r.siren(dt); }
    if (this.shake > 0) { this.shake -= dt; const f = this.forks[this.no]; f.other.position.x = f.x + 13 + Math.sin(this.shake * 40) * 0.4 * Math.max(0, this.shake); }
    if (this.step === 'roll') this.deliver(dt);
    hop(this.doc, r.time, r.phase === 'play' ? 0.1 : 0.6, 6);
    r.pose(c, dt);
  }
  // 门开了，担架自己滚下来，到医生身边
  deliver() {
    const { t, car: c } = this;
    this.bed.visible = this.pet.visible = true;
    const a = smoothstep(t, 0.4, 1.5);
    const b = smoothstep(t, 1.5, 3);
    this.bed.position.set(lerp(c.x - 1.6, c.x - 6.2, a), 0.5 * (1 - a), lerp(c.z, c.z - 4.8, b));
    this.bed.scale.setScalar(lerp(0.78, 1, a));
    this.lay(1);
    this.pet.position.y += this.bed.position.y;
    this.pet.scale.setScalar(lerp(0.7, 1, a));
    if (t > 3.2 && !this.over) { this.over = true; this.doorTo = 0; this.r.finish('resc_amb_ok', '医生来照顾它啦！'); }
  }
}

/* ================= 3. 警车（一）：路口指挥 ================= */
const LANES = [{ z: 1.7, dir: 1 }, { z: -1.7, dir: -1 }];
class Traffic {
  constructor(r, call) {
    this.r = r;
    const s = (this.scene = place());
    s.add(road(-80, 80, 0, 7.2));
    const side = road(-60, 60, 0, 6.2);
    side.rotation.y = Math.PI / 2;
    side.position.set(13, -0.004, 0);
    s.add(side, flat(6.2, 7.2, 0x9ea3a8, 13, -0.012, 0), zebra(2, 0, 4.4, 7.2));
    s.add(tree('tree', 8, -13, -13), tree('poplar', 9.5, 21, -13), tree('pine', 8, -20, -11), tree('willow', 8, 6.5, -15));
    const shop = fullHouse('school', 'yellow');
    shop.position.set(-5.5, 0, -10.5);
    s.add(shop);
    // 两拨小动物：第一拨在这边，第二拨从那边过来
    const mk = (kinds, from) => kinds.map((kind, i) => { const m = animal(kind); m.position.set(2 + (i - 1) * 1.7, 0, from * 5.9); m.rotation.y = from > 0 ? Math.PI * 0.86 : 0.15; s.add(m); return { m, from, k: 0, go: false, done: false }; });
    this.groups = [mk(call.walkers, 1), mk(call.walkers[0] === 'duck' ? ['bunny', 'cat', 'pig'] : ['pig', 'dog', 'duckling'], -1)];
    this.cop = animal('bear', 'police');
    this.cop.position.set(6.6, 0, 4.9);
    this.cop.rotation.y = -0.35;
    this.sign = paddle();
    this.sign.position.set(-0.75, 1.5, 0.3);
    this.cop.add(this.sign);
    s.add(this.cop);
    // 每条车道 4 辆车，绕着圈一直开
    const kinds = [0, 3, 6, 9, 1, 7, 4, 8];
    this.cars = kinds.map((k, i) => {
      const l = LANES[i % 2];
      const m = makeTrafficCar(k);
      m.rotation.y = l.dir > 0 ? 0 : Math.PI;
      s.add(m);
      const c = { m, l, x: l.dir * (-6 - (i >> 1) * 9.5), v: 6.5 };
      this.pose(c);
      return c;
    });
    this.photo = { eye: [4, 9, 20], look: [1.5, 0.6, 0.5] };
    this.view = { look: [2.4, 1, 0], off: [2, 13.5, 21] };
    this.stop = false;
    this.round = 0;
    this.step = 'come';
  }
  pose(c) { c.m.position.set(c.x, Math.abs(Math.sin(this.r.time * 8 + c.x)) * 0.05 * Math.min(1, c.v / 4), c.l.z); }
  start() {
    this.car = this.r.take('police', 5.6);
    Object.assign(this.car, { x: 40, z: 6.6, yaw: Math.PI, q: 1 });
    this.ring = this.r.makeRing();
  }
  get group() { return this.groups[this.round]; }
  command(k) {
    const { r } = this;
    const btn = (c) => { const b = r.$(c); b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit'); };
    if (k === 'stop') {
      btn('rStop');
      if (this.stop) return;
      this.stop = true;
      sfx.whistle();
      if (this.step === 'stop') this.step = 'braking';
      return;
    }
    btn('rGo');
    if (!this.stop) return;
    if (this.group.some((p) => !p.done)) { // 还有小动物没过完：不放车，温和提醒
      sfx.nope();
      this.nod = 0.7;
      r.tell('resc_dir_wait', '等一等，让小动物先走！');
      return;
    }
    if (this.step !== 'go') return;
    this.stop = false;
    this.step = 'flow';
    sfx.whistle();
    sfx.honk();
    r.after(3.2, () => {
      if (this.round === 0) { this.round = 1; this.ask('resc_dir_again', '那边也有朋友要过马路！'); } else r.finish('resc_dir_ok', '大家都安全过马路啦！');
    });
  }
  ask(id, text) { this.step = 'stop'; this.r.$('rCmd').hidden = false; this.r.tell(id, text); }
  down(x, y) {
    const { r } = this;
    if (!['stop', 'braking', 'walk'].includes(this.step)) return;
    const p = this.group.filter((q) => !q.go).map((q) => { const [a, b] = r.screen(q.m.position.clone().add(V(0, 1.1, 0))); return { q, d: Math.hypot(a - x, b - y) }; }).sort((a, b) => a.d - b.d)[0];
    if (!p || p.d > Math.max(80, window.innerWidth * 0.1)) return;
    if (this.step !== 'walk') { p.q.jump = 0.6; if (this.step === 'stop') { sfx.nope(); r.tell('resc_dir_first', '先请汽车停下来！'); } return; }
    p.q.go = true;
    sfx.pop();
  }
  hint() {
    if (this.step === 'stop') return { kind: 'tap', el: this.r.$('rStop') };
    if (this.step === 'go') return { kind: 'tap', el: this.r.$('rGo') };
    const p = this.step === 'walk' && this.group.find((q) => !q.go);
    return p && { kind: 'tap', a: p.m.position.clone().add(V(0, 1.2, 0)) };
  }
  update(dt) {
    const { r, car: c } = this;
    c.x = lerp(c.x, 10.2, ease(dt, 2.2));
    c.q = 1;
    if (this.step === 'come') { r.siren(dt); if (c.x < 10.8) this.ask('resc_dir_stop', '点小手，请汽车停下来！'); }
    r.pose(c, dt);
    // 汽车：跟着前车走；叫停以后停在斑马线前面，已经开上斑马线的先开过去
    for (const a of this.cars) {
      const { dir } = a.l;
      const line = 2 - dir * 5.6; // 车头前面的停车位置（车身中心）
      let want = 7;
      if (this.stop && (line - a.x) * dir > -0.6) want = Math.min(want, Math.max(0, (line - a.x) * dir * 1.7));
      for (const b of this.cars) if (b !== a && b.l === a.l && (b.x - a.x) * dir > 0) want = Math.min(want, Math.max(0, ((b.x - a.x) * dir - 6.2) * 1.6));
      a.v = lerp(a.v, want, ease(dt, want < a.v ? 9 : 2.5));
      a.x += a.v * dir * dt;
      if (this.stop && (line - a.x) * dir > -0.6 && (line - a.x) * dir < 0) a.x = line;
      if (a.x * dir > 34) a.x = Math.min(-34, ...this.cars.filter((b) => b !== a && b.l === a.l).map((b) => b.x * dir - 9)) * dir;
      this.pose(a);
    }
    const clear = this.cars.every((a) => { const d = (a.x - 2) * a.l.dir; return d > 5 || (d < -5 && (a.v < 0.3 || d < -16)); });
    if (this.step === 'braking' && clear) { this.step = 'walk'; r.count(3); this.n = 0; r.tell('resc_dir_walk', '点一点小动物，请它们过马路！'); }
    this.groups.forEach((g, gi) => g.forEach((p, i) => {
      p.jump = Math.max(0, (p.jump || 0) - dt);
      if (p.go && !p.done) {
        p.k = Math.min(1, p.k + dt / 2.1);
        p.m.rotation.y = p.from > 0 ? Math.PI : 0;
        if (p.k === 1) { p.done = true; this.n++; sfx.ding(); r.counted(this.n); if (this.n === 3) { this.step = 'pause'; r.after(0.9, () => { this.step = 'go'; r.count(0); r.tell('resc_dir_go', '点箭头，请汽车出发！'); }); } }
      }
      if (p.done) p.m.rotation.y = p.from > 0 ? 0.2 : 0;
      p.m.position.z = lerp(p.from * 5.9, -p.from * (5.7 + (p.from > 0 ? 0.8 : 0)), p.k);
      if (p.done) p.away = Math.min(1, (p.away || 0) + dt / 2); // 过去以后往旁边站，给下一拨让位置
      p.m.position.x = 2 + (i - 1) * 1.7 - (gi === 0 ? 6.2 : 7.5) * (p.away || 0);
      const lively = p.go && !p.done ? [0.4, 9] : p.jump || (r.phase !== 'play') ? [0.6, 8] : [0.08, 3];
      hop(p.m, r.time + i * 0.4, ...lively);
    }));
    const wait = this.step === 'walk' && this.group.find((p) => !p.go);
    this.ring.visible = !!wait;
    if (wait) this.ring.position.copy(wait.m.position).setY(1.2);
    this.ring.userData.k = 1.3;
    r.pulse(this.ring);
    r.$('rStop').classList.toggle('want', this.step === 'stop');
    r.$('rGo').classList.toggle('want', this.step === 'go');
    this.sign.userData.stop(this.stop);
    this.nod = Math.max(0, (this.nod || 0) - dt);
    this.cop.rotation.y = -0.35 + Math.sin(this.nod * 22) * 0.35 * this.nod;
    this.cop.position.y = r.phase === 'play' ? 0 : Math.abs(Math.sin(r.time * 7)) * 0.5;
  }
  leave() { this.r.$('rStop').classList.remove('want', 'hit'); this.r.$('rGo').classList.remove('want', 'hit'); }
}

/* ================= 3. 警车（二）：换道追上快车，请它靠边 ================= */
const laneZ = (l) => (l - 1) * 4.6;
const REACH = 11.5; // 追到这么近就算追上
class Chase {
  constructor(r, call) {
    this.r = r;
    this.shared = true; // 长马路留着下次用
    const road3 = (r.keep.chase ||= buildRoadScene({ lanes: 3, goal: 90000, showStartLine: false, storybook: true, theme: { sceneryType: 'south', region: 'gz' } }));
    this.road = road3;
    this.scene = road3.scene;
    this.mine = new THREE.Group();
    this.scene.add(this.mine);
    this.fast = makeTrafficCar(call.runner);
    this.driver = animal(call.driver);
    this.driver.visible = false;
    this.driver.scale.setScalar(1.05);
    this.slow = [3, 6, 1, 4, 8].map((k) => { const m = makeTrafficCar(k); m.visible = false; this.mine.add(m); return { m, x: -99, z: 0, lane: 0, v: 12, on: false }; });
    this.mine.add(this.fast, this.driver);
    this.x = 0;
    this.gap = 40 + Math.min(r.streets || 1, 6) * 6; // 小镇的街越长，追得越远
    this.far = this.gap + 12;
    this.v = 20;
    this.lane = this.want = 1;
    this.fz = 0;
    this.flane = 1;
    this.next = 1.2;
    this.weave = 2.5;
    this.stuck = 0;
    this.step = 'chase';
    this.road.updateScroll(0);
    this.fast.position.set(12, 0, 0);
    this.photo = { eye: [1, 6, 9], look: [11, 1.2, -0.5], fov: 44 };
    this.view = this.cam(0);
    this.scene.userData.follow = (x) => this.road.updateScroll(x - 12);
    // 车后面的风线，看得出它开得很快
    this.wind = model((b) => [[-3.4, 0.7, 0.5], [-3.9, 1.2, -0.5], [-3.3, 1.7, 0.1]].forEach(([x, y, z]) => b.box(1.5, 0.08, 0.08, 0xffffff, x, y, z, { r: 0.03, ink: 0, shade: 0 })));
    this.fast.add(this.wind);
  }
  cam(z) { return { look: [this.x + 12, 1.6, z * 0.45], off: [-30, 11, 0], fov: 44, speed: 12 }; }
  start() {
    this.car = this.r.take('police', 5.8);
    Object.assign(this.car, { x: 0, z: 0, q: 1 });
    this.r.tell('resc_chase', '点一点旁边的路，绕过去追上它！');
  }
  steer(x, y) { if (this.step === 'chase') this.want = laneAt(this.r.camera, x, y, [0, 1, 2].map(laneZ), this.x); }
  down(x, y) { this.steer(x, y); sfx.pop(); }
  move(x, y) { this.steer(x, y); }
  hint() {
    if (this.step === 'near') return { kind: 'hold', el: this.r.$('rHold') };
    if (this.step !== 'chase' || !this.block) return null;
    return { kind: 'tap', a: V(this.x + 11, 0.2, laneZ(this.free())) };
  }
  // 旁边哪条路是空的
  free() { return [this.lane - 1, this.lane + 1, this.lane - 2, this.lane + 2].filter((l) => l >= 0 && l <= 2).find((l) => !this.slow.some((s) => s.on && s.lane === l && s.x > this.x - 7 && s.x < this.x + 26)) ?? (this.lane === 1 ? 0 : 1); }
  update(dt) {
    const { r, car: c } = this;
    const live = this.step === 'chase';
    // 换道：旁边正好有车就先等一等，永远不会撞上
    if (this.want !== this.lane) {
      const step = this.lane + Math.sign(this.want - this.lane);
      if (!this.slow.some((s) => s.on && s.lane === step && Math.abs(s.x - this.x) < 6.6)) { this.lane = step; sfx.whoosh(); }
    }
    const goalZ = this.step === 'pull' || this.step === 'over' ? 5.6 : laneZ(this.lane);
    const oz = c.z;
    c.z = toward(c.z, lerp(c.z, goalZ, ease(dt, 5)), dt * 11);
    c.yaw = -clamp((c.z - oz) / Math.max(dt, 0.001) / 26, -0.3, 0.3);
    // 前面有慢车：自动跟在后面，不碰它
    this.block = this.slow.filter((s) => s.on && Math.abs(s.z - c.z) < 2.9 && s.x > this.x).sort((a, b) => a.x - b.x)[0];
    const room = this.block ? this.block.x - this.x - 6.4 : 99;
    if (room > 22) this.block = null;
    let want = live ? 24.5 : 20;
    if (this.step === 'near') want = clamp(20 + (this.gap - 10.5) * 2, 0, 24);
    if (this.step === 'pull' || this.step === 'over') want = Math.max(0, (this.gap - 8.5) * 1.6);
    if (room < 12) want = Math.min(want, this.block ? this.block.v + Math.max(0, room - 1) * 1.1 : want);
    this.v = lerp(this.v, want, ease(dt, want < this.v ? 7 : 2.2));
    if (room < 0.3) this.v = Math.min(this.v, this.block.v);
    this.x += this.v * dt;
    c.x = this.x;
    // 快车：一边跑一边换道
    this.fv = lerp(this.fv ?? 21, this.step === 'pull' || this.step === 'over' ? 0 : live && this.gap > this.far ? 15 : 21, ease(dt, this.step === 'pull' ? 1.1 : 2));
    this.gap += (this.fv - this.v) * dt;
    const fx = this.x + this.gap;
    this.weave -= dt;
    const ahead = (l) => this.slow.some((s) => s.on && s.lane === l && s.x > fx - 7 && s.x < fx + 17);
    if (live && (this.weave < 0 || ahead(this.flane))) { const o = [0, 1, 2].filter((l) => Math.abs(l - this.flane) === 1 && !ahead(l)); if (o.length) { this.flane = o[Math.floor(Math.random() * o.length)]; this.weave = 3.5; } }
    const fzTo = this.step === 'pull' || this.step === 'over' ? 5.8 : laneZ(this.flane);
    const fo = this.fz;
    this.fz = lerp(this.fz, fzTo, ease(dt, 2.6));
    this.fast.position.set(fx, Math.abs(Math.sin(r.time * 12)) * 0.08 * Math.min(1, this.fv / 8), this.fz);
    this.fast.rotation.y = -clamp((this.fz - fo) / Math.max(dt, 0.001) / 26, -0.3, 0.3);
    this.wind.visible = this.fv > 14;
    // 慢车：总是出现在警车这条路的前面，绕开就好；至少留两条空路
    this.next -= dt;
    if (live && this.next < 0 && this.gap > REACH + 5) {
      const s = this.slow.find((q) => !q.on);
      const x = this.x + 66;
      if (s && !this.slow.some((q) => q.on && Math.abs(q.x - x) < 15)) { Object.assign(s, { on: true, x, lane: this.lane, z: laneZ(this.lane), v: 12 }); this.next = 3.4; }
    }
    for (const s of this.slow) {
      if (!s.on) continue;
      if (!live) s.v = lerp(s.v, s.x > this.x ? 34 : 6, ease(dt, 2)); // 追上以后，大家都让开
      s.x += s.v * dt;
      if (s.x < this.x - 26 || s.x > this.x + 120) s.on = false;
      s.m.visible = s.on;
      s.m.position.set(s.x, 0, s.z);
    }
    if (live) {
      this.stuck = this.block && room < 8 ? this.stuck + dt : 0;
      if (this.stuck > 2.2 && !talk.on) { this.stuck = -6; r.tell('resc_chase_slow', '前面有车，换条路绕过去！'); r.idle = 4.5; }
      if (this.gap < REACH) { this.step = 'near'; this.power = 0; r.hold('📢'); r.tell('resc_chase_near', '按住大喇叭，请它靠边停！'); }
    }
    if (this.step === 'near') {
      if (r.holding) { this.power += dt; if ((this.beat = (this.beat || 0) - dt) < 0) { this.beat = 0.55; sfx.honk(); r.puff(this.x + 4.5, 3, c.z, 2, 0xffe08a, 0.7); } }
      if (this.power > 1.5) { r.unhold(); this.step = 'pull'; this.t = 0; }
    }
    if (this.step === 'pull') {
      this.t += dt;
      if (this.t > 1.5 && this.fv < 0.4 && this.v < 0.6) {
        this.step = 'over';
        this.driver.visible = true;
        this.driver.position.set(fx - 2.4, 0, this.fz - 2.6);
        this.driver.rotation.y = -Math.PI / 2 - 0.2;
        r.say('resc_chase_sorry', '对不起，下次一定慢慢开！');
        r.view = { look: [this.x + 5.5, 1.4, 4], off: [-11, 7, -17], fov: 36, speed: 2.5 };
        r.whenQuiet(() => r.finish('resc_chase_ok', '慢慢开车，才最安全！'), 2.6, 7);
      }
    }
    if (this.driver.visible) hop(this.driver, r.time, 0.18, 5);
    if (this.step !== 'over') { r.view = this.cam(c.z); r.siren(dt); }
    c.q = this.step === 'over' ? 0.4 : 1;
    r.pose(c, dt);
  }
  leave() { this.r.drop(this.mine); this.scene.userData.follow = null; }
}

/* ================= 4. 清障车：倒车、放拖臂、挂钩、拖去修 ================= */
const SHOP = 46;
class Tow {
  constructor(r, call) {
    this.r = r;
    const s = (this.scene = place());
    s.add(road(-90, 160, 0, 8));
    s.add(tree('tree', 8, -16, -12), tree('willow', 8, -6, -14), tree('poplar', 9.5, 5, -13), tree('pine', 8, 14, -12), tree('tree', 8, 23, -13), tree('poplar', 9, 32, -12), tree('willow', 8, 60, -13), tree('pine', 8, 68, -11));
    const h = fullHouse('bakery', 'red');
    h.position.set(-25, 0, -11);
    const shop = garage();
    shop.position.set(SHOP - 2, 0, -8.6);
    s.add(h, shop, flat(14, 3.2, 0xd9d3c4, SHOP - 2, -0.02, -5.2));
    this.sick = makeTrafficCar(call.broken);
    this.half = [3, 4, 5, 6, 7, 8, 9].includes(call.broken) ? 2.35 : 1.9; // 半个车身
    this.at = V(-8.5, 0, 0);
    s.add(this.sick);
    this.pal = animal(call.who);
    this.pal.position.set(-11.5, 0, 5.2);
    this.fixer = animal('dog');
    this.fixer.position.set(SHOP + 1.8, 0, -4.6);
    s.add(this.pal, this.fixer);
    this.tilt = 0;
    this.poseSick();
    // 停车格：亮亮的虚线框
    const bay = new THREE.Group();
    this.bayMat = new THREE.MeshBasicMaterial({ color: 0xffd23c, transparent: true });
    const bar = (w, d, x, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), this.bayMat); m.position.set(x, 0.01, z); bay.add(m); };
    for (let i = 0; i < 7; i++) [-1, 1].forEach((k) => bar(0.8, 0.26, -3.9 + i * 1.3, k * 1.9));
    [-1, 1].forEach((k) => [-1.2, 0, 1.2].forEach((z) => bar(0.26, 0.7, k * 4.4, z)));
    this.bay = bay;
    bay.visible = false;
    s.add(bay);
    this.cone = model((b) => { b.box(0.9, 0.12, 0.9, PAL.orange, 0, 0.06, 0, { ink: 0.03 }); b.cyl('y', 0.34, 1.05, PAL.orange, 0, 0.6, 0, { r1: 0.08, ink: 0.03 }); b.cyl('y', 0.26, 0.26, PAL.white, 0, 0.62, 0, { r1: 0.2, ink: 0.01 }); });
    this.cone.position.set(-13.4, 0, 0);
    s.add(this.cone);
    this.photo = { eye: [-5, 4.2, 13], look: [-9, 1.5, 0.4] };
    this.view = { look: [-1.6, 1.7, 0], off: [2, 8, 23] };
    this.step = 'come';
    this.sickLeft = 1;
  }
  poseSick() { this.sick.rotation.z = this.tilt; this.sick.position.set(this.at.x, Math.sin(this.tilt) * 1.3 + (this.at.y || 0), this.at.z); }
  start() {
    const c = (this.car = this.r.take('tow', 8));
    Object.assign(c, { x: 34, z: 3.2, q: 1 });
    this.k = c.k;
    this.dock = this.at.x + this.half + 4.5 * c.k; // 钩子正好在坏车车头上方
    this.bay.position.x = this.dock - 1 * c.k;
    this.goal = V(9, 0, 3.2);
    this.ring = this.r.makeRing();
  }
  hook() { return this.car.rig.builders.find((b) => b.id === 'hook').group.localToWorld(V(-0.01, -1.5, 0)); }
  down(x, y) {
    const { r } = this;
    if (this.step === 'back') this.last = r.spot(x, y, 'y', 1);
    else if (this.step === 'hook' && r.near(this.hook(), x, y, 0.14)) {
      this.step = 'lift';
      this.t = 0;
      sfx.click();
      sfx.ding();
      this.ring.visible = false;
    } else if (this.step === 'fix' && r.near(this.at.clone().setY(1.2), x, y, 0.17)) this.fix();
  }
  move(x, y) {
    if (this.step !== 'back' || !this.last) return;
    const p = this.r.spot(x, y, 'y', 1);
    this.goal.x = clamp(this.goal.x + p.x - this.last.x, this.dock, 11);
    this.goal.z = clamp(this.goal.z + p.z - this.last.z, -2.6, 3.4);
    this.last = p;
  }
  up() { this.last = null; }
  fix() {
    this.hits = (this.hits || 0) + 1;
    this.bump = 0.35;
    this.sickLeft = 1 - this.hits / 3;
    sfx.bonk();
    this.r.puff(this.at.x + 1, 1.6, 1, 8, 0xffd75e, 0.9);
    this.r.counted(this.hits);
    if (this.hits < 3) return;
    this.step = 'fixed';
    this.t = 0;
    this.ring.visible = false;
    this.r.count(0);
  }
  hint() {
    const c = this.car;
    if (this.step === 'back') return { kind: 'swipe', a: V(c.x, 1.6, c.z), b: V(this.dock, 1.6, 0) };
    if (this.step === 'arm' || this.step === 'go') return { kind: 'hold', el: this.r.$('rHold') };
    if (this.step === 'hook') return { kind: 'tap', a: this.hook() };
    if (this.step === 'fix') return { kind: 'tap', a: this.at.clone().setY(1.4) };
    return null;
  }
  update(dt) {
    const { r, car: c } = this;
    this.t = (this.t || 0) + dt;
    if (this.step === 'come') {
      c.x = lerp(c.x, 9, ease(dt, 2));
      if (c.x < 9.4) { this.step = 'back'; this.bay.visible = true; this.goal.set(c.x, 0, c.z); r.tell('resc_tow_back', '拉着我倒车，退到亮格子里！'); }
    } else if (this.step === 'back') {
      const near = smoothstep(5.5 - (c.x - this.dock), 0, 4); // 越靠近越会自己对正
      if (this.last || near > 0.5) this.goal.z = lerp(this.goal.z, 0, ease(dt, 1.2 + near * 3));
      const ox = c.x;
      c.x = toward(c.x, this.goal.x, dt * 5.5);
      c.z = toward(c.z, this.goal.z, dt * 3);
      c.yaw = lerp(c.yaw, ox - c.x > 0.01 ? clamp(c.z * 0.05, -0.16, 0.16) : 0, ease(dt, 4));
      if (ox - c.x > 0.01 && (this.beep = (this.beep || 0) - dt) < 0) { this.beep = 0.5; sfx.beep(); }
      if (c.x - this.dock < 0.8 && Math.abs(c.z) < 0.7) { this.goal.set(this.dock, 0, 0); if (c.x - this.dock < 0.05 && Math.abs(c.z) < 0.05) { c.z = 0; this.step = 'arm'; this.bay.visible = false; sfx.ding(); r.hold('⬇'); r.tell('resc_tow_arm', '按住大按钮，放下拖臂！'); } }
    } else if (this.step === 'arm') {
      c.yaw = lerp(c.yaw, 0, ease(dt, 5));
      if (r.holding) { c.q = Math.max(-1, c.q - dt / 1.1); if ((this.beep = (this.beep || 0) - dt) < 0) { this.beep = 0.25; sfx.click(); } }
      if (c.q <= -1) { r.unhold(); this.step = 'hook'; r.tell('resc_tow_hook', '点一点亮亮的钩子！'); }
    } else if (this.step === 'hook') { this.ring.visible = true; this.ring.position.copy(this.hook()); this.ring.userData.k = 0.9; } else if (this.step === 'lift') {
      const k = smoothstep(this.t, 0.2, 1.4);
      c.q = lerp(-1, -0.35, k);
      this.tilt = 0.2 * k;
      if (this.t > 1.6) { this.step = 'go'; this.v = 0; r.hold('➜'); r.tell('resc_tow_go', '按住大按钮，拖去修车店！'); }
    } else if (this.step === 'go') {
      const left = SHOP + this.half + 4.5 * this.k - 3 - c.x;
      this.v = lerp(this.v, r.holding ? Math.min(9.5, left * 1.6 + 0.6) : 0, ease(dt, r.holding ? 2 : 5));
      c.x += this.v * dt;
      if (left < 0.25) { r.unhold(); this.step = 'drop'; this.t = 0; this.from = c.x; }
    } else if (this.step === 'drop') {
      this.tilt = 0.2 * (1 - smoothstep(this.t, 0, 0.8));
      if (this.t < 0.9) c.q = lerp(-0.35, -1, smoothstep(this.t, 0, 0.8));
      else { c.q = lerp(c.q, 0, ease(dt, 3)); c.x = lerp(this.from, this.from + 4.5, smoothstep(this.t, 1, 2.4)); }
      if (this.t > 2.5) { this.step = 'fix'; r.count(3); r.tell('resc_tow_fix', '点一点坏车，帮它修一修！'); }
    } else if (this.step === 'fix') { this.ring.visible = true; this.ring.position.copy(this.at).setY(1.3); this.ring.userData.k = 1.5; } else if (this.step === 'fixed' && this.t > 0.9) {
      this.step = 'bye';
      this.t = 0;
      sfx.honk();
      r.finish('resc_tow_ok', '修好啦，开开心心出发！');
    }
    if (['lift', 'go'].includes(this.step) || (this.step === 'drop' && this.t < 0.9)) this.at.x = c.x - this.half - 4.5 * this.k;
    if (this.step === 'bye') { // 修好的车先蹦一蹦，再从旁边开走
      const go = Math.max(0, this.t - 1.2);
      this.at.x += Math.min(12, go * 7) * dt;
      this.at.z = lerp(this.at.z, go > 0 ? 3.1 : 0, ease(dt, 2.4));
      this.at.y = this.t < 1.2 ? Math.abs(Math.sin(this.t * 8)) * 0.6 : 0;
    }
    this.bump = Math.max(0, (this.bump || 0) - dt);
    this.poseSick();
    if (this.bump) this.sick.position.y += Math.abs(Math.sin(this.bump * 18)) * 0.25;
    if (this.sickLeft > 0.01 && Math.random() < dt * 5 * this.sickLeft) r.puff(this.at.x + this.half - 0.5, 1.4 + this.tilt * 4, this.at.z, 1, 0x9b9b9b, 0.45, 2.4);
    if (['go', 'drop', 'fix', 'fixed', 'bye'].includes(this.step)) r.view = { look: [this.step === 'go' ? c.x - 3 : SHOP - 0.5, 2, -1.2], off: [2, 7.5, 23.5], speed: 4 };
    this.bayMat.opacity = 0.65 + Math.sin(r.time * 6) * 0.35;
    r.pulse(this.ring);
    hop(this.pal, r.time, 0.12, 5);
    hop(this.fixer, r.time, this.step === 'bye' ? 0.6 : 0.1, 6);
    r.pose(c, dt);
  }
}

// 池塘边的小鸭抽筋：和救护车一样的流程，换了事发地点
class AmbPond extends Ambulance {
  constructor(r, call) {
    super(r, call);
    this.photo = { eye: [-5.6, 4.2, 13], look: [-6.6, 1.6, 0.3] };
    this.view = { look: [-4.6, 1.9, 0.4], off: [-4.2, 6.8, 20] };
  }
}

export const GAMES = {
  fire: Fire, ambulance: Ambulance, 'police-traffic': Traffic, 'police-chase': Chase, tow: Tow,
  'amb-pond': AmbPond,
  ...EXTRA,
  ...SERVICE,
  ...HEAVY,
};
