// 救援中心第 4 期：起重机吊货柜、水陆两栖巴士接小动物、清障车+挖掘机双车协作。
// 和 rescueGames.js / rescueExtra.js / rescueService.js 共用一套接口：
// scene、photo、view、start()、update(dt)，以及需要时的 down / move / up / hint。
import * as THREE from 'three';
import { canvasTex } from './kit.js';
import { model } from './road.js';
import { sfx } from './audio.js';
import { place, flat, tree, road, zebra, animal, pond } from './rescueProps.js';

const { lerp, smoothstep } = THREE.MathUtils;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ease = (dt, k) => 1 - Math.exp(-dt * k);
const hop = (m, t, h = 0.25, f = 8) => { m.position.y = Math.abs(Math.sin(t * f)) * h; };

function signBoard(text, bg, x, y, z, scale = 1) {
  const tex = canvasTex(256, 128, (c, w, h) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    c.lineWidth = 10;
    c.strokeStyle = '#26232b';
    c.strokeRect(5, 5, w - 10, h - 10);
    c.fillStyle = '#26232b';
    c.font = '900 62px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, w / 2, h / 2 + 4);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6 * scale, 0.8 * scale), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide }));
  m.position.set(x, y, z);
  return m;
}

// 一只亮亮的挂钩/绳扣，孩子点它把绳子挂上
const hookMark = () => model((b) => {
  b.cyl('y', 0.06, 0.85, 0x3b3942, 0, 1.55, 0, { ink: 0.02 });
  b.ball(0.24, 0xffd23c, 0, 2.05, 0, { ink: 0.04 });
  b.box(0.36, 0.38, 0.34, 0xe4695f, 0, 1.08, 0, { r: 0.1, ink: 0.035 });
});

class HeavyBase {
  constructor(r, call) {
    this.r = r;
    this.call = call;
  }
  start() {
    this.ring = this.r.makeRing();
    this.t = 0;
  }
  ringAt(v, k = 1.3) {
    if (!this.ring) return;
    this.ring.visible = true;
    this.ring.position.copy(v);
    this.ring.userData.k = k;
    this.r.pulse(this.ring);
  }
  noRing() { if (this.ring) this.ring.visible = false; }
}

/* ================= 27. 起重机：撑支腿 → 挂吊钩 → 吊起货柜移到路边 ================= */
const containerProp = () => model((b) => {
  b.box(5.4, 2.5, 2.5, 0xe07a5f, 0, 1.25, 0, { r: 0.1, ink: 0.05 });
  for (let i = -2; i <= 2; i++) b.box(0.26, 2.42, 2.56, 0xf2a33c, i * 1.02, 1.25, 0, { r: 0.02, ink: 0.02 });
  b.box(5.5, 0.22, 2.6, 0xf7f2e4, 0, 2.45, 0, { r: 0.04, ink: 0.03 });
  b.box(1.6, 0.9, 0.06, 0xfff6e0, 0, 1.45, 1.28, { r: 0.04, ink: 0.02 });
  b.box(0.5, 0.5, 0.08, 0x3b3942, -2.2, 0.45, 1.28, { r: 0.03, ink: 0.02 });
  b.box(0.5, 0.5, 0.08, 0x3b3942, 2.2, 0.45, 1.28, { r: 0.03, ink: 0.02 });
});

class CraneLift extends HeavyBase {
  constructor(r, call) {
    super(r, call);
    const s = (this.scene = place());
    s.add(road(-70, 70, 2.2, 7.4), flat(13, 4.6, 0xd9cdb4, -0.8, -0.02, 0.6), zebra(-11.5, 2.2, 2.4, 6.4));
    s.add(tree('tree', 8.5, -13, -10), tree('poplar', 9, -3, -11), tree('pine', 8, 9, -11), tree('tree', 8, 19, -10));
    const home = model((b) => {
      b.box(6.5, 4.4, 5, 0xf7e3bd, 0, 2.2, 0, { r: 0.1, ink: 0.05 });
      b.box(7.4, 0.7, 5.8, 0xe4695f, 0, 4.7, 0, { r: 0.1, ink: 0.05 });
      b.box(1.6, 2.2, 0.12, 0x9fd8ec, -1.3, 2.3, 2.52, { r: 0.05, ink: 0.03 });
      b.box(1.6, 2.2, 0.12, 0x9fd8ec, 1.3, 2.3, 2.52, { r: 0.05, ink: 0.03 });
    });
    home.position.set(-15, 0, -11);
    s.add(home, signBoard('小心吊运', '#fff3cf', -13, 2.4, 6.2, 1.0));

    this.from = V(-0.8, 0, 0.6);
    this.to = V(-6.4, 0.4, -5.2);
    this.cargo = containerProp();
    this.cargo.position.copy(this.from);
    s.add(this.cargo);

    this.hookMark = hookMark();
    this.hookMark.position.set(-0.8, 1.4, 0.6);
    s.add(this.hookMark);

    this.rope = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1, 8), new THREE.MeshBasicMaterial({ color: 0x3b3942 }));
    this.rope.visible = false;
    s.add(this.rope);

    this.pals = ['bunny', 'duckling', 'bear'].map((kind, i) => {
      const m = animal(kind);
      m.position.set(11.6 + i * 1.5, 0, 2.1 + i * 0.6);
      m.rotation.y = -0.6;
      s.add(m);
      return { m, from: m.position.clone(), i };
    });
    this.photo = { eye: [1.5, 6.2, 19], look: [0.4, 2.2, 0.5] };
    this.view = { look: [0.2, 2.2, 0.4], off: [0, 9.2, 26] };
    this.step = 'legs';
    this.n = 0;
  }
  start() {
    super.start();
    const c = (this.car = this.r.take('crane', 8.2));
    Object.assign(c, { x: 6.2, z: -1.2, yaw: 0, q: 0 });
    this.r.count(3);
    this.r.hold('🦵 撑稳');
    this.r.tell('resc_crane_legs', '大货柜挡住马路啦！先按住大按钮，让起重机撑稳支腿！');
  }
  hookWorld() {
    const b = this.car?.rig?.builders?.find((x) => x.id === 'hook');
    if (b) {
      this.car.rig.root.updateMatrixWorld(true);
      return b.group.getWorldPosition(new THREE.Vector3());
    }
    return V(this.car.x - 5, 4.2, this.car.z - 0.2);
  }
  ropeTo(a, b) {
    const d = b.clone().sub(a);
    this.rope.position.copy(a).addScaledVector(d, 0.5);
    this.rope.quaternion.setFromUnitVectors(V(0, 1, 0), d.clone().normalize());
    this.rope.scale.set(1, Math.max(0.01, d.length()), 1);
  }
  down(x, y) {
    if (this.step === 'hook' && this.r.near(this.hookMark.position.clone().add(V(0, 0.8, 0)), x, y, 0.15)) {
      sfx.ding();
      this.step = 'lift';
      this.hookMark.visible = false;
      this.rope.visible = true;
      this.n++;
      this.r.counted(this.n);
      this.r.hold('🏗 吊起');
      this.r.tell('resc_crane_lift', '挂好啦！按住大按钮，慢慢把货柜吊起来，放到路边！');
    }
  }
  hint() {
    if (this.step === 'legs' || this.step === 'lift') return { kind: 'hold', el: this.r.$('rHold') };
    if (this.step === 'hook') return { kind: 'tap', a: this.hookMark.position.clone().add(V(0, 0.8, 0)) };
    return null;
  }
  update(dt) {
    const { r, car: c } = this;
    if (this.step === 'legs') {
      if (r.holding) {
        this.t = Math.min(1, this.t + dt / 1.2);
        c.q = 0.35 * smoothstep(this.t, 0, 1);
      }
      this.ringAt(V(c.x - 1.5, 0.3, 2.3), 1.1);
      if (c.q >= 0.349) {
        r.unhold();
        this.noRing();
        this.step = 'hook';
        this.n++;
        r.counted(this.n);
        r.tell('resc_crane_hook', '支腿撑稳啦！点一点货柜上的大钩子，挂好绳子！');
      }
    } else if (this.step === 'hook') {
      this.ringAt(this.hookMark.position.clone().add(V(0, 0.8, 0)), 1.25);
    } else if (this.step === 'lift') {
      if (r.holding) {
        this.t = Math.min(1, this.t + dt / 2.4);
        c.q = 0.35 + 0.65 * smoothstep(this.t, 0, 1);
        const up = smoothstep(this.t, 0, 0.42);
        const over = smoothstep(this.t, 0.4, 1);
        this.cargo.position.set(
          lerp(this.from.x, this.to.x, over),
          (2.5 * up) * (1 - over) + this.to.y * over,
          lerp(this.from.z, this.to.z, over),
        );
        if (Math.random() < dt * 6) r.puff(c.x - 4.5, 0.4, -1.2, 1, 0xe8e1cf, 0.35);
        if (this.t >= 1) {
          r.unhold();
          this.noRing();
          this.step = 'pass';
          this.n++;
          r.counted(this.n);
          r.count(0);
          r.after(0.9, () => r.finish('resc_crane_ok', '大货柜吊到路边啦，马路又通啦！'));
        }
      }
      this.ropeTo(this.hookWorld(), this.cargo.position.clone().add(V(0, 2.5, 0)));
    }
    if (this.step === 'pass') {
      for (const p of this.pals) p.m.position.x = lerp(p.m.position.x, p.m.position.x - dt * 2.4, ease(dt, 2));
    }
    r.pose(c, dt);
    this.pals.forEach((p, i) => hop(p.m, r.time + i * 0.4, this.step === 'pass' ? 0.35 : 0.07, 6));
  }
}

/* ================= 28. 水陆两栖巴士：下水 → 接小动物上船 → 开回岸边 ================= */
class AmphibusRescue extends HeavyBase {
  constructor(r, call) {
    super(r, call);
    const s = (this.scene = place());
    // 岸上 + 一大片水 + 困住小动物的小岛
    s.add(flat(70, 16, 0xdfe2b4, 0, -0.03, -9.2));
    s.add(flat(70, 16, 0x6fc3e6, 0, -0.02, 3.2));
    s.add(flat(70, 0.5, 0xeadfc4, 0, -0.01, -1.6));
    const island = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xdfe2b4 }));
    island.scale.set(4.2, 1, 3.0);
    island.position.set(7.6, 0.02, 2.8);
    s.add(island, tree('willow', 7.5, 9.4, 1.2), tree('tree', 7, -14, -11), tree('poplar', 8.5, 14, -11));
    const p = pond();
    p.scale.setScalar(0.75);
    p.position.set(-14, 0, 5.5);
    s.add(p);

    this.pets = [
      { kind: 'duckling', x: 6.3, z: 2.2 },
      { kind: 'cat', x: 7.8, z: 3.5 },
      { kind: 'bunny', x: 8.8, z: 1.9 },
    ].map((q, i) => {
      const m = animal(q.kind);
      m.position.set(q.x, 0, q.z);
      m.rotation.y = -0.4 + i * 0.35;
      s.add(m);
      return { m, home: m.position.clone(), gone: false, fly: null, i };
    });
    this.photo = { eye: [1, 6.6, 20], look: [2.0, 1.4, 1.0] };
    this.view = { look: [1.0, 1.8, 0.6], off: [0, 9.4, 27] };
    this.step = 'launch';
  }
  start() {
    super.start();
    const c = (this.car = this.r.take('amphibus', 8.2));
    Object.assign(c, { x: -7.8, z: -3.8, yaw: 0, q: 0 });
    this.r.count(3);
    this.r.hold('🌊 下水');
    this.r.tell('resc_amphi_launch', '小动物困在小岛上啦！按住大按钮，让水陆巴士开进水里！');
  }
  down(x, y) {
    if (this.step !== 'board') return;
    const p = this.pets.find((q) => !q.gone && !q.fly && this.r.near(q.m.position.clone().add(V(0, 1.2, 0)), x, y, 0.14));
    if (p) { p.fly = { t: 0, from: p.m.position.clone() }; sfx.pop(); }
  }
  hint() {
    if (this.step === 'launch' || this.step === 'back') return { kind: 'hold', el: this.r.$('rHold') };
    if (this.step === 'board') {
      const p = this.pets.find((q) => !q.gone && !q.fly);
      return p && { kind: 'tap', a: p.m.position.clone().add(V(0, 1.2, 0)) };
    }
    return null;
  }
  update(dt) {
    const { r, car: c } = this;
    if (this.step === 'launch') {
      if (r.holding) {
        this.t = Math.min(1, this.t + dt / 2.1);
        const k = smoothstep(this.t, 0, 1);
        c.x = lerp(-7.8, 3.6, k);
        c.z = lerp(-3.8, 2.4, k);
        c.q = k;
        if (Math.random() < dt * 14) r.puff(c.x - 2.8, 0.3, c.z, 1, 0xc4ecf8, 0.5);
        if (this.t >= 1) {
          r.unhold();
          this.step = 'board';
          this.n = 1;
          r.counted(this.n);
          r.tell('resc_amphi_board', '到小岛啦！点一点小动物，让它们一个一个上船！');
        }
      }
      const p = this.pets.find((q) => !q.gone && !q.fly);
      if (p) this.ringAt(p.m.position.clone().add(V(0, 1.4, 0)), 1.0);
      else this.noRing();
    } else if (this.step === 'board') {
      for (const p of this.pets) {
        if (p.gone) continue;
        if (p.fly) {
          p.fly.t += dt / 0.5;
          const k = Math.min(1, p.fly.t);
          const to = V(c.x - 0.4, 2.3, c.z);
          p.m.position.lerpVectors(p.fly.from, to, smoothstep(k, 0, 1));
          p.m.position.y += Math.sin(k * Math.PI) * 1.0;
          p.m.scale.setScalar(1 - 0.45 * k);
          if (k >= 1) {
            p.gone = true;
            p.m.visible = false;
            this.n++;
            r.counted(this.n);
            if (this.pets.every((q) => q.gone)) {
              r.count(0);
              this.noRing();
              this.step = 'back';
              r.hold('🚌 回岸');
              r.tell('resc_amphi_back', '小动物都上船啦！按住大按钮，稳稳开回岸边！');
            }
          }
        } else hop(p.m, r.time + p.i * 0.4, 0.08, 5);
      }
    } else if (this.step === 'back') {
      if (r.holding) {
        this.t = Math.min(1, this.t + dt / 2.1);
        const k = smoothstep(this.t, 0, 1);
        c.x = lerp(3.6, -6.8, k);
        c.z = lerp(2.4, -3.8, k);
        c.q = 1 - k * 0.9;
        if (Math.random() < dt * 14) r.puff(c.x - 2.8, 0.3, c.z, 1, 0xc4ecf8, 0.5);
        if (this.t >= 1) {
          r.unhold();
          this.step = 'done';
          this.pets.forEach((p, i) => {
            p.m.visible = true;
            p.m.scale.setScalar(1);
            p.m.position.set(c.x + 2.0 + i * 1.3, 0, -5.3);
          });
          r.after(0.8, () => r.finish('resc_amphi_ok', '小动物都平平安安上岸啦！'));
        }
      }
    }
    r.pose(c, dt);
    if (this.step === 'done') this.pets.forEach((p, i) => hop(p.m, r.time + i * 0.4, 0.3, 7));
  }
}

/* ================= 29. 双车协作：清障车拖出小汽车 → 挖掘机搬走大树 ================= */
const fallenTree = () => {
  const g = model((b) => {
    b.cyl('x', 0.34, 6.4, 0x8d6240, 0, 0.62, 0, { r1: 0.28, ink: 0.05 });
    b.cyl('x', 0.18, 1.4, 0x8d6240, 3.4, 0.62, 0, { r1: 0.06, ink: 0.03 });
    b.ball(1.35, 0x6fbf73, -2.1, 1.15, -0.25, { ink: 0.05 });
    b.ball(1.15, 0x5daa63, -0.7, 1.5, 0.4, { ink: 0.05 });
    b.ball(1.25, 0x7ccd7e, -3.1, 0.9, 0.45, { ink: 0.05 });
    b.ball(0.95, 0x5daa63, -1.7, 1.95, 0.2, { ink: 0.05 });
  });
  return g;
};
const stuckCar = () => model((b) => {
  b.box(2.8, 1.0, 1.7, 0x4a90d9, 0, 0.85, 0, { r: 0.16, ink: 0.05 });
  b.box(1.5, 0.8, 1.55, 0x9fd8ec, -0.15, 1.65, 0, { r: 0.12, ink: 0.04 });
  [-0.9, 0.9].forEach((x) => [-0.88, 0.88].forEach((z) => b.cyl('z', 0.38, 0.2, 0x3b3942, x, 0.42, z, { ink: 0.04 })));
  b.box(0.2, 0.2, 0.06, 0xfff6e0, 1.42, 0.9, 0.5, { r: 0.03, ink: 0.02 });
});

class DuoTree extends HeavyBase {
  constructor(r, call) {
    super(r, call);
    const s = (this.scene = place());
    s.add(road(-70, 70, 0.6, 7.4), flat(9, 5, 0xd9e6c0, -7.6, -0.02, 4.4));
    s.add(tree('tree', 8.5, -13, -10), tree('poplar', 9, -2, -11), tree('pine', 8, 10, -11), tree('willow', 8, 18, -9));
    s.add(signBoard('大树压车', '#fff0cf', 0, 2.9, -5.5, 1.05));

    this.tree = fallenTree();
    this.treeFrom = V(-1.2, 0, -0.1);
    this.treeTo = V(5.8, 0, -5.2);
    this.tree.position.copy(this.treeFrom);
    s.add(this.tree);

    this.sick = stuckCar();
    this.carFrom = V(0.5, 0, 1.6);
    this.carTo = V(-7.2, 0, 4.2);
    this.sick.position.copy(this.carFrom);
    s.add(this.sick);

    this.hookMark = hookMark();
    this.hookMark.position.set(1.6, 1.0, 1.5);
    s.add(this.hookMark);
    this.rope = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1, 8), new THREE.MeshBasicMaterial({ color: 0x3b3942 }));
    this.rope.visible = false;
    s.add(this.rope);

    this.pal = animal('bunny');
    this.pal.position.set(10.4, 0, 2.2);
    this.pal.rotation.y = -0.5;
    s.add(this.pal);
    this.photo = { eye: [0.5, 6.2, 20], look: [0, 1.8, 0.6] };
    this.view = { look: [-0.2, 1.9, 0.4], off: [0, 9.6, 28] };
    this.step = 'hook';
  }
  start() {
    super.start();
    const t = (this.tow = this.r.take('tow', 8.2));
    Object.assign(t, { x: 5.4, z: 0.0, yaw: 0, q: -0.35 });
    const e = (this.dig = this.r.take('excavator', 8.2));
    Object.assign(e, { x: -6.4, z: -1.6, yaw: 0, q: 0 });
    this.r.count(3);
    this.r.tell('resc_duo_hook', '大树压住小汽车啦！清障车先来，点一点亮亮的钩子，挂好拖绳！');
  }
  ropeTo(a, b) {
    const d = b.clone().sub(a);
    this.rope.position.copy(a).addScaledVector(d, 0.5);
    this.rope.quaternion.setFromUnitVectors(V(0, 1, 0), d.clone().normalize());
    this.rope.scale.set(1, Math.max(0.01, d.length()), 1);
  }
  down(x, y) {
    if (this.step === 'hook' && this.r.near(this.hookMark.position.clone().add(V(0, 0.8, 0)), x, y, 0.15)) {
      sfx.ding();
      this.step = 'pull';
      this.hookMark.visible = false;
      this.rope.visible = true;
      this.n = 1;
      this.r.counted(this.n);
      this.r.hold('🚚 拖车');
      this.r.tell('resc_duo_pull', '挂好啦！按住大按钮，清障车把小汽车慢慢拖到安全的地方！');
    }
  }
  hint() {
    if (this.step === 'hook') return { kind: 'tap', a: this.hookMark.position.clone().add(V(0, 0.8, 0)) };
    if (this.step === 'pull' || this.step === 'dig') return { kind: 'hold', el: this.r.$('rHold') };
    return null;
  }
  update(dt) {
    const { r, tow: t, dig: e } = this;
    if (this.step === 'hook') {
      this.ringAt(this.hookMark.position.clone().add(V(0, 0.8, 0)), 1.25);
    } else if (this.step === 'pull') {
      this.ringAt(this.sick.position.clone().add(V(0, 1.4, 0)), 1.2);
      if (r.holding) {
        this.t = Math.min(1, this.t + dt / 2.2);
        const k = smoothstep(this.t, 0, 1);
        t.x = lerp(5.4, -1.6, k);
        this.sick.position.set(lerp(this.carFrom.x, this.carTo.x, k), 0, lerp(this.carFrom.z, this.carTo.z, k));
        if (Math.random() < dt * 8) r.puff(t.x + 3.2, 0.3, 0, 1, 0xe8e1cf, 0.35);
        if (this.t >= 1) {
          r.unhold();
          this.noRing();
          this.rope.visible = false;
          this.step = 'dig';
          this.n = 2;
          r.counted(this.n);
          r.hold('🦺 搬树');
          r.tell('resc_duo_dig', '小汽车安全啦！轮到挖掘机，按住大按钮把大树搬到路边！');
        }
      }
      this.ropeTo(V(t.x - 4.8, 2.9, 0), this.sick.position.clone().add(V(1.0, 1.0, 0)));
    } else if (this.step === 'dig') {
      if (r.holding) {
        this.t = Math.min(1, this.t + dt / 2.2);
        const k = smoothstep(this.t, 0, 1);
        e.q = k;
        const up = smoothstep(this.t, 0, 0.42);
        const over = smoothstep(this.t, 0.4, 1);
        this.tree.position.set(
          lerp(this.treeFrom.x, this.treeTo.x, over),
          (2.6 * up) * (1 - over),
          lerp(this.treeFrom.z, this.treeTo.z, over),
        );
        if (this.t >= 1) {
          r.unhold();
          this.step = 'pass';
          this.n = 3;
          r.counted(this.n);
          r.count(0);
          r.after(0.9, () => r.finish('resc_duo_ok', '两辆车配合得真棒，马路通啦！'));
        }
      }
    }
    if (this.step === 'pass') this.pal.position.x = lerp(this.pal.position.x, 3.0, ease(dt, 1.5));
    r.pose(t, dt);
    r.pose(e, dt);
    hop(this.pal, r.time, this.step === 'pass' ? 0.35 : 0.08, 6);
  }
}

export const HEAVY = {
  'crane-lift': CraneLift,
  amphibus: AmphibusRescue,
  'duo-tree': DuoTree,
};
