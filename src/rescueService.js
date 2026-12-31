// 救援中心新增的市政服务玩法：校车送学、垃圾分类、洒水车降温除尘。
// 和 rescueGames.js / rescueExtra.js 共用同一套接口：scene、photo、view、start()、update(dt)，
// 以及需要时的 down / move / up / hint。三辆车直接借车车工厂里真正的模型进场。
import * as THREE from 'three';
import { PAL, canvasTex } from './kit.js';
import { model } from './road.js';
import { fullHouse } from './siteProps.js';
import { sfx } from './audio.js';
import { place, flat, tree, road, animal, zebra } from './rescueProps.js';

const { lerp, clamp, smoothstep } = THREE.MathUtils;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ease = (dt, k) => 1 - Math.exp(-dt * k);
const hop = (m, t, h = 0.25, f = 8) => { m.position.y = Math.abs(Math.sin(t * f)) * h; };

const KIDS = ['bunny', 'bear', 'cat', 'deer', 'pony', 'cow', 'pig', 'duckling'];
const shuffle = (a) => a.map((v) => [Math.random(), v]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);

// 一块立在桶上的文字图案牌：颜色 + 图标 + 汉字，认字不认字都能分得清
function labelTex(text, bg, fg = '#26232b') {
  return canvasTex(256, 128, (x, w, h) => {
    x.fillStyle = bg;
    x.fillRect(0, 0, w, h);
    x.lineWidth = 10;
    x.strokeStyle = '#26232b';
    x.strokeRect(5, 5, w - 10, h - 10);
    x.fillStyle = fg;
    x.font = '900 62px sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(text, w / 2, h / 2 + 4);
  });
}

function signBoard(text, bg, x, y, z, scale = 1) {
  const g = new THREE.Group();
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(1.6 * scale, 0.8 * scale),
    new THREE.MeshBasicMaterial({ map: labelTex(text, bg), transparent: true, side: THREE.DoubleSide }),
  );
  board.position.y = y;
  g.add(board);
  g.position.set(x, 0, z);
  return g;
}

class ServiceBase {
  constructor(r, call) {
    this.r = r;
    this.call = call;
  }
  start() {
    this.ring = this.r.makeRing();
    this.t = 0;
  }
  aim(x, y, yv = 0.2, xr = [-11, 8], zr = [0.5, 6.2]) {
    const p = this.r.spot(x, y, 'y', yv);
    return V(clamp(p.x, xr[0], xr[1]), yv, clamp(p.z, zr[0], zr[1]));
  }
  ringAt(v, k = 1.35) {
    if (!this.ring) return;
    this.ring.visible = true;
    this.ring.position.copy(v);
    this.ring.userData.k = k;
    this.r.pulse(this.ring);
  }
  noRing() { if (this.ring) this.ring.visible = false; }
}

/* ================= 24. 校车：点名上车 → 系安全带 → 送学校 ================= */
const beltProp = () => model((b) => {
  b.box(1.9, 0.22, 0.42, 0xffd23c, 0, 0.2, 0, { r: 0.06, ink: 0.04 });
  b.box(0.46, 0.3, 0.5, 0xe4695f, 0.62, 0.2, 0, { r: 0.06, ink: 0.035 });
  b.box(0.3, 0.12, 0.52, 0xf7f2e4, 0.62, 0.22, 0, { r: 0.02, ink: 0.02 });
  [-0.78, 0.1].forEach((x) => b.box(0.12, 0.26, 0.46, 0x3b3942, x, 0.2, 0, { r: 0.02, ink: 0.02 }));
});

class SchoolBus extends ServiceBase {
  constructor(r, call) {
    super(r, call);
    const s = (this.scene = place());
    s.add(road(-70, 70, 0, 7.4), zebra(-10.8, 0, 3.2, 6.4));
    s.add(tree('tree', 8.5, -13, -10), tree('poplar', 9, -4, -11), tree('pine', 7.5, 9, -11), tree('tree', 8, 22, -11));
    const school = fullHouse('school', 'blue');
    school.position.set(15.5, 0, -12.5);
    s.add(school, signBoard('学校', '#d9efdf', 10.5, 2.5, -4.5, 1.2));

    // 站牌和等车的小朋友
    const stop = model((b) => {
      b.cyl('y', 0.08, 3.0, 0x8d6240, 0, 1.5, 0, { ink: 0.03 });
      b.box(1.15, 1.05, 0.12, 0xffd23c, 0, 2.7, 0, { r: 0.08, ink: 0.04 });
      b.box(0.62, 0.62, 0.04, 0x3b3942, 0, 2.7, 0.08, { r: 0.04, ink: 0 });
    });
    stop.position.set(-10.2, 0, 2.6);
    s.add(stop);

    this.kids = [[-8.2, 3.1], [-6.0, 3.5], [-3.8, 3.1]].map(([x, z], i) => {
      const m = new THREE.Group();
      m.add(animal(KIDS[(i + Math.floor(Math.random() * KIDS.length)) % KIDS.length]));
      m.scale.setScalar(0.72);
      m.position.set(x, 0, z);
      m.rotation.y = 0.3 - i * 0.3;
      s.add(m);
      return { m, home: m.position.clone(), gone: false, fly: null, i };
    });
    this.belt = beltProp();
    this.belt.position.set(0.4, 1.35, 2.1);
    this.belt.rotation.x = -0.35;
    this.belt.visible = false;
    s.add(this.belt);

    this.photo = { eye: [-2, 5.4, 15.5], look: [-1.5, 1.5, 1.2] };
    this.view = { look: [-1.5, 1.7, 1.0], off: [0, 8.6, 25] };
    this.step = 'board';
    this.n = 0;
  }
  doorAt() { return V(this.car.x + 0.4, 1.15, 1.5); }
  start() {
    super.start();
    const c = (this.car = this.r.take('schoolbus', 8.2));
    Object.assign(c, { x: 1.6, z: -0.6, yaw: 0, q: 1 });
    this.r.count(3);
    this.r.tell('resc_bus_board', '小朋友在等校车！点一点小朋友，让他们上车！');
  }
  down(x, y) {
    const { r } = this;
    if (this.step === 'board') {
      const k = this.kids.find((q) => !q.gone && !q.fly && r.near(q.m.position.clone().add(V(0, 1.2, 0)), x, y, 0.14));
      if (k) { k.fly = { t: 0, from: k.m.position.clone() }; sfx.pop(); }
    } else if (this.step === 'belt' && r.near(this.belt.position, x, y, 0.16)) {
      sfx.ding();
      this.step = 'drive';
      this.belt.visible = false;
      this.noRing();
      r.hold('🚌 出发！');
      r.tell('resc_bus_drive', '安全带系好啦！按住大按钮，送小朋友去学校！');
    }
  }
  hint() {
    if (this.step === 'board') {
      const k = this.kids.find((q) => !q.gone && !q.fly);
      return k && { kind: 'tap', a: k.m.position.clone().add(V(0, 1.2, 0)) };
    }
    if (this.step === 'belt') return { kind: 'tap', a: this.belt.position };
    if (this.step === 'drive') return { kind: 'hold', el: this.r.$('rHold') };
    return null;
  }
  update(dt) {
    const { r, car: c } = this;
    if (this.step === 'board') {
      for (const k of this.kids) {
        if (k.gone) continue;
        if (k.fly) {
          k.fly.t += dt / 0.55;
          const t = Math.min(1, k.fly.t);
          k.m.position.lerpVectors(k.fly.from, this.doorAt(), smoothstep(t, 0, 1));
          k.m.position.y += Math.sin(t * Math.PI) * 1.1;
          k.m.scale.setScalar(0.72 * (1 - 0.55 * t));
          if (t >= 1) {
            k.gone = true;
            k.m.visible = false;
            this.n++;
            r.counted(this.n);
            sfx.ding();
            if (this.n === this.kids.length) {
              r.count(0);
              this.step = 'belt';
              this.belt.visible = true;
              r.tell('resc_bus_belt', '都上车啦！点一点安全带，帮大家系好！');
            }
          }
        } else hop(k.m, r.time + k.i * 0.4, 0.06, 5);
      }
      const next = this.kids.find((q) => !q.gone && !q.fly);
      if (next) this.ringAt(next.m.position.clone().add(V(0, 1.25, 0)), 1.0);
      else this.noRing();
    } else if (this.step === 'belt') {
      this.ringAt(this.belt.position, 1.3);
      this.belt.position.y = 1.35 + Math.sin(r.time * 5) * 0.14;
    } else if (this.step === 'drive') {
      c.q = lerp(c.q, 0, ease(dt, 4)); // 收起「停」牌再出发
      if (r.holding) {
        c.x = Math.min(14.5, c.x + dt * 4.8);
        if (Math.random() < dt * 12) r.puff(c.x - 3.6, 0.3, -0.6, 1, 0xe8e1cf, 0.35);
        if (c.x >= 14.5) {
          r.unhold();
          this.step = 'done';
          r.after(0.6, () => r.finish('resc_bus_ok', '小朋友平平安安到学校啦！'));
        }
      }
    }
    r.pose(c, dt);
    for (const k of this.kids) if (!k.gone && !k.fly) hop(k.m, r.time + k.i * 0.4, 0.05, 5);
  }
}

/* ================= 25. 垃圾车：分类投桶 → 压缩运走 ================= */
const bottleProp = () => model((b) => {
  b.cyl('y', 0.26, 0.96, 0x8fd3ef, 0, 0.48, 0, { ink: 0.04 });
  b.cyl('y', 0.13, 0.24, 0x4a90d9, 0, 1.05, 0, { ink: 0.03 });
  b.box(0.52, 0.28, 0.06, 0xffffff, 0, 0.56, 0.27, { r: 0.03, ink: 0.02 });
});
const cartonProp = () => model((b) => {
  b.box(0.95, 0.78, 0.78, 0xc79a6b, 0, 0.39, 0, { r: 0.06, ink: 0.04 });
  b.box(0.98, 0.14, 0.8, 0xe8d3a8, 0, 0.78, 0, { r: 0.03, ink: 0.02 });
  b.box(0.26, 0.32, 0.04, 0xffffff, 0.2, 0.44, 0.4, { r: 0.02, ink: 0.02 });
});
const peelProp = () => model((b) => {
  b.ball(0.38, 0xf58fb5, 0, 0.32, 0, { ink: 0.04 });
  b.tube([[0, 0.5, 0], [0.25, 0.62, 0.14], [0.5, 0.44, 0.22]], 0.08, 0x6fbf73, { ink: 0.025, seg: 8 });
  b.ball(0.14, 0xe4695f, -0.26, 0.14, 0.24, { ink: 0.025 });
  b.ball(0.14, 0xe4695f, 0.2, 0.12, -0.24, { ink: 0.025 });
});
const tissueProp = () => model((b) => {
  b.box(0.56, 0.32, 0.52, 0xfaf7ef, -0.16, 0.2, 0, { r: 0.1, ink: 0.03, rot: [0.2, 0.3, -0.2] });
  b.box(0.48, 0.24, 0.46, 0xffffff, 0.18, 0.16, 0.12, { r: 0.1, ink: 0.03, rot: [-0.1, -0.3, 0.3] });
});
const binProp = (color, text, bg) => {
  const g = model((b) => {
    b.box(1.55, 1.35, 1.25, color, 0, 0.68, 0, { r: 0.1, ink: 0.045 });
    b.box(1.72, 0.16, 1.4, 0x3b3942, 0, 1.42, 0, { r: 0.05, ink: 0.03 });
    b.box(0.8, 0.07, 0.06, 0xffffff, 0, 1.42, 0.72, { r: 0.02, ink: 0.02 });
    [-0.5, 0.5].forEach((x) => b.cyl('y', 0.12, 0.12, 0x3b3942, x, 0.06, 0.45, { ink: 0.02 }));
  });
  const tag = signBoard(text, bg, 0, 2.05, 0.1, 0.95);
  g.add(tag);
  return g;
};

class GarbageSort extends ServiceBase {
  constructor(r, call) {
    super(r, call);
    const s = (this.scene = place());
    s.add(road(-70, 70, 0, 7.4), flat(18, 8, 0xd9e6c0, -4, -0.02, 4.0));
    s.add(tree('tree', 8.5, -12, -10), tree('poplar', 9, -3, -11), tree('pine', 8, 8, -11), tree('willow', 8, 18, -10));
    const home = fullHouse('cabin', 'red');
    home.position.set(-12, 0, -12);
    s.add(home);

    this.bins = [
      { x: -6.6, z: 2.6, color: 0x4a90d9, text: '可回收', bg: '#cfe8ff', kind: 'blue' },
      { x: -2.8, z: 2.6, color: 0x6fbf73, text: '厨余', bg: '#d9f2d2', kind: 'green' },
      { x: 1.0, z: 2.6, color: 0x9aa0aa, text: '其他', bg: '#eceae4', kind: 'gray' },
    ].map((b) => {
      const m = binProp(b.color, b.text, b.bg);
      m.position.set(b.x, 0, b.z);
      s.add(m);
      return { ...b, m };
    });

    this.trash = [
      { x: -7.6, z: 5.2, kind: 'blue', name: '塑料瓶', m: bottleProp() },
      { x: -4.6, z: 5.5, kind: 'blue', name: '纸箱', m: cartonProp() },
      { x: -1.6, z: 5.2, kind: 'green', name: '果皮', m: peelProp() },
      { x: 1.4, z: 5.5, kind: 'gray', name: '纸巾', m: tissueProp() },
    ].map((t, i) => {
      t.m.position.set(t.x, 0, t.z);
      t.m.rotation.y = (i - 1.5) * 0.4;
      t.home = t.m.position.clone();
      t.gone = false;
      t.fly = null;
      s.add(t.m);
      return t;
    });
    this.photo = { eye: [0, 5.6, 15.5], look: [-1, 1.3, 2.6] };
    this.view = { look: [-0.5, 1.8, 2.4], off: [0, 8.8, 24] };
    this.step = 'sort';
    this.n = 0;
  }
  start() {
    super.start();
    const c = (this.car = this.r.take('garbage', 8.2));
    Object.assign(c, { x: 7.8, z: -0.2, yaw: 0, q: 0.25 });
    this.r.count(4);
    this.r.tell('resc_garbage_sort', '垃圾混在一起啦！把每件垃圾拖到对应颜色的桶里！');
  }
  down(x, y) {
    if (this.step !== 'sort') return;
    const { r } = this;
    const t = this.trash.find((q) => !q.gone && !q.fly && r.near(q.m.position.clone().add(V(0, 0.55, 0)), x, y, 0.13));
    if (t) { this.held = t; this.to = t.m.position.clone(); sfx.pop(); }
  }
  move(x, y) { if (this.held) this.to = this.aim(x, y, 0.2, [-10, 4], [1.2, 6.6]); }
  up() {
    if (!this.held) return;
    const t = this.held;
    this.held = null;
    const bin = this.bins.find((b) => Math.hypot(t.m.position.x - b.x, t.m.position.z - b.z) < 1.6);
    if (bin && bin.kind === t.kind) {
      t.fly = { t: 0, bin };
      sfx.ding();
    } else {
      t.back = true;
      sfx.nope();
      if (bin) this.r.tell('resc_garbage_wrong', '这个不是这一类哦，看看桶上的颜色和图案！');
    }
  }
  hint() {
    if (this.step === 'sort') {
      const t = this.trash.find((q) => !q.gone && !q.fly);
      if (!t) return null;
      const b = this.bins.find((q) => q.kind === t.kind);
      return { kind: 'swipe', a: t.m.position.clone().add(V(0, 0.5, 0)), b: b.m.position.clone().add(V(0, 1.0, 0)) };
    }
    if (this.step === 'compact') return { kind: 'hold', el: this.r.$('rHold') };
    return null;
  }
  update(dt) {
    const { r, car: c } = this;
    if (this.held) {
      const t = this.held;
      t.m.position.x = lerp(t.m.position.x, this.to.x, ease(dt, 12));
      t.m.position.z = lerp(t.m.position.z, this.to.z, ease(dt, 12));
      t.m.position.y = 0.14 + Math.sin(r.time * 8) * 0.05;
    }
    for (const t of this.trash) {
      if (t.gone) continue;
      if (t.fly) {
        t.fly.t += dt / 0.45;
        const k = Math.min(1, t.fly.t);
        const to = t.fly.bin.m.position.clone().add(V(0, 1.35, 0));
        t.m.position.lerpVectors(t.m.position, to, ease(dt, 14));
        t.m.position.y = lerp(t.m.position.y, to.y, ease(dt, 12)) + Math.sin(k * Math.PI) * 0.6;
        t.m.scale.setScalar(1 - 0.6 * k);
        if (k >= 1) {
          t.gone = true;
          t.m.visible = false;
          this.n++;
          r.counted(this.n);
          r.puff(to.x, to.y, to.z, 5, 0xffd23c, 0.45);
          if (this.n === this.trash.length) {
            r.count(0);
            this.noRing();
            this.step = 'compact';
            r.hold('🗑 压一压，运走！');
            r.tell('resc_garbage_compact', '分好类啦！按住大按钮，把垃圾压一压运走！');
          }
        }
      } else if (t.back) {
        t.m.position.x = lerp(t.m.position.x, t.home.x, ease(dt, 10));
        t.m.position.z = lerp(t.m.position.z, t.home.z, ease(dt, 10));
        t.m.position.y = 0;
        if (Math.hypot(t.m.position.x - t.home.x, t.m.position.z - t.home.z) < 0.06) t.back = false;
      } else if (t !== this.held) {
        hop(t.m, r.time + t.x, 0.02, 3);
      }
    }
    if (this.step === 'sort') {
      const t = this.trash.find((q) => !q.gone && !q.fly);
      const b = t && this.bins.find((q) => q.kind === t.kind);
      if (b) this.ringAt(V(b.x, 0.2, b.z), 1.15);
      else this.noRing();
    }
    if (this.step === 'compact') {
      if (r.holding) {
        this.t += dt / 1.8;
        c.q = 0.25 + 0.75 * Math.min(1, this.t);
        if (Math.random() < dt * 8) r.puff(c.x - 4.2, 1.4, -0.2, 1, 0xd9e6c0, 0.35);
        if (this.t >= 1) {
          r.unhold();
          this.step = 'drive';
          r.tell('resc_garbage_ok', '垃圾压好啦，垃圾车出发！');
        }
      }
    } else if (this.step === 'drive') {
      c.q = lerp(c.q, 0.25, ease(dt, 3));
      c.x += dt * 4.2;
      if (Math.random() < dt * 10) r.puff(c.x - 3.6, 0.3, -0.2, 1, 0xe8e1cf, 0.35);
      if (c.x > 18) {
        this.step = 'done';
        r.after(0.3, () => r.finish('resc_garbage_ok', '垃圾分类做好啦，镇上真干净！'));
      }
    }
    r.pose(c, dt);
  }
}

/* ================= 26. 洒水车：请小动物躲开 → 按住洒水降温 ================= */
class SprinklerCool extends ServiceBase {
  constructor(r, call) {
    super(r, call);
    const s = (this.scene = place());
    s.add(road(-70, 70, 0, 9));
    // 干热发灰的路面盖在柏油上；洒过水以后一段段露出清凉的湿路面
    s.add(flat(70, 7.8, 0xd8bd94, 0, -0.02, 0));
    s.add(tree('tree', 9, -8, -11), tree('poplar', 9, 0, -12), tree('pine', 8, 10, -11), tree('willow', 8, -11, 10));
    s.add(tree('tree', 8.5, 14, 10));

    this.wet = [-3, 0, 3, 6, 9].map((x) => {
      const m = flat(4.05, 7.8, 0x86b9cf, x, -0.01, 0);
      m.visible = false;
      s.add(m);
      return { x, m, done: false };
    });
    this.pets = [
      { m: animal('cat'), from: V(-2.0, 0, 1.0), to: V(-2.0, 0, 6.4) },
      { m: animal('dog'), from: V(4.4, 0, -1.0), to: V(4.4, 0, -6.4) },
    ].map((p, i) => {
      p.m.position.copy(p.from);
      p.m.rotation.y = i ? -0.3 : 0.3;
      s.add(p.m);
      return { ...p, safe: false, t: 0 };
    });
    this.photo = { eye: [0, 5.6, 16], look: [0.5, 1.4, 0.5] };
    this.view = { look: [0.5, 1.7, 0.4], off: [0, 8.8, 25] };
    this.step = 'shoo';
    this.n = 0;
  }
  start() {
    super.start();
    const c = (this.car = this.r.take('sprinkler', 8.2));
    Object.assign(c, { x: -8.5, z: 0.1, yaw: 0, q: 0 });
    this.r.count(2);
    this.r.tell('resc_sprinkler_shoo', '马路又热又灰！先点一点小动物，请它们躲到路边，别被水喷到！');
  }
  down(x, y) {
    if (this.step !== 'shoo') return;
    const { r } = this;
    const p = this.pets.find((q) => !q.safe && r.near(q.m.position.clone().add(V(0, 1.2, 0)), x, y, 0.15));
    if (p) { p.safe = true; p.t = 0; sfx.pop(); this.n++; r.counted(this.n); }
  }
  hint() {
    if (this.step === 'shoo') {
      const p = this.pets.find((q) => !q.safe);
      return p && { kind: 'tap', a: p.m.position.clone().add(V(0, 1.3, 0)) };
    }
    if (this.step === 'spray') return { kind: 'hold', el: this.r.$('rHold') };
    return null;
  }
  update(dt) {
    const { r, car: c } = this;
    for (const p of this.pets) {
      if (p.safe && p.t < 1) {
        p.t = Math.min(1, p.t + dt / 0.75);
        p.m.position.lerpVectors(p.from, p.to, smoothstep(p.t, 0, 1));
        p.m.position.y = Math.sin(p.t * Math.PI) * 1.0;
        if (p.t >= 1) sfx.ding();
      } else if (p.safe) hop(p.m, r.time, 0.1, 6);
      else {
        hop(p.m, r.time, 0.03, 4);
        if (Math.random() < dt * 2.5) r.puff(p.m.position.x, 2.3, p.m.position.z, 1, 0xf2a33c, 0.25, 1.1);
      }
    }
    if (this.step === 'shoo') {
      const p = this.pets.find((q) => !q.safe);
      if (p) this.ringAt(p.m.position.clone().add(V(0, 1.4, 0)), 1.0);
      else {
        this.noRing();
        r.count(0);
        this.step = 'spray';
        r.hold('💦 按住洒水！');
        r.tell('resc_sprinkler_spray', '小动物都躲好啦！按住大按钮，给马路洒水降温！');
      }
    } else if (this.step === 'spray') {
      if (r.holding) {
        c.x = Math.min(13.5, c.x + dt * 5.2);
        c.q = lerp(c.q, 1, ease(dt, 6));
        if (Math.random() < dt * 22) r.puff(c.x - 4.2, 0.8, 0.2, 1, 0x8fd3ef, 0.55);
        if ((this.beat = (this.beat || 0) - dt) < 0) { this.beat = 0.24; sfx.splash(); }
        for (const w of this.wet) {
          if (!w.done && c.x - 4.0 > w.x) {
            w.done = true;
            w.m.visible = true;
            r.puff(w.x, 0.5, 0, 4, 0x9fdcf7, 0.5);
          }
        }
        if (c.x >= 13.5 && this.wet.every((w) => w.done)) {
          r.unhold();
          this.step = 'done';
          r.after(0.6, () => r.finish('resc_sprinkler_ok', '马路凉快又干净啦！大家谢谢洒水车！'));
        }
      } else c.q = lerp(c.q, 0.15, ease(dt, 4));
    }
    r.pose(c, dt);
  }
}

export const SERVICE = {
  'school-bus': SchoolBus,
  garbage: GarbageSort,
  sprinkler: SprinklerCool,
};
