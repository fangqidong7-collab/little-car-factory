// 救援中心新增的现场小游戏（第 6 ~ 20 种场景）。
// 和 rescueGames.js 共用同一套接口：scene、photo、view、start()、update(dt)，
// 以及需要时的 down / move / up / hint。
import * as THREE from 'three';
import { PAL, canvasTex } from './kit.js';
import { model } from './road.js';
import { makeTrafficCar } from './traffic.js';
import { sfx } from './audio.js';
import { fullHouse } from './siteProps.js';
import {
  place, flat, tree, road, animal, flame, bandageRoll, bandageWrap,
} from './rescueProps.js';

const { lerp, clamp, smoothstep } = THREE.MathUtils;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ease = (dt, k) => 1 - Math.exp(-dt * k);
const hop = (m, t, h = 0.35, f = 8) => { m.position.y = Math.abs(Math.sin(t * f)) * h; };
const toward = (a, b, step) => a + clamp(b - a, -step, step);

// 一根能拉长、能转向的绳子（圆柱沿 y 轴，单位长度）
const ropeMesh = () => new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1, 8), new THREE.MeshBasicMaterial({ color: 0x6b4a2f }));
function stretch(m, a, b) {
  const d = b.clone().sub(a);
  const len = Math.max(0.01, d.length());
  m.position.copy(a).addScaledVector(d, 0.5);
  m.scale.set(1, len, 1);
  m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
}
// 拖车钩子的世界位置（清障车的钩子）
const hookWorld = (c) => c.rig.builders.find((b) => b.id === 'hook').group.localToWorld(V(-0.01, -1.5, 0));

/* ---------- 小道具 ---------- */
const bandaidProp = () => model((b) => {
  b.box(1.1, 0.08, 0.42, 0xf2d7b0, 0, 0.12, 0, { r: 0.08, ink: 0.035 });
  b.box(0.42, 0.1, 0.46, 0xffffff, 0, 0.13, 0, { r: 0.03, ink: 0.025 });
  b.box(0.16, 0.11, 0.1, 0xf6b0b0, 0, 0.14, 0, { r: 0.02, ink: 0 });
});
// 冰袋：做大、加粗描边，顶面和正面都有白色雪花，竖屏横屏都一眼看得出是冰块
const icePackProp = () => model((b) => {
  b.box(1.15, 0.4, 0.85, 0x6ec6f0, 0, 0.26, 0, { r: 0.15, ink: 0.055, shade: 0.05 });
  b.box(0.86, 0.1, 0.6, 0xe8f8ff, 0, 0.49, 0, { r: 0.08, ink: 0.03 });
  b.box(0.52, 0.06, 0.11, 0xffffff, 0, 0.55, 0, { r: 0.02, ink: 0 });
  b.box(0.11, 0.06, 0.52, 0xffffff, 0, 0.55, 0, { r: 0.02, ink: 0 });
  [-1, 1].forEach((s) => b.box(0.36, 0.05, 0.07, 0xffffff, s * 0.16, 0.55, s * 0.16, { rot: [0, Math.PI / 4, 0], r: 0.02, ink: 0 }));
  b.box(0.5, 0.1, 0.04, 0xffffff, 0, 0.26, 0.44, { r: 0.02, ink: 0 });
  b.box(0.1, 0.24, 0.04, 0xffffff, 0, 0.26, 0.44, { r: 0.02, ink: 0 });
});
const waterBowl = () => model((b) => {
  b.cyl('y', 0.5, 0.34, 0x5aa6d6, 0, 0.17, 0, { r1: 0.32, ink: 0.04 });
  b.cyl('y', 0.4, 0.06, 0x9fd8f2, 0, 0.32, 0, { ink: 0 });
});
const handFan = () => model((b) => {
  b.box(0.12, 0.95, 0.09, 0xb98a52, 0, 0.32, 0, { r: 0.04, ink: 0.03 });
  b.add(new THREE.CircleGeometry(0.62, 24, 0, Math.PI), 0x9fd3e6, { at: [0, 0.74, 0], ink: 0.04, shade: 0.05 });
});
const flowerPatch = () => model((b) => {
  const cols = [0xf58fb5, 0xffd23c, 0xffffff, 0xb07be0, 0xf58fb5, 0xffd23c];
  [[-1.0, 0.4], [-0.3, -0.4], [0.4, 0.5], [1.1, -0.2], [0.1, 0.9], [-0.7, -1.0]].forEach(([x, z], i) => {
    const h = 0.9 + (i % 3) * 0.2;
    b.cyl('y', 0.05, h, 0x6fb552, x, h / 2, z, { ink: 0.025 });
    b.ball(0.24 + (i % 2) * 0.05, cols[i % cols.length], x, h + 0.1, z, { ink: 0.035 });
    b.ball(0.1, 0xfff2a8, x, h + 0.1, z + 0.18, { ink: 0 });
  });
});
const beeProp = () => model((b) => {
  b.ball(0.22, 0xffd23c, 0, 0, 0, { ink: 0.035 });
  b.box(0.42, 0.2, 0.44, 0x3a2d24, 0, 0, 0, { r: 0.08, ink: 0.03 });
  [-1, 1].forEach((s) => b.add(new THREE.SphereGeometry(0.18, 10, 8).scale(1.2, 0.35, 0.9), 0xffffff, { at: [0, 0.22, s * 0.2], rot: [s * 0.5, 0, 0], ink: 0.02 }));
  b.ball(0.06, 0x26232b, 0.16, 0.06, 0.14, { ink: 0, shade: 0 });
});
const coneProp = () => model((b) => {
  b.box(0.8, 0.12, 0.8, PAL.orange, 0, 0.06, 0, { r: 0.04, ink: 0.03 });
  b.cyl('y', 0.34, 1.0, PAL.orange, 0, 0.58, 0, { r1: 0.07, ink: 0.035 });
  b.cyl('y', 0.26, 0.24, PAL.white, 0, 0.58, 0, { r1: 0.17, ink: 0.015 });
});
const parcelProp = () => model((b) => {
  b.box(0.9, 0.86, 0.86, 0xc79a6b, 0, 0.44, 0, { r: 0.08, ink: 0.045 });
  b.box(0.94, 0.88, 0.2, 0xe8d3a8, 0, 0.45, 0, { r: 0.03, ink: 0.02 });
  b.box(0.36, 0.3, 0.04, 0xffffff, 0.18, 0.52, 0.45, { r: 0.03, ink: 0.02 });
  b.box(0.2, 0.05, 0.05, 0xe84848, 0.18, 0.54, 0.47, { r: 0.02, ink: 0 });
});
const rockProp = (r, c) => model((b) => {
  b.add(new THREE.IcosahedronGeometry(r, 0), c, { at: [0, r * 0.85, 0], rot: [r * 2, r * 3, r], ink: 0.055, shade: 0.16 });
  b.add(new THREE.IcosahedronGeometry(r * 0.5, 0), 0xb3a99b, { at: [r * 0.7, r * 0.4, r * 0.5], rot: [0.6, 1.1, 0], ink: 0.04 });
});
const elephantProp = () => model((b) => {
  const G = 0x9aa0aa, D = 0x7f8794;
  b.add(new THREE.SphereGeometry(1.35, 20, 14).scale(1.12, 1.0, 1.25), G, { at: [0, 1.5, 0], ink: 0.045 });
  [[-0.62, 0.75], [0.62, 0.75], [-0.62, -0.75], [0.62, -0.75]].forEach(([x, z]) => b.cyl('y', 0.32, 1.3, G, x, 0.65, z, { r1: 0.36, ink: 0.04 }));
  b.ball(0.84, G, 0, 2.08, 0.95, { ink: 0.045 });
  [-1, 1].forEach((s) => b.add(new THREE.SphereGeometry(0.72, 16, 12).scale(0.95, 1.15, 0.32), D, { at: [s * 0.98, 2.2, 0.82], rot: [0, s * -0.35, 0], ink: 0.045 }));
  b.tube([[0, 2.02, 1.62], [0, 1.5, 2.0], [0, 0.86, 1.96], [0, 0.46, 1.7], [0.16, 0.58, 1.52]], 0.2, G, { ink: 0.045, seg: 14 });
  [-1, 1].forEach((s) => { b.ball(0.09, 0x26232b, s * 0.36, 2.28, 1.62, { ink: 0, shade: 0 }); b.ball(0.13, 0xf4b3bd, s * 0.62, 1.96, 1.5, { ink: 0, shade: 0 }); });
  b.tube([[0, 1.5, -1.55], [0, 1.05, -1.95], [0, 0.65, -1.9]], 0.06, G, { ink: 0.03, seg: 6 });
});
const fallenTreeProp = () => model((b) => {
  b.cyl('x', 0.46, 9.2, 0x9a6a43, 0, 0.5, 0, { ink: 0.05, seg: 18 });
  b.cyl('x', 0.36, 0.3, 0xd9b382, 4.55, 0.5, 0, { ink: 0.04, seg: 18 });
  b.cyl('y', 0.18, 1.0, 0x9a6a43, -3.8, 0.95, 0.2, { ink: 0.04, seg: 10, rot: [0.3, 0, -0.5] });
  // 树冠留在左边树梢上
  [[-4.3, 1.25, 0.1, 2.5], [-3.3, 1.65, -0.2, 2.1], [-5.0, 1.55, 0.3, 1.9]].forEach(([x, y, z, k]) => {
    b.ball(k * 0.55, 0x6fb552, x, y, z, { ink: 0.045 });
    b.ball(k * 0.38, 0x8fc46a, x - 0.3, y + 0.4, z - 0.1, { ink: 0.035 });
    b.ball(k * 0.3, 0x5aa646, x + 0.45, y + 0.3, z + 0.2, { ink: 0.03 });
  });
  // 树皮纹
  [-1.8, -0.6, 0.8, 2.0, 3.2].forEach((x) => b.box(1.0, 0.1, 0.16, 0x8d6240, x, 0.62, 0.38, { ink: 0 }));
});

/* ================= 6. 草地野餐起火（消防车） ================= */
// 火苗在帐篷门口和野餐垫上：跟消防车一样按住喷水
class PicnicFire {
  constructor(r, call) {
    this.r = r;
    const s = (this.scene = place());
    this.wall = 0.9;
    s.add(road(-70, 70, 3.6, 7), flat(10, 7, 0xe6d9ae, 0, -0.012, 0.2));
    s.add(tree('tree', 8, -13, -13), tree('poplar', 10, 14, -12), tree('pine', 8, 1, -15), tree('willow', 8, 20, -10), tree('tree', 7, -21, -11));
    // 帐篷、野餐垫、篮子
    s.add(model((b) => {
      b.cyl('y', 3.0, 2.8, 0xf2a35a, 3.2, 1.4, -1.2, { r1: 0.08, seg: 4, rot: [0, Math.PI / 4, 0], ink: 0.055 });
      b.box(1.5, 1.6, 0.18, 0x7a4a2c, 3.2, 0.8, 0.86, { r: 0.1, ink: 0.045 });
      b.cyl('y', 0.06, 1.5, PAL.steel, 3.2, 3.35, -1.2, { ink: 0.025 });
      b.box(0.72, 0.44, 0.06, 0xe84848, 3.55, 3.95, -1.2, { r: 0.04, ink: 0.025 });
      b.box(1.3, 0.8, 0.95, 0xb07a4e, -7.2, 0.4, 0.3, { r: 0.14, ink: 0.045 });
      b.tube([[-0.5, 0.78, 0.3], [0, 1.4, 0.3], [0.5, 0.78, 0.3]], 0.06, 0x8d6240, { ink: 0.03, seg: 8 });
    }, 0));
    s.add(flat(4.6, 2.8, 0xf7d9a8, -4.2, 0.006, 0.3), flat(4.6, 0.34, 0xe8837a, -4.2, 0.014, -0.5), flat(4.6, 0.34, 0xe8837a, -4.2, 0.014, 0.5));
    this.fires = [[-4.7, 0.06, 0.82], [-2.5, 0.06, 0.9], [2.2, 0.06, 0.95], [4.0, 1.45, 0.82]].map(([x, y, k], i) => {
      const m = flame();
      m.position.set(x, y, this.wall);
      m.scale.setScalar(k);
      s.add(m);
      return { m, k: k * 1.12, hp: 1, i, show: 1, x, y };
    });
    this.pals = [['bunny', 8.4, 2.2], ['duckling', 10.2, 1.4]].map(([kind, x, z]) => { const m = animal(kind); m.position.set(x, 0, z); m.rotation.y = -0.5; s.add(m); return m; });
    // 水柱
    const drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.24, 1), new THREE.MeshBasicMaterial(), 64);
    for (let i = 0; i < 64; i++) drops.setColorAt(i, new THREE.Color(i % 3 ? 0x58bdf2 : 0xc9efff));
    drops.frustumCulled = false;
    drops.visible = false;
    s.add(drops);
    this.drops = drops;
    this.o = new THREE.Object3D();
    this.photo = { eye: [-9, 5.2, 17], look: [0.4, 2.4, -0.6] };
    this.view = { look: [0, 2.8, 0.4], off: [0, 6.4, 23] };
    this.n = 0;
    this.aim = null;
    this.head = V(-8, 3, this.wall);
    this.left = 0;
  }
  start() {
    const c = (this.car = this.r.take('fire', 8.2));
    Object.assign(c, { x: -34, z: 2.4 });
    const gun = model((b) => { b.cyl('x', 0.2, 1.1, PAL.red, 0.3, 0, 0, { r1: 0.14, ink: 0.03 }); b.cyl('x', 0.22, 0.2, PAL.yellow, 0.9, 0, 0, { ink: 0.025 }); });
    this.tip = c.rig.builders.filter((b) => b.id === 'ladder')[1].group;
    gun.position.set(5.0, 0.55, 0);
    this.tip.add(gun);
    c.extra.push(gun);
    this.gun = gun;
    this.r.count(this.fires.length);
    this.r.tell('resc_fire_picnic', '草地上的小火苗，按住喷水浇灭它！');
  }
  nozzle() { return this.gun.localToWorld(V(1.1, 0, 0)); }
  down(x, y) { this.aim = [x, y]; }
  move(x, y) { if (this.aim) this.aim = [x, y]; }
  up() { this.aim = null; }
  hint() { const f = this.fires.find((q) => q.hp > 0); return f && { kind: 'hold', a: f.m.position.clone().add(V(0, 0.8, 0)) }; }
  update(dt) {
    const { r, car: c } = this;
    c.x = lerp(c.x, -9.6, ease(dt, 2.2));
    const here = c.x > -10.4;
    c.q = lerp(c.q, here && r.phase === 'play' ? 0.42 : r.phase === 'play' ? 0.06 : 0.02, ease(dt, 2.4));
    if (!here) r.siren(dt);
    r.pose(c, dt);
    const on = !!this.aim && here && c.q > 0.25 && r.phase === 'play';
    if (on) {
      const p = r.spot(this.aim[0], this.aim[1], 'z', this.wall);
      p.set(clamp(p.x, -10, 9), clamp(p.y, 0.2, 9), this.wall);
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
          if (this.n === this.fires.length) { this.aim = null; r.after(1, () => r.finish('resc_fire_picnic_ok', '火全灭啦，野餐可以继续啦！')); }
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
    for (let i = 0; i < 64; i++) {
      const t = (i / 64 + r.time * 1.5) % 1;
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
    const w = this.tip.worldToLocal(a.clone().lerp(m, 0.5)).sub(this.gun.position);
    this.gun.rotation.set(0, -Math.atan2(w.z, w.x), Math.atan2(w.y, Math.hypot(w.x, w.z)), 'YZX');
    if (this.left > 0.9) {
      if (Math.random() < dt * 20) r.puff(b.x, b.y, b.z + 0.4, 1, 0x9fdcf7, 0.6);
      if ((this.beat = (this.beat || 0) - dt) < 0) { this.beat = 0.13; sfx.splash(); }
    }
  }
}

/* ================= 8. 小猫被困高楼窗台（消防车云梯） ================= */
class LadderCat {
  constructor(r, call) {
    this.r = r;
    const s = (this.scene = place());
    s.add(road(-70, 70, 1.6, 6.6), flat(10, 60, 0xdde3bc, 1, -0.014, 0));
    s.add(tree('tree', 8, -14, -13), tree('poplar', 9.5, 16, -13), tree('pine', 8, -20, -11), tree('willow', 8, 22, -12));
    // 小高楼：窗户、阳台、门
    s.add(model((b) => {
      b.box(8, 11, 4.5, 0xf3e2c8, 5.2, 5.5, -6.2, { r: 0.16, ink: 0.06 });
      b.box(8.6, 0.6, 5.0, 0xd98a6a, 5.2, 11.25, -6.2, { r: 0.14, ink: 0.05 });
      [-2.4, 0, 2.4].forEach((dx) => [2.1, 4.4, 7.2, 9.5].forEach((y) => {
        b.box(1.34, 1.42, 0.12, 0xffffff, 5.2 + dx, y, -3.9, { r: 0.06, ink: 0.035 });
        b.box(1.08, 1.16, 0.14, 0x9fd3e6, 5.2 + dx, y, -3.86, { r: 0.04, ink: 0.015, shade: 0 });
      }));
      // 亮着窗台的阳台
      b.box(2.6, 0.24, 1.5, 0xffffff, 2.8, 5.42, -3.35, { r: 0.08, ink: 0.05 });
      b.box(2.6, 0.1, 0.1, 0xffffff, 2.8, 6.0, -2.66, { r: 0.03, ink: 0.03 });
      [-1.2, 0, 1.2].forEach((dx) => b.box(0.1, 0.5, 0.1, 0xffffff, 2.8 + dx, 5.7, -2.66, { r: 0.02, ink: 0.025 }));
      b.box(1.6, 2.5, 0.16, 0x7a4a2c, 5.2, 1.25, -3.88, { r: 0.1, ink: 0.05 });
      b.ball(0.1, PAL.yellow, 5.7, 1.3, -3.78, { ink: 0.02, shade: 0 });
    }));
    this.pet = new THREE.Group();
    this.pet.add(animal('cat'));
    this.pet.scale.setScalar(0.62);
    this.pet.position.set(2.9, 5.56, -3.05);
    s.add(this.pet);
    this.photo = { eye: [1.2, 5.4, 15], look: [2.6, 5.2, -3.4] };
    this.view = { look: [2.4, 4.4, -2], off: [0, 3.2, 26] };
    this.step = 'come';
    this.ext = 0;
    this.busy = false;
  }
  top() { return this.pet.position.clone().add(V(0, 0.9, 0.15)); }
  start() {
    const c = (this.car = this.r.take('fire', 8.2));
    Object.assign(c, { x: -24, z: 2.6, q: 0.1 });
    this.ring = this.r.makeRing();
    // 云梯：挂在车顶，朝窗台慢慢伸长
    const g = (this.ladder = new THREE.Group());
    g.position.set(0, 3.25, 0);
    c.rig.root.add(g);
    const rail = () => { const m = model((b) => b.box(1, 0.1, 0.1, 0xdfe3e8, 0.5, 0, 0, { r: 0.04, ink: 0.035 })); return m; };
    this.railA = rail(); this.railB = rail();
    this.railA.position.z = 0.3; this.railB.position.z = -0.3;
    g.add(this.railA, this.railB);
    this.rungs = Array.from({ length: 18 }, () => { const m = model((b) => b.box(0.09, 0.07, 0.62, 0xd0d5db, 0, 0, 0, { r: 0.02, ink: 0.02 })); g.add(m); return m; });
    this.r.tell('resc_ladder_hold', '小猫困在高楼上啦！快把车开过去！');
  }
  down(x, y) { if (this.step === 'hook' && this.r.near(this.ladderTip(), x, y, 0.16)) this.hook(); }
  ladderTip() { const p = this.car.rig.root.localToWorld(V(0, 3.25, 0)); return p; }
  hook() { }
  hint() { return this.step === 'hold' ? { kind: 'hold', el: this.r.$('rHold') } : null; }
  update(dt) {
    const { r, car: c } = this;
    if (this.step === 'come') {
      c.x = lerp(c.x, -2.4, ease(dt, 2));
      r.siren(dt);
      if (c.x > -3.2) { this.step = 'hold'; r.hold('⬆'); r.tell('resc_ladder_hold', '按住大按钮，把云梯升上去！'); }
    }
    r.pose(c, dt);
    // 云梯的方向和长度
    c.rig.root.updateMatrixWorld(true);
    const pivot = V(0, 3.25, 0);
    const to = c.rig.root.worldToLocal(this.top().clone());
    const dir = to.sub(pivot);
    const full = dir.length();
    const want = this.step === 'climb' || this.step === 'done' ? 1 : this.ext;
    // 云梯本体
    if (this.step === 'hold') {
      if (r.holding) {
        this.ext = Math.min(1, this.ext + dt / 2.4);
        if (this.ext < 1 && (this.beat = (this.beat || 0) - dt) < 0) { this.beat = 0.22; sfx.click(); }
        if (this.ext >= 1) { r.unhold(); this.step = 'climb'; this.t = 0; sfx.ding(); r.tell('resc_ladder_up', '云梯够到窗台啦！小猫慢慢爬下来！'); }
      }
      c.q = 0.1;
    }
    const len = Math.max(0.3, full * (0.12 + 0.88 * want));
    this.ladder.visible = this.step !== 'come';
    this.ladder.rotation.z = Math.atan2(dir.y, dir.x);
    this.railA.scale.x = this.railB.scale.x = len;
    this.rungs.forEach((m, i) => { m.position.x = ((i + 0.5) / this.rungs.length) * len; });
    // 小猫：够到以后沿着云梯爬下来，坐到车顶
    if (this.step === 'climb' || this.step === 'done') {
      this.t = (this.t || 0) + dt;
      const k = smoothstep(this.t, 0.2, 2.8);
      const a = this.rungPoint(1);
      const b = this.rungPoint(0.72);
      const p = a.lerp(b, k);
      this.pet.position.set(p.x, p.y + 0.55, p.z);
      if (k > 0.02) this.pet.rotation.y = -0.5;
      if (this.t > 3.1 && this.step === 'climb') { this.step = 'done'; r.finish('resc_ladder_ok', '小猫安全下来啦！'); }
    }
    if (this.step === 'hold' || this.step === 'climb') { this.ring.visible = true; this.ring.position.copy(this.top()); this.ring.userData.k = 1.4; r.pulse(this.ring); } else this.ring.visible = false;
  }
  // 云梯上某一点的世界坐标（0 = 车顶这头，1 = 窗台那头）
  rungPoint(k) {
    const c = this.car;
    c.rig.root.updateMatrixWorld(true);
    const p = V(0, 3.25, 0);
    const dir = c.rig.root.worldToLocal(this.top().clone()).sub(p).normalize();
    const full = c.rig.root.worldToLocal(this.top().clone()).sub(V(0, 3.25, 0)).length();
    const local = p.clone().addScaledVector(dir, full * (0.12 + 0.88 * k));
    local.y += 0.12;
    return c.rig.root.localToWorld(local);
  }
}

/* ================= 9/10/11/12 救护车：先处理伤口，再送医院 ================= */
const careRoad = (s) => {
  s.add(road(-70, 36, 0, 6.6));
  s.add(tree('tree', 8, -17, -11), tree('willow', 8, 10, -11), tree('pine', 8, -23, -9), tree('poplar', 9, 2, -13));
};
class CareBase {
  constructor(r, call) {
    this.r = r;
    this.call = call;
    const s = (this.scene = place());
    careRoad(s);
  }
  start() { this.ring = this.r.makeRing(); this.t = 0; this.miss = 0; }
  aim(x, y, yv = 0.4, xr = [-11, 6], zr = [-1, 4.8]) {
    const p = this.r.spot(x, y, 'y', yv);
    return V(clamp(p.x, xr[0], xr[1]), yv, clamp(p.z, zr[0], zr[1]));
  }
  ringAt(v, k = 1.3) { this.ring.visible = true; this.ring.position.copy(v); this.ring.userData.k = k; }
  noRing() { if (this.ring) this.ring.visible = false; }
  // 救护车开过来，停稳以后宣布成功
  arrive(okId, text) {
    this.step = 'send';
    this.t = 0;
    this.fin = [okId, text];
    const c = (this.car = this.r.take('ambulance', 6.8));
    Object.assign(c, { x: -46, z: 0, q: 1 });
    this.noRing();
    this.r.tell('resc_care_come', '救护车来啦！');
  }
  send(dt) {
    const c = this.car;
    c.x = lerp(c.x, 0.6, ease(dt, 2.2));
    this.r.siren(dt);
    this.r.pose(c, dt);
    if (c.x > 0.1 && !this.over) { this.over = true; this.r.finish(...this.fin); }
  }
  // 拖着一个小东西跟着手指走
  dragTo(item, dt, py, speed = 12) {
    item.position.x = lerp(item.position.x, this.to.x, ease(dt, speed));
    item.position.z = lerp(item.position.z, this.to.z, ease(dt, speed));
    item.position.y = py;
  }
}

/* ---- 10. 小羊被蜜蜂蜇：拔蜂刺 → 贴创可贴 ---- */
class AmbBee extends CareBase {
  constructor(r, call) {
    super(r, call);
    const s = this.scene;
    s.add(flat(15, 7.6, 0xe3e7b4, -4.2, -0.012, 1.5));
    this.pet = new THREE.Group();
    this.pet.add(animal('sheep'));
    this.pet.position.set(-5.2, 0, 1.6);
    const bump = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), new THREE.MeshBasicMaterial({ color: 0xf27b7b }));
    bump.position.set(0.56, 0.88, 0.5);
    this.pet.add(bump);
    this.bump = bump;
    this.sting = model((b) => {
      b.cyl('y', 0.045, 0.44, 0x3a2d24, -0.04, 0.46, 0, { r1: 0.012, rot: [0, 0, -0.75], ink: 0.025 });
      b.cyl('y', 0.1, 0.16, 0x6d4c33, -0.1, 0.06, 0, { r1: 0.02, rot: [0, 0, -0.75], ink: 0.03 });
    });
    this.sting.position.set(0.66, 0.95, 0.58);
    this.pet.add(this.sting);
    s.add(this.pet);
    this.flowers = flowerPatch();
    this.flowers.position.set(-10.2, 0, 2.2);
    s.add(this.flowers);
    this.bees = [0, 1, 2].map((i) => { const m = beeProp(); m.position.set(-10.2 + i * 0.8, 1.5 + i * 0.25, 2.2 + (i - 1) * 0.5); s.add(m); return { m, bx: m.position.x, bz: m.position.z, p: i * 2.1, away: 0 }; });
    this.pad = bandaidProp();
    this.pad.position.set(-8.2, 0.12, 3.5);
    this.pad.visible = false;
    s.add(this.pad);
    this.photo = { eye: [-4.2, 4.2, 13], look: [-5.4, 1.4, 1.1] };
    this.view = { look: [-2, 1.9, 0.6], off: [-2.2, 6.8, 21] };
  }
  wound(dy = 0) { return this.pet.position.clone().add(V(0.56, dy, 0.52)); }
  start() {
    super.start();
    this.step = 'pull';
    this.hits = 0;
    this.r.count(3);
    this.r.tell('resc_bee_pull', '小羊被蜜蜂蜇啦！点一点亮亮的蜂刺，把它拔出来！');
    this.ringAt(this.wound(0.9), 0.62);
  }
  down(x, y) {
    const { r } = this;
    if (this.step === 'pull') {
      if (r.near(this.wound(0.95), x, y, 0.13)) {
        this.hits++;
        this.shake = 0.5;
        sfx.pop();
        r.counted(this.hits);
        r.puff(this.wound(0.9).x, 0.95, 0.6, 3, 0xffd23c, 0.5);
        if (this.hits >= 3) {
          this.sting.visible = false;
          r.count(0);
          sfx.ding();
          this.pad.visible = true;
          this.step = 'band';
          this.ringAt(this.pad.position.clone().add(V(0, 0.2, 0)), 1.2);
          r.tell('resc_bee_band', '蜂刺拔出来啦！把创可贴拖到小羊的伤口上！');
        }
      } else if (this.hits === 0) this.shake = 0.2;
    } else if (this.step === 'band' && r.near(this.pad.position.clone().add(V(0, 0.2, 0)), x, y, 0.15)) {
      this.held = this.pad;
      this.to = this.pad.position.clone();
      sfx.pop();
    }
  }
  move(x, y) { if (this.held) this.to = this.aim(x, y, 0.45, [-10, -1], [0, 4.4]); }
  up() { this.held = null; }
  hint() {
    if (this.step === 'pull') return { kind: 'tap', a: this.wound(0.95) };
    if (this.step === 'band') return { kind: 'swipe', a: this.pad.position.clone().add(V(0, 0.3, 0)), b: this.wound(0.3) };
    return null;
  }
  update(dt) {
    const { r } = this;
    if (this.step === 'send') { this.send(dt); }
    if (this.held) {
      this.dragTo(this.held, dt, 0.12);
      if (Math.hypot(this.held.position.x - this.pet.position.x - 0.56, this.held.position.z - this.pet.position.z - 0.52) < 0.85) {
        this.held = null;
        this.pad.visible = false;
        const on = bandaidProp();
        on.position.set(0.58, 0.86, 0.56);
        on.scale.setScalar(0.62);
        on.rotation.z = -0.9;
        this.pet.add(on);
        this.bump.visible = false;
        sfx.ding();
        r.puff(this.wound(0.8).x, 0.95, 0.7, 8, 0xffc8d6, 0.6);
        this.arrive('resc_bee_ok', '创可贴贴好啦！小羊去看医生啦！');
      }
    }
    this.shake = Math.max(0, (this.shake || 0) - dt);
    this.pet.rotation.z = Math.sin(this.shake * 40) * 0.08 * this.shake;
    hop(this.pet, r.time, this.shake > 0 ? 0.25 : 0.03, 8);
    for (const b of this.bees) {
      if (this.step === 'send' || this.step === 'band') b.away = Math.min(1, b.away + dt);
      b.m.position.set(b.bx - b.away * 12 + Math.sin(r.time * 7 + b.p) * 0.5, 1.6 + Math.sin(r.time * 9 + b.p) * 0.25 + b.away * 4, b.bz + Math.cos(r.time * 6 + b.p) * 0.4);
      b.m.visible = b.away < 0.95;
    }
    if (this.step === 'pull') { this.pulseRing(this.wound(0.95), 0.62); }
    else if (this.step === 'band') this.pulseRing(this.pad.position.clone().add(V(0, 0.2, 0)), 1.2);
  }
  pulseRing(v, k) { this.ring.visible = true; this.ring.position.copy(v); this.ring.userData.k = k; this.r.pulse(this.ring); }
}

/* ---- 11. 运动会扭到脚：冰敷 → 缠绷带 ---- */
class AmbIce extends CareBase {
  constructor(r, call) {
    super(r, call);
    const s = this.scene;
    s.add(flat(15, 7.6, 0xe8a97f, -4.2, -0.012, 1.5));
    [0.2, 1.3, 2.4, 3.5].forEach((z) => s.add(flat(14, 0.08, 0xffffff, -4.2, -0.006, z)));
    const c1 = coneProp(); c1.position.set(-10.6, 0, 0.2); c1.scale.setScalar(0.8);
    const c2 = coneProp(); c2.position.set(1.8, 0, 0.2); c2.scale.setScalar(0.8);
    s.add(c1, c2);
    this.pet = new THREE.Group();
    this.pet.add(animal('deer'));
    this.wrap = bandageWrap();
    this.wrap.visible = false;
    this.pet.add(this.wrap);
    this.pet.position.set(-5.2, 0, 1.7);
    s.add(this.pet);
    this.ice = icePackProp();
    this.ice.position.set(-8.0, 0.14, 3.3);
    s.add(this.ice);
    this.roll = bandageRoll();
    this.roll.position.set(-8, 0.02, 3.6);
    this.roll.visible = false;
    s.add(this.roll);
    this.photo = { eye: [-5, 4.3, 13], look: [-5.4, 1.4, 1.2] };
    this.view = { look: [-2, 1.9, 0.6], off: [-2.2, 6.8, 21] };
  }
  ankle(dy = 0) { return this.pet.position.clone().add(V(0.3, dy, 0.55)); }
  start() {
    super.start();
    this.step = 'ice';
    this.ice.visible = true;
    this.ice.scale.setScalar(1);
    this.r.tell('resc_ice_put', '小鹿扭到脚啦！把冰块拖到脚上，冰一冰！');
    this.ringAt(this.ice.position.clone().add(V(0, 0.2, 0)), 1.2);
  }
  down(x, y) {
    const { r } = this;
    if (this.step === 'ice' && r.near(this.ice.position.clone().add(V(0, 0.2, 0)), x, y, 0.15)) { this.held = this.ice; this.to = this.ice.position.clone(); sfx.pop(); }
    else if (this.step === 'band' && r.near(this.roll.position.clone().add(V(0, 0.5, 0)), x, y, 0.15)) { this.held = this.roll; this.to = this.roll.position.clone(); sfx.pop(); }
  }
  move(x, y) { if (this.held) this.to = this.aim(x, y, 0.4, [-10, -1], [0, 4.4]); }
  up() { this.held = null; }
  hint() {
    if (this.step === 'ice') return { kind: 'swipe', a: this.ice.position.clone().add(V(0, 0.3, 0)), b: this.ankle(0.3) };
    if (this.step === 'band') return { kind: 'swipe', a: this.roll.position.clone().add(V(0, 0.5, 0)), b: this.ankle(0.3) };
    return null;
  }
  update(dt) {
    const { r } = this;
    if (this.step === 'send') { this.send(dt); }
    if (this.step === 'chill') {
      this.t += dt;
      // 敷在小鹿脚前外侧，避开白色肚皮，让孩子看清冰块真的贴到脚上了
      this.ice.position.lerp(this.ankle(0.18).add(V(0.35, 0, 0.42)), ease(dt, 12));
      this.ice.scale.setScalar(1.08);
      if (Math.random() < dt * 8) r.puff(this.ankle(0.5).x, 0.6, 1.0, 1, 0x9fdcff, 0.4, 1.8);
      if (this.t > 1.5) {
        this.ice.visible = false;
        this.roll.visible = true;
        this.step = 'band';
        this.ringAt(this.roll.position.clone().add(V(0, 0.5, 0)), 1.2);
        r.tell('resc_ice_ok', '冰好啦！把绷带拖到小鹿的脚上，包一包！');
      }
    }
    if (this.held) {
      this.dragTo(this.held, dt, this.held === this.ice ? 0.12 : 0.02);
      if (Math.hypot(this.held.position.x - this.pet.position.x - 0.3, this.held.position.z - this.pet.position.z - 0.55) < 0.85) {
        const which = this.held;
        this.held = null;
        if (which === this.ice) {
          sfx.ding();
          this.step = 'chill';
          this.t = 0;
          r.noRing?.();
          this.ring.visible = false;
          r.tell('resc_ice_chill', '好凉快！先冰一会儿！');
        } else {
          this.roll.visible = false;
          this.wrap.visible = true;
          sfx.ding();
          r.puff(this.ankle(0.5).x, 0.6, 0.7, 8, 0xffffff, 0.6);
          this.arrive('resc_ice_fin', '包好啦！小鹿去看医生啦！');
        }
      }
    }
    this.pet.rotation.z = Math.sin(r.time * 2) * 0.02;
    hop(this.pet, r.time, 0.02, 5);
    if (this.step === 'ice') this.pulseRing(this.ice.position.clone().add(V(0, 0.2, 0)), 1.2);
    else if (this.step === 'band') this.pulseRing(this.roll.position.clone().add(V(0, 0.5, 0)), 1.2);
  }
  pulseRing(v, k) { this.ring.visible = true; this.ring.position.copy(v); this.ring.userData.k = k; this.r.pulse(this.ring); }
}

/* ---- 12. 小狗中暑晕倒：拖到树荫 → 扇风 → 喝水 ---- */
class AmbHeat extends CareBase {
  constructor(r, call) {
    super(r, call);
    const s = this.scene;
    s.add(flat(15, 7.6, 0xd9e4b0, -1, -0.012, 2));
    s.add(tree('tree', 9.5, 5, -2.6), tree('pine', 7.5, -10, -9), tree('poplar', 8.5, 13, -9));
    // 树荫：一块深色的影子
    this.shade = new THREE.Mesh(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x3a4a30, transparent: true, opacity: 0.26 }));
    this.shade.scale.set(2.9, 1, 2.0);
    this.shade.position.set(4.6, 0.02, 0.9);
    s.add(this.shade);
    this.shadeAt = V(4.6, 0.9);
    this.pet = new THREE.Group();
    this.pet.add(animal('dog'));
    this.pet.position.set(-4.6, 0, 2.0);
    this.pet.rotation.z = -0.32;
    s.add(this.pet);
    this.fan = handFan();
    this.fan.position.set(6.4, 1.2, 1.4);
    this.fan.visible = false;
    s.add(this.fan);
    this.bowl = waterBowl();
    this.bowl.position.set(1.0, 0, 3.6);
    s.add(this.bowl);
    this.photo = { eye: [-2, 5, 15], look: [-1, 1.6, 0.8] };
    this.view = { look: [0.4, 1.8, 0.6], off: [0, 8, 25] };
  }
  mouth(dy = 0) { return this.pet.position.clone().add(V(0, dy, 0.7)); }
  start() {
    super.start();
    this.step = 'shade';
    this.r.tell('resc_heat_shade', '小狗热晕啦！把它拖到大树下的阴凉里！');
  }
  down(x, y) {
    const { r } = this;
    if (this.step === 'shade' && r.near(this.pet.position.clone().add(V(0, 1.1, 0)), x, y, 0.16)) { this.held = this.pet; this.to = this.pet.position.clone(); sfx.pop(); }
    else if (this.step === 'water' && r.near(this.bowl.position.clone().add(V(0, 0.2, 0)), x, y, 0.15)) { this.held = this.bowl; this.to = this.bowl.position.clone(); sfx.pop(); }
  }
  move(x, y) { if (this.held) this.to = this.aim(x, y, 0.2, [-6, 8], [0, 4.2]); }
  up() { this.held = null; }
  hint() {
    if (this.step === 'shade') return { kind: 'swipe', a: this.pet.position.clone().add(V(0, 1.2, 0)), b: V(this.shadeAt.x, 0.3, this.shadeAt.y) };
    if (this.step === 'fan') return { kind: 'hold', el: this.r.$('rHold') };
    if (this.step === 'water') return { kind: 'swipe', a: this.bowl.position.clone().add(V(0, 0.3, 0)), b: this.mouth(0.4) };
    return null;
  }
  update(dt) {
    const { r } = this;
    if (this.step === 'send') { this.send(dt); }
    if (this.held === this.pet) {
      this.dragTo(this.pet, dt, 0, 10);
      const d = Math.hypot(this.pet.position.x - this.shadeAt.x, this.pet.position.z - this.shadeAt.y);
      if (d < 1.3) {
        this.held = null;
        this.pet.position.set(this.shadeAt.x, 0, this.shadeAt.y);
        sfx.ding();
        this.step = 'fan';
        this.t = 0;
        this.fan.visible = true;
        r.hold('🌬');
        r.tell('resc_heat_fan', '到树荫下啦！按住大按钮，给它扇扇风！');
      }
    } else if (this.held === this.bowl) {
      this.dragTo(this.bowl, dt, 0, 12);
      if (Math.hypot(this.bowl.position.x - this.pet.position.x, this.bowl.position.z - this.pet.position.z - 0.9) < 0.9) {
        this.held = null;
        this.bowl.position.set(this.pet.position.x + 0.2, 0, this.pet.position.z + 1.0);
        sfx.ding();
        this.cheer = 1.5;
        r.puff(this.mouth(0.8).x, 0.5, 1.2, 6, 0x9fdcf7, 0.5);
        this.arrive('resc_heat_ok', '小狗醒过来啦！送它去医院检查一下！');
      }
    }
    if (this.step === 'fan') {
      if (r.holding) {
        this.t += dt / 2.3;
        this.fan.rotation.z = Math.sin(r.time * 14) * 0.55;
        if (Math.random() < dt * 10) r.puff(this.pet.position.x + 1.1, 1.4, 1.5, 1, 0xd6f2ff, 0.5);
        if (this.t >= 1) {
          r.unhold();
          this.fan.visible = false;
          this.step = 'water';
          this.pet.rotation.z = 0;
          this.ringAt(this.bowl.position.clone().add(V(0, 0.2, 0)), 1.2);
          r.tell('resc_heat_drink', '凉快多啦！把水碗拖给小狗喝口水！');
        }
      }
    }
    this.shade.material.opacity = this.step === 'shade' ? 0.3 + 0.16 * Math.sin(r.time * 5) : 0.26;
    this.cheer = Math.max(0, (this.cheer || 0) - dt);
    this.pet.rotation.z = lerp(this.pet.rotation.z, this.step === 'shade' ? -0.32 : 0, ease(dt, 5));
    if (this.cheer > 0) hop(this.pet, r.time, 0.35, 8);
    else if (this.step !== 'shade') hop(this.pet, r.time, 0.03, 5);
    if (this.step === 'water') this.pulseRing(this.bowl.position.clone().add(V(0, 0.2, 0)), 1.2);
    if (this.step === 'shade' || this.step === 'fan') { // 热得冒汗
      if (Math.random() < dt * 2) r.puff(this.pet.position.x + 0.4, 2.35, this.pet.position.z + 0.3, 1, 0xbfe6f7, 0.25, 1.2);
    }
  }
  pulseRing(v, k) { this.ring.visible = true; this.ring.position.copy(v); this.ring.userData.k = k; this.r.pulse(this.ring); }
}

/* ================= 13. 走失的小熊找妈妈（警车） ================= */
const SCARF = [0xe84848, 0x4d8fdc, 0xffd23c, 0x57b96b, 0xb07be0, 0xf58fb5];
class FindBear {
  constructor(r, call) {
    this.r = r;
    const s = (this.scene = place());
    s.add(road(-50, 50, -6, 6.6), flat(30, 14, 0xdde4b6, 0, -0.012, 1));
    s.add(tree('tree', 9, -15, -11), tree('poplar', 10, 16, -12), tree('pine', 8, 21, -9), tree('willow', 8, -21, -8));
    const photoColor = Math.floor(Math.random() * SCARF.length); // 照片上熊妈妈的围巾颜色
    const order = SCARF.map((c, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    this.mom = order.indexOf(photoColor); // 真正戴着这条围巾的熊所在位置
    // 六位戴围巾的熊站成一排，只有一位的围巾颜色和照片一样
    this.bears = SCARF.map((_, i) => {
      const g = new THREE.Group();
      const b = animal('bear');
      g.add(b);
      const col = SCARF[order[i]];
      g.add(model((bb) => {
        bb.box(1.06, 0.28, 0.62, col, 0, 1.36, 0.12, { r: 0.12, ink: 0.04 });
        bb.box(0.28, 0.78, 0.12, col, 0.42, 1.02, 0.44, { r: 0.06, ink: 0.04 });
        bb.box(0.26, 0.2, 0.12, col, -0.44, 1.22, 0.44, { r: 0.08, ink: 0.04 });
      }));
      g.position.set(-7.5 + i * 3.0, 0, -2.4 + (i % 2) * 0.4);
      g.rotation.y = (i - 2.5) * -0.05;
      s.add(g);
      return { g, base: g.position.clone(), col, shake: 0, skip: 0 };
    });
    this.baby = new THREE.Group();
    this.baby.add(animal('bear'));
    this.baby.scale.setScalar(0.62);
    this.baby.position.set(-9.4, 0, 3.0);
    s.add(this.baby);
    // 照片卡片：画着熊妈妈和她的围巾颜色
    this.card = new THREE.Group();
    const tex = canvasTex(320, 240, (x) => {
      x.fillStyle = '#fff6dd';
      x.beginPath(); x.roundRect(6, 6, 308, 228, 30); x.fill();
      x.lineWidth = 10; x.strokeStyle = '#17161d'; x.stroke();
      x.fillStyle = '#b07a4e';
      x.beginPath(); x.arc(118, 104, 58, 0, 7); x.fill();
      x.strokeStyle = '#17161d'; x.lineWidth = 7; x.stroke();
      [-1, 1].forEach((k) => { x.fillStyle = '#b07a4e'; x.beginPath(); x.arc(118 + k * 46, 52, 24, 0, 7); x.fill(); x.stroke(); });
      [-1, 1].forEach((k) => { x.fillStyle = '#26232b'; x.beginPath(); x.arc(118 + k * 23, 96, 8, 0, 7); x.fill(); });
      x.fillStyle = '#f0d6b4'; x.beginPath(); x.ellipse(118, 124, 30, 22, 0, 0, 7); x.fill();
      x.fillStyle = '#4a3030'; x.beginPath(); x.arc(118, 118, 9, 0, 7); x.fill();
      // 熊妈妈脖子上戴着对应颜色的围巾，旁边再放一块同色围巾色卡
      const scarfHex = '#' + new THREE.Color(SCARF[photoColor]).getHexString();
      x.fillStyle = scarfHex;
      x.beginPath(); x.roundRect(76, 146, 84, 24, 10); x.fill();
      x.lineWidth = 6; x.strokeStyle = '#17161d'; x.stroke();
      x.fillStyle = scarfHex;
      x.beginPath(); x.roundRect(132, 160, 22, 42, 8); x.fill(); x.stroke();
      x.fillStyle = scarfHex;
      x.fillRect(226, 78, 54, 96);
      x.beginPath(); x.arc(252, 180, 26, 0, 7); x.fill();
      x.lineWidth = 8; x.strokeStyle = '#17161d'; x.strokeRect(222, 74, 62, 104);
    });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.55), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
    this.card.add(p);
    this.card.position.set(-8.9, 4.5, 2.4);
    this.card.userData.billboard = true;
    this.card.visible = false;
    s.add(this.card);
    this.photo = { eye: [0, 4.6, 15], look: [0, 2.0, -1.6] };
    this.view = { look: [0, 2.2, 1.0], off: [0, 4.6, 26] };
    this.step = 'show';
    this.t = 0;
    this.miss = 0;
  }
  start() {
    this.ring = this.r.makeRing();
    this.step = 'show';
    this.t = 0;
    this.miss = 0;
    this.card.visible = true;
    this.r.tell('resc_find_look', '小熊和妈妈走散啦！先记住照片里，妈妈的围巾是什么颜色！');
    this.r.after(3.8, () => {
      if (this.step !== 'show') return;
      this.card.visible = false;
      this.step = 'pick';
      this.r.tell('resc_find_pick', '点一点围巾颜色一样的那位，就是熊妈妈！');
    });
  }
  down(x, y) {
    if (this.step !== 'pick') return;
    const r = this.r;
    let best = null;
    this.bears.forEach((b, i) => {
      const [a, c] = r.screen(b.base.clone().add(V(0, 1.5, 0)));
      const d = Math.hypot(a - x, c - y);
      if (!best || d < best.d) best = { i, d };
    });
    if (!best || best.d > Math.max(95, window.innerWidth * 0.1)) return;
    const b = this.bears[best.i];
    if (best.i === this.mom) {
      sfx.ding();
      b.jump = 1.4;
      this.step = 'reunite';
      this.t = 0;
      r.tell('resc_find_ok', '找到妈妈啦！小熊真开心！');
      return;
    }
    this.miss++;
    b.shake = 0.6;
    sfx.nope();
    r.tell('resc_find_wrong', '围巾颜色不一样哦，看看照片再找一找！');
    if (this.miss >= 2) {
      this.card.visible = true;
      r.after(2.6, () => { this.card.visible = false; });
    }
  }
  hint() { return null; }
  update(dt) {
    const { r } = this;
    this.t += dt;
    this.bears.forEach((b, i) => {
      b.shake = Math.max(0, b.shake - dt);
      b.g.rotation.z = Math.sin(b.shake * 38) * 0.12 * b.shake;
      const lively = i === this.mom && this.step === 'reunite';
      if (b.jump > 0) { b.jump = Math.max(0, b.jump - dt); b.g.position.y = Math.abs(Math.sin((1.4 - b.jump) * 9)) * 0.5; }
      else hop(b.g, r.time + i * 0.7, r.phase === 'play' ? 0.06 : 0.5, 5);
    });
    if (this.step === 'reunite') {
      const mom = this.bears[this.mom].base;
      const k = smoothstep(this.t, 0.1, 1.6);
      this.baby.position.set(lerp(-9.4, mom.x + 1.5, k), Math.abs(Math.sin(this.t * 10)) * 0.35 * (1 - k), lerp(3.0, mom.z + 1.1, k));
      this.baby.rotation.y = lerp(0, 0.5, k);
      if (this.t > 1.9 && !this.over) { this.over = true; r.finish('resc_find_done', '小熊和妈妈团聚啦！'); }
    } else {
      hop(this.baby, r.time, this.step === 'show' ? 0.3 : 0.08, 6);
    }
    // 照片卡片在左上角轻轻晃
    this.card.position.y = 4.5 + Math.sin(r.time * 2.2) * 0.08;
  }
}

/* ================= 14. 井盖不见了（警车） ================= */
class Manhole {
  constructor(r, call) {
    this.r = r;
    const s = (this.scene = place());
    s.add(road(-70, 70, 0, 8), flat(6.2, 8, 0x9ea3a8, 0, -0.01, 0));
    const shop = fullHouse('school', 'yellow');
    shop.position.set(-13, 0, -11);
    s.add(shop, tree('tree', 8, 12, -11), tree('poplar', 9, 20, -12), tree('pine', 8, -22, -10), tree('willow', 8, 5, -12));
    // 井口和旁边的井盖
    this.hole = V(0, 0, -0.4);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(1.05, 30).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x26262b }));
    hole.position.set(this.hole.x, 0.012, this.hole.z);
    const rim = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.38, 30).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x878a8f }));
    rim.position.set(this.hole.x, 0.014, this.hole.z);
    s.add(hole, rim);
    s.add(model((b) => { b.cyl('y', 1.15, 0.1, 0x6f7176, 3.6, 0.06, 3.1, { ink: 0.04 }); b.cyl('y', 0.9, 0.12, 0x8a8d92, 3.6, 0.06, 3.1, { ink: 0.02 }); }));
    // 三个警示锥：先放在路边，一个一个围到井口旁
    this.slots = [V(-1.95, 0, -1.5), V(1.95, 0, -1.5), V(0, 0, 1.35)];
    this.from = [V(-3.6, 0, 4.0), V(-1.7, 0, 4.1), V(0.2, 0, 4.0)];
    this.cones = this.slots.map((to, i) => {
      const m = coneProp();
      m.position.copy(this.from[i]);
      s.add(m);
      return { m, from: this.from[i].clone(), to: to.clone(), placed: false, k: 0 };
    });
    this.cars = [];
    this.passed = 0;
    this.photo = { eye: [-3, 6.2, 13], look: [0, 0.6, 0.2] };
    this.view = { look: [0, 1.5, 0.2], off: [0, 10, 21] };
    this.step = 'cones';
  }
  start() {
    this.ring = this.r.makeRing();
    this.step = 'cones';
    this.n = 0;
    this.r.count(3);
    this.r.tell('resc_man_cones', '井盖不见啦！点一点警示锥，把坑口围起来！');
  }
  conePos(c) { return c.m.position.clone().add(V(0, 0.6, 0)); }
  down(x, y) {
    const { r } = this;
    if (this.step === 'cones') {
      const c = this.cones.find((q) => !q.placed && r.near(this.conePos(q), x, y, 0.13));
      if (!c) return;
      c.placed = true;
      c.moving = true;
      this.n++;
      sfx.pop();
      r.counted(this.n);
      r.puff(c.m.position.x, 0.5, c.m.position.z, 4, 0xffd23c, 0.5);
      if (this.n === 3) {
        r.count(0);
        this.step = 'cars';
        r.after(1.1, () => { r.count(3); r.tell('resc_man_wave', '围好啦！汽车开过来啦，点一点汽车，指挥它绕过去！'); this.spawn(); });
      }
    } else if (this.step === 'cars') {
      const c = this.cars.find((q) => q.state === 'wait');
      if (c && r.near(V(c.x, 1.4, c.z), x, y, 0.16)) {
        c.state = 'pass';
        sfx.whistle();
        r.counted(this.passed + 1);
        r.tell('resc_man_go', '对啦！慢慢绕过去！');
      }
    }
  }
  spawn() { this.cars.push({ m: makeTrafficCar([3, 6, 1][this.passed % 3]), x: -34, z: -0.4, state: 'come', yaw: 0 }); this.scene.add(this.cars[this.cars.length - 1].m); }
  hint() {
    if (this.step === 'cones') { const c = this.cones.find((q) => !q.placed); return c && { kind: 'tap', a: this.conePos(c) }; }
    const c = this.cars.find((q) => q.state === 'wait');
    return c && { kind: 'tap', a: V(c.x, 1.5, c.z) };
  }
  update(dt) {
    const { r } = this;
    const live = r.phase === 'play';
    for (const c of this.cones) {
      if (!c.moving) continue;
      c.k = Math.min(1, c.k + dt / 0.45);
      c.m.position.lerpVectors(c.from, c.to, smoothstep(c.k, 0, 1));
      c.m.position.y = Math.sin(c.k * Math.PI) * 1.1;
      if (c.k >= 1) { c.moving = false; c.m.position.copy(c.to); sfx.ding(); }
    }
    for (const c of this.cars) {
      if (c.state === 'come') {
        const want = clamp((-7.1 - c.x) * 1.8, 0, 9);
        c.v = lerp(c.v ?? 9, want, ease(dt, 4));
        c.x += c.v * dt;
        if (c.x > -7.1) { c.x = -7.1; c.state = 'wait'; sfx.beep(); }
      } else if (c.state === 'wait') {
        c.wait = 0.1 + 0.05 * Math.sin(r.time * 6);
      } else if (c.state === 'pass') {
        c.x += 8.5 * dt;
        const g = Math.exp(-Math.pow(c.x / 3.2, 2));
        c.z = -0.4 + 3.3 * g;
        const dz = -2 * 3.3 * (c.x / (3.2 * 3.2)) * g;
        c.yaw = -Math.atan2(dz, 1);
        if (c.x > 17) {
          c.state = 'gone';
          c.m.visible = false;
          this.passed++;
          if (this.passed >= 3) {
            if (!this.over) { this.over = true; r.count(0); r.after(0.5, () => r.finish('resc_man_ok', '汽车都安全绕过去啦！')); }
          } else r.after(0.7, () => { this.cars = this.cars.filter((q) => q !== c); this.scene.remove(c.m); if (live) this.spawn(); });
        }
      }
      c.m.position.set(c.x, c.state === 'wait' ? 0 : Math.abs(Math.sin(r.time * 9 + c.x)) * 0.04, c.z);
      c.m.rotation.y = c.yaw;
    }
    if (this.step === 'cones') {
      const c = this.cones.find((q) => !q.placed);
      if (c) { this.ring.visible = true; this.ring.position.copy(this.conePos(c)); this.ring.userData.k = 1.0; r.pulse(this.ring); }
      else this.ring.visible = false;
    } else if (this.step === 'cars') {
      const c = this.cars.find((q) => q.state === 'wait');
      if (c) { this.ring.visible = true; this.ring.position.set(c.x, 1.5, c.z); this.ring.userData.k = 1.4; r.pulse(this.ring); } else this.ring.visible = false;
    } else this.ring.visible = false;
  }
}

/* ================= 15. 大雾天路口（警车） ================= */
class Fog {
  constructor(r, call) {
    this.r = r;
    const s = (this.scene = place());
    s.add(road(-80, 80, 0, 7.6));
    const side = road(-70, 70, 0, 6.8);
    side.rotation.y = Math.PI / 2;
    side.position.set(0, -0.004, 0);
    s.add(side, flat(7.6, 7.6, 0x9ea3a8, 0, -0.008, 0));
    const shop = fullHouse('bakery', 'blue');
    shop.position.set(-13, 0, -11.5);
    s.add(shop, tree('tree', 8, 11, -11), tree('poplar', 9, 19, -12), tree('pine', 8, -22, -10), tree('willow', 8, -5, -12));
    this.fog = new THREE.Fog(0xe6eef1, 9, 42);
    s.fog = this.fog;
    this.photo = { eye: [-4, 6.5, 14], look: [0, 0.8, 0] };
    this.view = { look: [0, 1.6, 0.4], off: [0, 9, 24] };
    this.step = 'lights';
    this.k = 0;
    this.cars = [];
    this.passed = 0;
  }
  start() {
    this.ring = this.r.makeRing();
    const c = (this.cop = this.r.take('police', 5.6));
    Object.assign(c, { x: 6.6, z: 5.0, yaw: 2.7, q: 0 });
    this.step = 'lights';
    this.k = 0;
    this.r.tell('resc_fog_light', '雾太大啦！点一点警车，把警灯和雾灯都打开！');
  }
  down(x, y) {
    const { r } = this;
    if (this.step === 'lights') {
      if (r.near(V(this.cop.x, 1.6, this.cop.z), x, y, 0.17)) {
        this.step = 'on';
        this.t = 0;
        sfx.click();
        r.say('resc_fog_on', '警灯打开啦！');
        r.after(0.9, () => {
          this.step = 'guide';
          r.count(3);
          r.tell('resc_fog_go', '灯亮啦！点一点开过来的汽车，一辆一辆带它们过去！');
          this.spawn();
        });
      }
    } else if (this.step === 'guide') {
      const c = this.cars.find((q) => q.state === 'wait');
      if (c && r.near(V(c.x, 1.3, c.z), x, y, 0.16)) {
        c.state = 'pass';
        sfx.honk();
        r.counted(this.passed + 1);
      }
    }
  }
  spawn() { const m = makeTrafficCar([2, 5, 8][this.passed % 3]); m.position.set(-46, 0, -1.7); this.scene.add(m); this.cars.push({ m, x: -46, z: -1.7, state: 'come', v: 7 }); }
  hint() {
    if (this.step === 'lights') return { kind: 'tap', a: V(this.cop.x, 1.8, this.cop.z) };
    const c = this.cars.find((q) => q.state === 'wait');
    return c && { kind: 'tap', a: V(c.x, 1.5, c.z) };
  }
  update(dt) {
    const { r, cop } = this;
    // 开灯以后雾慢慢变薄
    const want = this.step === 'lights' ? 0 : 1;
    this.k = lerp(this.k, want, ease(dt, 1.6));
    this.fog.near = lerp(9, 26, this.k);
    this.fog.far = lerp(42, 130, this.k);
    cop.q = lerp(cop.q, this.step === 'lights' ? 0.12 : 1, ease(dt, 4));
    r.pose(cop, dt);
    if (this.step !== 'lights') r.siren(dt);
    for (const c of this.cars) {
      if (c.state === 'come') {
        const wantV = clamp((-6.2 - c.x) * 1.5, 0, 7);
        c.v = lerp(c.v, wantV, ease(dt, 3));
        c.x += c.v * dt;
        if (c.x >= -6.3) { c.x = -6.3; c.state = 'wait'; sfx.beep(); }
      } else if (c.state === 'pass') {
        c.v = lerp(c.v ?? 7, 10, ease(dt, 2));
        c.x += c.v * dt;
        if (c.x > 24) {
          c.state = 'gone';
          c.m.visible = false;
          this.passed++;
          if (this.passed >= 3) {
            if (!this.over) { this.over = true; r.count(0); r.after(0.5, () => r.finish('resc_fog_ok', '大家都平平安安开过去啦！')); }
          } else r.after(0.8, () => { this.cars = this.cars.filter((q) => q !== c); this.scene.remove(c.m); if (r.phase === 'play') this.spawn(); });
        }
      }
      c.m.position.set(c.x, Math.abs(Math.sin(r.time * 8 + c.x)) * 0.04 * Math.min(1, c.v / 4), c.z);
    }
    if (this.step === 'lights') { this.ring.visible = true; this.ring.position.set(cop.x, 1.9, cop.z); this.ring.userData.k = 1.5; r.pulse(this.ring); }
    else if (this.step === 'guide') {
      const c = this.cars.find((q) => q.state === 'wait');
      if (c) { this.ring.visible = true; this.ring.position.set(c.x, 1.4, c.z); this.ring.userData.k = 1.4; r.pulse(this.ring); } else this.ring.visible = false;
    } else this.ring.visible = false;
  }
}

/* ================= 17. 大树倒在路中间（清障车） ================= */
class PullTree {
  constructor(r, call) {
    this.r = r;
    const s = (this.scene = place());
    s.add(road(-70, 70, 0, 8), flat(16, 8, 0xcfd9a8, -22, -0.014, -3));
    const h = fullHouse('cabin', 'blue');
    h.position.set(-24, 0, -11);
    s.add(h, tree('tree', 8, -15, -12), tree('willow', 8, -6, -13), tree('poplar', 9.5, 8, -12), tree('pine', 8, 17, -12), tree('tree', 8, 26, -13), tree('poplar', 9, 35, -12), tree('willow', 8, 60, -13));
    this.tree = fallenTreeProp();
    this.tree.position.set(-0.3, 0, 0.2);
    this.tree.rotation.y = -0.5;
    s.add(this.tree);
    this.pal = animal(call.who || 'bunny');
    this.pal.position.set(-11, 0, 5.0);
    s.add(this.pal);
    // 停车格
    const bay = new THREE.Group();
    this.bayMat = new THREE.MeshBasicMaterial({ color: 0xffd23c, transparent: true });
    const bar = (w, d, x, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), this.bayMat); m.position.set(x, 0.02, z); bay.add(m); };
    for (let i = 0; i < 6; i++) [-1, 1].forEach((k) => bar(0.8, 0.26, -3.2 + i * 1.3, k * 1.9));
    [-1, 1].forEach((k) => [-1.2, 0, 1.2].forEach((z) => bar(0.26, 0.7, k * 3.8, z)));
    this.bay = bay;
    bay.visible = false;
    s.add(bay);
    this.rope = ropeMesh();
    this.rope.visible = false;
    s.add(this.rope);
    this.photo = { eye: [-4, 4.6, 13], look: [-0.5, 1.6, 0.2] };
    this.view = { look: [0, 1.9, 0], off: [0, 8, 24] };
    this.step = 'come';
    this.t = 0;
  }
  start() {
    const c = (this.car = this.r.take('tow', 8));
    Object.assign(c, { x: 26, z: 3.2, q: 1 });
    this.k = c.k;
    this.attachLocal = V(4.25, 0.6, 0.2);
    this.attach0 = this.attachWorld();
    this.dock = this.attach0.x + 4.5 * this.k;
    this.bay.position.set(this.dock - 1 * this.k, 0, this.attach0.z);
    this.goal = V(13, 0, 3.2);
    this.ring = this.r.makeRing();
    this.r.tell('resc_tree_back', '大树倒在路中间啦！');
  }
  attachWorld() {
    const p = this.attachLocal.clone().applyEuler(new THREE.Euler(0, this.tree.rotation.y, 0));
    return V(this.tree.position.x + p.x, 0.7, this.tree.position.z + p.z);
  }
  down(x, y) {
    const { r } = this;
    if (this.step === 'back') this.last = r.spot(x, y, 'y', 1);
    else if (this.step === 'hook' && r.near(hookWorld(this.car), x, y, 0.15)) {
      this.step = 'pull';
      this.rope.visible = true;
      sfx.click();
      sfx.ding();
      this.ring.visible = false;
      r.hold('➜');
      r.tell('resc_tree_pull', '挂好啦！按住大按钮，把大树拖到路边！');
    }
  }
  move(x, y) {
    if (this.step !== 'back' || !this.last) return;
    const p = this.r.spot(x, y, 'y', 1);
    this.goal.x = clamp(this.goal.x + p.x - this.last.x, this.dock, 12);
    this.goal.z = clamp(this.goal.z + p.z - this.last.z, 1.4, 4.2);
    this.last = p;
  }
  up() { this.last = null; }
  hint() {
    const c = this.car;
    if (this.step === 'back') return { kind: 'swipe', a: V(c.x, 1.6, c.z), b: V(this.dock, 1.6, 3.3) };
    if (this.step === 'hook') return { kind: 'tap', a: hookWorld(c) };
    if (this.step === 'pull') return { kind: 'hold', el: this.r.$('rHold') };
    return null;
  }
  update(dt) {
    const { r, car: c } = this;
    this.t += dt;
    if (this.step === 'come') {
      c.x = lerp(c.x, 12.5, ease(dt, 2));
      if (c.x < 12.9) { this.step = 'back'; this.bay.visible = true; this.goal.set(c.x, 0, c.z); r.unhold(); r.tell('resc_tree_back', '拖一拖，把车倒到大树旁边！'); }
    } else if (this.step === 'back') {
      const zDock = this.attach0.z;
      const near = smoothstep(5.5 - (c.x - this.dock), 0, 4);
      if (this.last || near > 0.5) this.goal.z = lerp(this.goal.z, zDock, ease(dt, 1.2 + near * 3));
      const ox = c.x;
      c.x = toward(c.x, this.goal.x, dt * 5.5);
      c.z = toward(c.z, this.goal.z, dt * 3);
      c.yaw = lerp(c.yaw, ox - c.x > 0.01 ? clamp((c.z - zDock) * 0.06, -0.16, 0.16) : 0, ease(dt, 4));
      if (ox - c.x > 0.01 && (this.beep = (this.beep || 0) - dt) < 0) { this.beep = 0.5; sfx.beep(); }
      if (c.x - this.dock < 0.8 && Math.abs(c.z - zDock) < 0.8) {
        this.goal.set(this.dock, 0, zDock);
        if (c.x - this.dock < 0.06 && Math.abs(c.z - zDock) < 0.06) {
          c.z = zDock;
          this.step = 'hook';
          this.bay.visible = false;
          sfx.ding();
          r.tell('resc_tree_hook', '对准啦！点一点亮亮的钩子，把绳子挂上！');
        }
      }
      c.q = 1;
    } else if (this.step === 'hook') {
      this.ring.visible = true;
      this.ring.position.copy(hookWorld(c));
      this.ring.userData.k = 0.9;
      r.pulse(this.ring);
      c.q = 1;
    } else if (this.step === 'pull') {
      if (r.holding) {
        const from = this.dock;
        c.x = Math.min(this.dock + 11.5, c.x + dt * 2.3);
        c.z = lerp(c.z, 3.55, ease(dt, 1.4)); // 往路边靠，把树拖到路肩上
        const k = clamp((c.x - from) / 11.5, 0, 1);
        this.tree.rotation.y = lerp(-0.5, 0, smoothstep(k, 0, 0.6));
        c.q = 0.8 + Math.sin(r.time * 6) * 0.08;
        if (Math.random() < dt * 8) r.puff(this.tree.position.x + Math.sin(r.time) * 2, 0.4, this.tree.position.z + 2, 1, 0xd9cba8, 0.5);
        if (k >= 1) {
          r.unhold();
          this.step = 'done';
          sfx.ding();
          r.after(0.8, () => r.finish('resc_tree_ok', '大树拖走啦，马路通啦！'));
        }
      }
    }
    if (this.step === 'hook' || this.step === 'pull' || this.step === 'done') this.followTree(dt);
    if (this.rope.visible && this.step !== 'back') stretch(this.rope, hookWorld(c), this.attachWorld());
    r.pulse(this.ring);
    this.bayMat.opacity = 0.65 + Math.sin(r.time * 6) * 0.35;
    hop(this.pal, r.time, 0.12, 5);
    r.pose(c, dt);
  }
  // 挂上以后：大树的挂钩点跟着拖车钩子走（慢慢跟过去，不跳）
  followTree(dt) {
    const h = hookWorld(this.car);
    const p = this.attachLocal.clone().applyEuler(new THREE.Euler(0, this.tree.rotation.y, 0));
    const k = this.step === 'hook' ? 1 : ease(dt, 6);
    this.tree.position.x = lerp(this.tree.position.x, h.x - p.x, k);
    this.tree.position.z = lerp(this.tree.position.z, h.z - p.z, k);
  }
}

/* ================= 18. 小象陷进泥坑（清障车） ================= */
class MudElephant {
  constructor(r, call) {
    this.r = r;
    const s = (this.scene = place());
    s.add(road(-70, 70, 0, 8), flat(18, 10, 0xd8cfa8, -6, -0.014, -4));
    s.add(tree('tree', 8, -18, -12), tree('willow', 8, -7, -12), tree('poplar', 9.5, 12, -12), tree('pine', 8, 21, -12), tree('tree', 8, 30, -13));
    // 泥坑
    const mud = new THREE.Mesh(new THREE.CircleGeometry(1, 30).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x7a5a3c }));
    mud.scale.set(2.6, 1, 1.9);
    mud.position.set(2.4, 0.02, 0.2);
    const rim = new THREE.Mesh(new THREE.CircleGeometry(1, 30).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x9a7850 }));
    rim.scale.set(3.0, 1, 2.3);
    rim.position.set(2.4, 0.012, 0.2);
    s.add(rim, mud);
    this.mud = mud;
    this.ely = (this.elephant = elephantProp());
    this.elephant.position.set(2.4, -0.72, 0.2);
    s.add(this.elephant);
    this.pal = animal(call.who || 'bunny');
    this.pal.position.set(-6.5, 0, 4.8);
    s.add(this.pal);
    this.rope = ropeMesh();
    this.rope.visible = false;
    s.add(this.rope);
    this.photo = { eye: [-2, 4.4, 13], look: [2.4, 1.4, 0.2] };
    this.view = { look: [2, 1.8, 0.2], off: [0, 8, 24] };
    this.step = 'come';
    this.p = 0;
  }
  start() {
    const c = (this.car = this.r.take('tow', 8));
    Object.assign(c, { x: 26, z: 1.6, q: 1 });
    this.k = c.k;
    this.ring = this.r.makeRing();
    this.r.tell('resc_mud_hook', '小象陷进泥坑啦！');
  }
  attachWorld() { return this.elephant.position.clone().add(V(-0.9, 1.2, -0.2)); }
  down(x, y) {
    const { r } = this;
    if (this.step === 'hook' && r.near(hookWorld(this.car), x, y, 0.15)) {
      this.step = 'pull';
      this.rope.visible = true;
      sfx.click();
      sfx.ding();
      this.ring.visible = false;
      r.hold('➜');
      r.tell('resc_mud_pull', '挂好啦！按住大按钮，把小象拉出来！');
    }
  }
  hint() {
    if (this.step === 'hook') return { kind: 'tap', a: hookWorld(this.car) };
    if (this.step === 'pull') return { kind: 'hold', el: this.r.$('rHold') };
    return null;
  }
  update(dt) {
    const { r, car: c } = this;
    if (this.step === 'come') {
      c.x = lerp(c.x, 9.8, ease(dt, 2));
      c.q = 1;
      r.siren(dt);
      if (c.x < 10.4) { this.step = 'hook'; r.tell('resc_mud_hook', '点一点亮亮的钩子，把绳子挂好！'); }
    } else if (this.step === 'hook') {
      c.q = lerp(c.q, 0.5, ease(dt, 3));
      this.ring.visible = true;
      this.ring.position.copy(hookWorld(c));
      this.ring.userData.k = 0.9;
      r.pulse(this.ring);
    } else if (this.step === 'pull') {
      if (r.holding) {
        this.p = Math.min(1, this.p + dt / 3.2);
        c.x = 9.8 + 5.4 * this.p;
        c.q = 0.6 + Math.sin(r.time * 8) * 0.15;
        this.elephant.position.x = 2.4 + 4.6 * this.p;
        this.elephant.position.y = -0.72 + 0.78 * smoothstep(this.p, 0.35, 1);
        this.elephant.rotation.z = Math.sin(r.time * 9) * 0.05 * (1 - this.p);
        if (Math.random() < dt * 10) r.puff(this.elephant.position.x - 1, 0.35, 0.4, 2, 0x7a5a3c, 0.5);
        if (this.p >= 1) {
          r.unhold();
          this.step = 'done';
          sfx.ding();
          sfx.honk();
          r.puff(this.elephant.position.x, 0.8, 0.5, 10, 0x9a7850, 0.8);
          r.after(0.8, () => r.finish('resc_mud_ok', '小象出来啦！泥坑真调皮！'));
        }
      }
    }
    if (this.step === 'done') {
      this.elephant.position.y = 0.02 + Math.abs(Math.sin(r.time * 8)) * 0.22;
      this.elephant.rotation.z = Math.sin(r.time * 12) * 0.06;
    }
    if (this.rope.visible) stretch(this.rope, hookWorld(c), this.attachWorld());
    r.pulse(this.ring);
    hop(this.pal, r.time, r.phase === 'play' ? 0.12 : 0.6, 6);
    r.pose(c, dt);
  }
}

/* ================= 19. 落石堵住山路（挖掘机） ================= */
class Rockslide {
  constructor(r, call) {
    this.r = r;
    const s = (this.scene = place());
    s.add(road(-70, 70, 0, 8));
    // 山坡：后面几块大岩壁
    s.add(model((b) => {
      [[-18, -12, 5.2], [-8, -14, 6], [3, -15, 6.6], [14, -13, 5.4], [24, -12, 4.8]].forEach(([x, z, r2]) => b.add(new THREE.IcosahedronGeometry(r2, 1), 0xa8a095, { at: [x, r2 * 0.55, z], rot: [x, z, 0], ink: 0.05, shade: 0.18 }));
    }));
    s.add(tree('pine', 8, -16, -6), tree('pine', 7.5, -4, -7), tree('pine', 8, 10, -7), tree('pine', 7.5, 22, -6), tree('tree', 8, 32, -9));
    this.rocks = [[0.2, 1.15, 0.7, 0x9c9388], [2.5, 0.86, -0.7, 0xb0a698], [4.4, 0.95, 0.6, 0xa39a8c], [-1.8, 0.72, 1.8, 0xb3a99b]].map(([x, r2, z, col], i) => {
      const m = rockProp(r2, col);
      m.position.set(x, 0, z);
      m.rotation.y = i * 0.7;
      s.add(m);
      return { m, r: r2, home: m.position.clone(), fly: null, gone: false };
    });
    this.photo = { eye: [-5, 5.6, 14], look: [1.6, 1.0, 0] };
    this.view = { look: [1.2, 1.8, 0], off: [0, 8.6, 25] };
    this.step = 'come';
    this.n = 0;
  }
  start() {
    const ex = (this.ex = this.r.take('excavator', 8.6));
    Object.assign(ex, { x: -18, z: 2.6, q: 0.1 });
    const dp = (this.dump = this.r.take('dump', 8.4));
    Object.assign(dp, { x: 14.5, z: 1.4, q: 0.02 });
    this.to = V(11.6, 2.6, 1.4);
    this.ring = this.r.makeRing();
    this.r.tell('resc_rock_go', '石头堵住山路啦！点一点亮亮的石头，把它们搬走！');
  }
  down(x, y) {
    if (this.step !== 'play') return;
    const { r } = this;
    let best = null;
    this.rocks.forEach((q, i) => {
      if (q.gone || q.fly) return;
      const p = q.m.position.clone().add(V(0, q.r, 0));
      const [a, b] = r.screen(p);
      const d = Math.hypot(a - x, b - y);
      if (!best || d < best.d) best = { q, i, d };
    });
    if (!best || best.d > Math.max(95, window.innerWidth * 0.11)) return;
    best.q.fly = { t: 0, from: best.q.m.position.clone() };
    sfx.pop();
    r.puff(best.q.position ? 0 : best.q.m.position.x, 0.6, 0.4, 8, 0xd9cba8, 0.7);
    this.ex.kick = 0.6;
  }
  hint() {
    const q = this.rocks.find((k) => !k.gone && !k.fly);
    return q && { kind: 'tap', a: q.m.position.clone().add(V(0, q.r, 0)) };
  }
  update(dt) {
    const { r, ex, dump } = this;
    if (this.step === 'come') {
      ex.x = lerp(ex.x, -7.8, ease(dt, 2));
      if (ex.x > -8.6) { this.step = 'play'; r.tell('resc_rock_go', '点一点亮亮的石头，装进自卸车！'); }
    }
    this.ex.kick = Math.max(0, (this.ex.kick || 0) - dt);
    ex.q = lerp(ex.q, this.ex.kick > 0 ? 0.75 : 0.12, ease(dt, 6));
    r.pose(ex, dt);
    dump.q = 0.02;
    r.pose(dump, dt);
    let left = 0;
    for (const q of this.rocks) {
      if (q.gone) continue;
      if (q.fly) {
        q.fly.t += dt / 0.75;
        const k = Math.min(1, q.fly.t);
        const p = q.fly.from.clone().lerp(this.to, smoothstep(k, 0, 1));
        p.y += Math.sin(k * Math.PI) * 3.2;
        q.m.position.copy(p);
        q.m.rotation.x += dt * 4;
        q.m.rotation.z += dt * 3;
        if (k >= 1) {
          q.gone = true;
          q.m.visible = false;
          this.n++;
          sfx.bonk();
          r.counted(this.n);
          r.puff(this.to.x, 2.6, this.to.z, 6, 0xd9cba8, 0.6);
          if (this.n === this.rocks.length) {
            this.step = 'clear';
            r.count(0);
            r.after(0.8, () => r.finish('resc_rock_ok', '山路通啦！可以出发啦！'));
          }
        }
      } else { left++; hop(q.m, r.time + q.r, 0.02, 3); }
    }
    if (this.step === 'play') {
      const q = this.rocks.find((k) => !k.gone && !k.fly);
      if (q) { this.ring.visible = true; this.ring.position.copy(q.m.position).add(V(0, q.r + 0.2, 0)); this.ring.userData.k = q.r * 1.6; r.pulse(this.ring); } else this.ring.visible = false;
    } else this.ring.visible = false;
  }
}

/* ================= 20. 小桥破了个洞（搅拌车） ================= */
class Bridge {
  constructor(r, call) {
    this.r = r;
    const s = (this.scene = place());
    s.add(flat(10, 90, 0x6fc3e6, 0, -0.03, 0), flat(1.4, 90, 0xe0d2ac, -5.0, -0.032, 0), flat(1.4, 90, 0xe0d2ac, 5.0, -0.032, 0));
    s.add(road(-70, -5.4, 0, 7.4), road(5.4, 70, 0, 7.4));
    s.add(tree('tree', 8, -14, -11), tree('willow', 8, 13, -11), tree('poplar', 9, -21, -12), tree('pine', 8, 20, -10));
    // 小桥：桥面、栏杆、桥洞（破的洞）
    this.deckY = 0.32;
    s.add(model((b) => {
      b.box(12, 0.32, 5.4, 0xb98a52, 0, 0.16, 0, { r: 0.1, ink: 0.05 });
      for (let i = -5; i <= 5; i++) b.box(0.14, 0.04, 5.2, 0x9a6f40, i * 1.05, 0.335, 0, { ink: 0 });
      [-1, 1].forEach((k) => {
        for (let i = -5; i <= 5; i += 2) b.box(0.18, 1.05, 0.18, 0x9a6f40, i, 0.85, k * 2.55, { r: 0.05, ink: 0.04 });
        b.box(10.8, 0.16, 0.18, 0x9a6f40, 0, 1.38, k * 2.55, { r: 0.05, ink: 0.04 });
      });
      [-1, 1].forEach((k) => b.box(1.2, 1.2, 4.4, 0x8f9096, k * 3.6, -0.5, 0, { r: 0.08, ink: 0.04 }));
    }));
    const hole = new THREE.Mesh(new THREE.CircleGeometry(1.18, 30).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x3b3a3d }));
    hole.position.set(0, 0.342, 0);
    s.add(hole);
    this.fill = new THREE.Mesh(new THREE.CircleGeometry(1.24, 30).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x9c978e }));
    this.fill.position.set(0, 0.35, 0);
    this.fill.scale.setScalar(0.001);
    s.add(this.fill);
    this.pet = new THREE.Group();
    ['bunny', 'bear', 'cat'].forEach((k) => { const m = animal(k); m.scale.setScalar(0.9); this.pet.add(m); });
    this.pet.visible = false;
    s.add(this.pet);
    this.stream = ropeMesh();
    this.stream.scale.set(2.4, 1, 2.4);
    this.stream.visible = false;
    s.add(this.stream);
    this.photo = { eye: [-2.5, 5.4, 14], look: [0, 0.8, 0] };
    this.view = { look: [0, 1.8, 0.2], off: [0, 8.4, 24] };
    this.step = 'come';
    this.p = 0;
    this.t = 0;
  }
  start() {
    const c = (this.car = this.r.take('mixer', 8));
    Object.assign(c, { x: 18, z: 0.4, q: 0.2 });
    this.k = c.k;
    // 把出料槽口对准桥上的破洞
    c.rig.root.updateMatrixWorld(true);
    const ch = c.rig.builders.find((b) => b.id === 'chute').group;
    const mouth = ch.localToWorld(V(-5.6, 1.35, 0));
    this.stopX = 0.25 - mouth.x; // 车停在桥右边，出料槽正好对着桥洞
    this.mouthLocal = ch.worldToLocal(V(0.15, 1.35, 0));
    this.ring = this.r.makeRing();
    this.r.tell('resc_bridge_pour', '小桥破了个洞！');
  }
  mouth() { this.car.rig.root.updateMatrixWorld(true); return this.car.rig.builders.find((b) => b.id === 'chute').group.localToWorld(this.mouthLocal.clone()); }
  hint() {
    if (this.step === 'pour') return { kind: 'hold', el: this.r.$('rHold') };
    return null;
  }
  update(dt) {
    const { r, car: c } = this;
    this.t += dt;
    if (this.step === 'come') {
      c.x = lerp(c.x, this.stopX, ease(dt, 2));
      c.q = 0.3;
      if (c.x - this.stopX < 0.25) {
        c.x = this.stopX;
        this.step = 'pour';
        r.hold('⬇');
        r.tell('resc_bridge_pour', '按住大按钮，往洞里浇水泥！');
      }
    } else if (this.step === 'pour') {
      if (r.holding) {
        c.q = 0.9;
        this.p = Math.min(1, this.p + dt / 3);
        this.fill.scale.setScalar(Math.max(0.001, this.p));
        this.fill.position.y = 0.35 + (1 - this.p) * 0.03;
        this.stream.visible = true;
        stretch(this.stream, this.mouth(), V(0, 0.42, 0.05));
        if (Math.random() < dt * 10) r.puff(0, 0.5, 0.3, 1, 0xc9c4b9, 0.45, 1.8);
        if (Math.random() < dt * 5) r.puff(this.mouth().x, this.mouth().y, this.mouth().z, 1, 0xb5b0a6, 0.35);
        if (this.p >= 1) {
          r.unhold();
          this.stream.visible = false;
          c.q = 0.2;
          this.step = 'dry';
          this.t = 0;
          r.tell('resc_bridge_wait', '水泥浇满啦！等一等，让它变硬！');
        }
      } else {
        c.q = 0.55;
        this.stream.visible = false;
      }
    } else if (this.step === 'dry') {
      const k = smoothstep(this.t, 0, 2.2);
      this.fill.material.color.setHex(0x9c978e).lerp(new THREE.Color(0xc9c4b9), k);
      if (this.t > 2.3) {
        this.step = 'cross';
        this.t = 0;
        this.pet.visible = true;
        r.tell('resc_bridge_walk', '水泥变硬啦！小动物们可以过桥啦！');
      }
    } else if (this.step === 'cross') {
      const kids = this.pet.children;
      kids.forEach((m, i) => {
        const k = clamp((this.t - i * 0.55) / 3.2, 0, 1);
        const x = lerp(-10.5, 10.5, k);
        m.position.set(x, 0.34 * clamp((6 - Math.abs(x)) / 1, 0, 1), 0);
        hop(m, r.time + i, k > 0 && k < 1 ? 0.2 : 0.05, 7);
      });
      if (this.t > 3.2 * 1 + 0.55 * 2 + 0.6 && !this.over) { this.over = true; r.finish('resc_bridge_ok', '小桥修好啦！小动物们过桥啦！'); }
    }
    r.pose(c, dt);
    if (this.step === 'pour') {
      this.ring.visible = true;
      this.ring.position.set(0, 0.5, 0);
      this.ring.userData.k = 1.6;
      r.pulse(this.ring);
    } else this.ring.visible = false;
  }
}

/* ================= 21. 大雪封路（推土机） ================= */
class Snow {
  constructor(r, call) {
    this.r = r;
    const s = (this.scene = place());
    s.add(flat(100, 60, 0xf3f7fb, 0, -0.05, 0), road(-70, 70, 0, 8));
    s.add(tree('pine', 8, -16, -12), tree('pine', 9, -6, -13), tree('pine', 8, 12, -12), tree('pine', 9, 22, -11), tree('tree', 8, -25, -12));
    // 路边也盖着雪
    [-1, 1].forEach((k) => s.add(flat(90, 2.4, 0xffffff, 0, -0.035, k * 5.4)));
    this.piles = [[-3.2, 0.3, 1.0], [0.9, -0.3, 0.9], [4.8, 0.25, 1.05], [8.6, -0.2, 0.85]].map(([x, z, k], i) => {
      const g = new THREE.Group();
      g.add(model((b) => {
        [[0, 0.72, 0, 1.1], [-0.85, 0.5, 0.3, 0.8], [0.85, 0.55, -0.2, 0.85], [0.2, 0.42, 0.7, 0.65], [-0.3, 0.92, -0.2, 0.62]].forEach(([dx, y, dz, r2], j) => b.ball(r2, j % 2 ? 0xe8f2fb : 0xffffff, dx, y, dz, { ink: 0.025, shade: 0.04 }));
      }));
      g.position.set(x, 0, z);
      g.scale.setScalar(k);
      s.add(g);
      return { g, x, z0: z, k, hp: 1, cleared: false, i };
    });
    this.pet = new THREE.Group();
    this.pet.add(animal('bear'));
    this.pet.position.set(-8.6, 0, 5.2);
    s.add(this.pet);
    this.photo = { eye: [-8, 6.5, 15], look: [2.5, 1.0, 0] };
    this.view = { look: [0, 1.8, -0.2], off: [0, 8.6, 24] };
    this.step = 'play';
    this.n = 0;
  }
  start() {
    const c = (this.car = this.r.take('dozer', 8));
    Object.assign(c, { x: -10.6, z: 0.2, q: 0.4 });
    this.goalX = c.x;
    this.ring = this.r.makeRing();
    this.r.count(this.piles.length);
    this.r.tell('resc_snow_push', '大雪把路埋住啦！手指左右滑，把雪推到路边！');
  }
  down(x) { this.touchSpot = this.r.spot(x, window.innerHeight / 2, 'y', 0.4); this.goalX = clamp(this.touchSpot.x, -12, 10.8); }
  move(x) { if (this.finger !== false) { const p = this.r.spot(x, window.innerHeight / 2, 'y', 0.4); this.goalX = clamp(p.x, -12, 10.8); } }
  up() { }
  hint() { const c = this.car; return { kind: 'swipe', a: V(c.x - 2, 0.8, 0.2), b: V(c.x + 5, 0.8, 0.2) }; }
  update(dt) {
    const { r, car: c } = this;
    // 前面有雪堆就慢下来，一推就能把雪推到路边
    const push = this.piles.some((p) => !p.cleared && Math.abs(c.x - p.x) < 1.45);
    const sp = push ? 2.6 : 5.4;
    const dx = clamp(this.goalX - c.x, -dt * sp, dt * sp);
    c.x += dx;
    const moving = Math.abs(dx) > 0.002;
    c.q = lerp(c.q, moving ? 0.8 : 0.25, ease(dt, 6));
    if (Math.abs(c.x - this.goalX) < 0.04) this.goalX = c.x;
    c.z = 0.2;
    if (moving) {
      c.v = Math.abs(dx) / Math.max(dt, 0.001);
      if (Math.random() < dt * 14) r.puff(c.x + 1.6, 0.4, 0.2, 1, 0xffffff, 0.4);
    } else c.v = 0;
    r.pose(c, dt);
    for (const p of this.piles) {
      if (p.cleared) continue;
      if (Math.abs(c.x - p.x) < 1.45) {
        p.hp = Math.max(0, p.hp - dt * 1.6);
        p.g.position.z = lerp(p.z0, -5.4, 1 - p.hp);
        p.g.scale.setScalar(p.k * (0.35 + 0.65 * p.hp));
        if (p.hp <= 0) {
          p.cleared = true;
          p.g.visible = false;
          this.n++;
          sfx.ding();
          r.counted(this.n);
          r.puff(p.x, 0.8, -3, 8, 0xffffff, 0.7);
          if (this.n === this.piles.length) {
            this.step = 'done';
            r.count(0);
            r.after(0.7, () => r.finish('resc_snow_ok', '马路推出来啦！大家又能出门啦！'));
          }
        }
      }
    }
    if (this.step === 'play') {
      const p = this.piles.find((q) => !q.cleared);
      if (p) { this.ring.visible = true; this.ring.position.set(p.x, 0.5, p.z0); this.ring.userData.k = 1.7; r.pulse(this.ring); } else this.ring.visible = false;
    } else this.ring.visible = false;
    hop(this.pet, r.time, r.phase === 'play' ? 0.1 : 0.6, 6);
  }
}

/* ================= 23. 小猪的快递车翻了（清障车） ================= */
class Parcel {
  constructor(r, call) {
    this.r = r;
    const s = (this.scene = place());
    s.add(road(-70, 70, 0, 8), flat(16, 9, 0xd9d0b2, -9, -0.014, -3));
    const shop = fullHouse('bakery', 'yellow');
    shop.position.set(-15, 0, -11.5);
    s.add(shop, tree('tree', 8, -5, -12), tree('willow', 8, 8, -12), tree('poplar', 9, 17, -12), tree('pine', 8, 27, -12), tree('tree', 8, 40, -13));
    // 翻倒的快递车
    const van = (this.van = makeTrafficCar(9));
    van.scale.setScalar(0.95);
    van.rotation.x = Math.PI / 2;
    van.rotation.y = 0.12;
    van.position.set(2.4, 1.02, 0.9);
    s.add(van);
    this.pig = animal('pig');
    this.pig.position.set(7.2, 0, 4.4);
    this.pig.rotation.y = -0.4;
    s.add(this.pig);
    // 三个散落的包裹
    this.parcels = [[-3.2, 3.0], [-0.9, 3.3], [-4.6, 1.9]].map(([x, z], i) => {
      const m = parcelProp();
      m.position.set(x, 0, z);
      m.rotation.y = i * 0.6 - 0.3;
      s.add(m);
      return { m, home: m.position.clone(), gone: false, fly: null };
    });
    // 装车的小圈
    this.drop = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.5, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd23c, transparent: true, opacity: 0.85 }));
    this.drop.position.set(6.0, 0.03, 2.3);
    s.add(this.drop);
    this.rope = ropeMesh();
    this.rope.visible = false;
    s.add(this.rope);
    this.photo = { eye: [-3, 4.8, 14], look: [1.2, 1.2, 0.6] };
    this.view = { look: [1.2, 1.7, 0.6], off: [0, 8, 23] };
    this.step = 'move';
    this.n = 0;
  }
  start() {
    this.ring = this.r.makeRing();
    this.ring.visible = false;
    this.r.count(3);
    this.r.tell('resc_parcel_move', '快递车翻倒啦！把包裹拖回货车旁边！');
  }
  dropAt() { return this.drop.position.clone(); }
  vanAttach() { return this.van.position.clone().add(V(-2.3, 0.75, 0.35)); }
  down(x, y) {
    const { r } = this;
    if (this.step === 'move') {
      const p = this.parcels.find((q) => !q.gone && !q.fly && r.near(q.m.position.clone().add(V(0, 0.4, 0)), x, y, 0.15));
      if (p) { this.held = p; this.to = p.m.position.clone(); sfx.pop(); }
    } else if (this.step === 'hook' && r.near(hookWorld(this.car), x, y, 0.15)) {
      this.step = 'pull';
      this.rope.visible = true;
      sfx.click();
      sfx.ding();
      this.ring.visible = false;
      r.hold('➜');
      r.tell('resc_parcel_pull', '挂好啦！按住大按钮，把车拖去修！');
    }
  }
  move(x, y) { if (this.held) this.to = this.aim(x, y, 0.1, [-10, 8], [-1, 4.6]); }
  up() { this.held = null; }
  aim(x, y, yv, xr, zr) {
    const p = this.r.spot(x, y, 'y', yv);
    return V(clamp(p.x, xr[0], xr[1]), yv, clamp(p.z, zr[0], zr[1]));
  }
  hint() {
    if (this.step === 'move') { const p = this.parcels.find((q) => !q.gone && !q.fly); return p && { kind: 'swipe', a: p.m.position.clone().add(V(0, 0.4, 0)), b: this.dropAt().clone().setY(0.3) }; }
    if (this.step === 'hook') return { kind: 'tap', a: hookWorld(this.car) };
    if (this.step === 'pull') return { kind: 'hold', el: this.r.$('rHold') };
    return null;
  }
  update(dt) {
    const { r } = this;
    this.drop.material.opacity = this.step === 'move' ? 0.65 + Math.sin(r.time * 6) * 0.3 : 0.2;
    if (this.held) {
      const p = this.held;
      p.m.position.x = lerp(p.m.position.x, this.to.x, ease(dt, 12));
      p.m.position.z = lerp(p.m.position.z, this.to.z, ease(dt, 12));
      p.m.position.y = 0.1 + Math.sin(r.time * 8) * 0.04;
      if (Math.hypot(p.m.position.x - this.drop.position.x, p.m.position.z - this.drop.position.z) < 1.25) {
        this.held = null;
        p.fly = { t: 0, from: p.m.position.clone() };
        sfx.ding();
      }
    }
    for (const p of this.parcels) {
      if (p.gone) continue;
      if (p.fly) {
        p.fly.t += dt / 0.5;
        const k = Math.min(1, p.fly.t);
        p.m.position.lerpVectors(p.fly.from, V(4.2, 1.4, 1.4), smoothstep(k, 0, 1));
        p.m.position.y += Math.sin(k * Math.PI) * 1.0;
        p.m.scale.setScalar(1 - 0.55 * k);
        if (k >= 1) {
          p.gone = true;
          p.m.visible = false;
          this.n++;
          sfx.pop();
          r.counted(this.n);
          r.puff(4.4, 1.2, 1.6, 5, 0xffd23c, 0.5);
          if (this.n === 3) {
            r.count(0);
            this.step = 'truck';
            this.r.tell('resc_parcel_truck', '包裹都捡回来啦！');
            const c = (this.car = this.r.take('tow', 8));
            Object.assign(c, { x: 26, z: 2.2, q: 0.4 });
            this.k = c.k;
          }
        }
      }
    }
    if (this.step === 'truck') {
      const c = this.car;
      c.x = lerp(c.x, 12.5, ease(dt, 2));
      r.siren(dt);
      r.pose(c, dt);
      if (c.x < 13.1) { this.step = 'hook'; c.q = 0.4; r.tell('resc_parcel_hook', '点一点亮亮的钩子，把车挂好！'); }
    } else if (this.car) {
      const c = this.car;
      if (this.step === 'hook') {
        c.q = 0.4;
        this.ring.visible = true;
        this.ring.position.copy(hookWorld(c));
        this.ring.userData.k = 0.9;
        r.pulse(this.ring);
      } else if (this.step === 'pull') {
        if (r.holding) {
          c.x = Math.min(19.5, c.x + dt * 2.4);
          c.q = 0.55 + Math.sin(r.time * 7) * 0.1;
          this.van.position.x = 2.4 + (c.x - 12.5) * 0.92;
          if (c.x >= 19.5) {
            r.unhold();
            this.step = 'done';
            sfx.ding();
            r.after(0.7, () => r.finish('resc_parcel_ok', '快递车拖走啦，包裹也都在！'));
          }
        }
      }
      if (this.step === 'hook' || this.step === 'pull') stretch(this.rope, hookWorld(c), this.vanAttach());
      r.pose(c, dt);
    }
    hop(this.pig, r.time, r.phase === 'play' ? 0.1 : 0.6, 6);
    for (const p of this.parcels) if (!p.gone && !p.fly && p !== this.held) hop(p.m, r.time + p.home.x, 0.02, 3);
  }
}

export const EXTRA = {
  'fire-picnic': PicnicFire,
  'ladder-cat': LadderCat,
  'amb-bee': AmbBee,
  'amb-ice': AmbIce,
  'amb-heat': AmbHeat,
  'find-bear': FindBear,
  manhole: Manhole,
  fog: Fog,
  'tow-tree': PullTree,
  'mud-elephant': MudElephant,
  rockslide: Rockslide,
  bridge: Bridge,
  snow: Snow,
  parcel: Parcel,
};
