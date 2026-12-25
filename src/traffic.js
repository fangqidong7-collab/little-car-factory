// 路上同方向行驶的小车：10 种造型，都朝 +x 开；会跟车、会躲路障、会给星星水果让道、会等红灯
import { PAL } from './kit.js';
import { model } from './road.js';

const GLASS = 0x8fc1d6;
const CREAM = 0xfff8eb;
const LAMP = 0xfff1a8;
const TAIL = 0xe85d5d;

const wheels = (b, xs, r = 0.44, z = 0.92) => [-1, 1].forEach((s) => xs.forEach((x) => {
  b.cyl('z', r, 0.32, PAL.tire, x, r, s * z, { ink: 0.03 });
  b.cyl('z', r * 0.45, 0.34, CREAM, x, r, s * z, { ink: 0, shade: 0 });
}));
const lights = (b, x, y, z) => [-1, 1].forEach((s) => {
  b.ball(0.14, LAMP, x, y, s * z, { ink: 0.02, shade: 0 });
  b.box(0.08, 0.2, 0.34, TAIL, -x, y, s * z, { r: 0.03, ink: 0.02, shade: 0 });
});
const pane = (b, w, h, d, x, y) => b.box(w, h, d, GLASS, x, y, 0, { r: 0.05, ink: 0.02, shade: 0 });
const siren = (b, x, y) => {
  b.box(0.36, 0.14, 1.1, CREAM, x, y, 0, { r: 0.04, ink: 0.025 });
  b.box(0.3, 0.24, 0.42, 0xe85d5d, x, y + 0.14, -0.3, { r: 0.08, ink: 0.025, shade: 0 });
  b.box(0.3, 0.24, 0.42, 0x4d8fdc, x, y + 0.14, 0.3, { r: 0.08, ink: 0.025, shade: 0 });
};

function sedan(b, body, top = CREAM) {
  b.prof([[-1.85, 0.42], [-1.85, 1.12, 0.3], [1.85, 1.12, 0.3], [1.85, 0.42]], 1.9, body, 0, { bevel: 0.14 });
  b.prof([[-1.25, 1.05], [-0.9, 1.88, 0.3], [0.65, 1.88, 0.3], [1.05, 1.05]], 1.62, top, 0, { bevel: 0.12 });
  pane(b, 0.62, 0.44, 1.68, -0.45, 1.46);
  pane(b, 0.62, 0.44, 1.68, 0.3, 1.46);
  b.box(0.08, 0.46, 1.2, GLASS, -1.12, 1.48, 0, { r: 0.03, rot: [0, 0, -0.4], ink: 0.02, shade: 0 });
  wheels(b, [-1.12, 1.12]);
  lights(b, 1.88, 0.85, 0.62);
}

// 驾驶室在前、货厢在后的卡车底子
function truck(b, cab) {
  b.box(4.5, 0.24, 1.5, PAL.dark, 0, 0.62, 0, { r: 0.05, ink: 0.03 });
  b.box(1.35, 1.6, 1.9, cab, 1.6, 1.42, 0, { r: 0.25, ink: 0.05 });
  pane(b, 0.12, 0.62, 1.5, 2.26, 1.72);
  pane(b, 0.62, 0.52, 1.96, 1.72, 1.74);
  wheels(b, [-1.45, 1.45], 0.48);
  lights(b, 2.28, 0.86, 0.66);
}

function bus(b, body, band) {
  b.box(4.9, 2.1, 2.0, body, 0, 1.6, 0, { r: 0.32, ink: 0.05 });
  b.box(4.94, 0.16, 2.04, band, 0, 1.18, 0, { r: 0.04, ink: 0, shade: 0 });
  for (let i = 0; i < 4; i++) pane(b, 0.8, 0.66, 2.05, -1.62 + i * 1.02, 2.0);
  pane(b, 0.1, 0.8, 1.5, 2.44, 1.98);
  pane(b, 0.1, 0.66, 1.4, -2.44, 2.02);
  wheels(b, [-1.5, 1.5], 0.5, 0.96);
  lights(b, 2.46, 0.86, 0.66);
}

const KINDS = [
  (b) => sedan(b, 0xe88b7a),
  (b) => { // 出租车
    sedan(b, 0xf2c14e, 0xf7dc8b);
    b.box(0.34, 0.26, 0.8, CREAM, -0.1, 2.02, 0, { r: 0.06, ink: 0.03, shade: 0 });
  },
  (b) => { // 警车
    sedan(b, 0x5f8fc9, 0xffffff);
    siren(b, -0.1, 1.96);
  },
  (b) => bus(b, 0x7cb8d9, 0xffffff),
  (b) => { // 校车
    bus(b, 0xf4bd45, 0x4a4238);
    b.box(0.5, 0.18, 0.3, 0xe85d5d, -2.1, 2.68, 0, { r: 0.05, ink: 0.025, shade: 0 });
  },
  (b) => { // 救护车
    truck(b, 0xffffff);
    b.box(3.0, 2.1, 2.0, 0xffffff, -0.75, 1.75, 0, { r: 0.18, ink: 0.05 });
    b.box(3.04, 0.22, 2.04, TAIL, -0.75, 1.2, 0, { r: 0.03, ink: 0, shade: 0 });
    b.box(0.78, 0.24, 2.05, TAIL, -0.75, 1.98, 0, { r: 0.02, ink: 0, shade: 0 });
    b.box(0.24, 0.78, 2.05, TAIL, -0.75, 1.98, 0, { r: 0.02, ink: 0, shade: 0 });
    b.box(0.08, 0.22, 0.76, TAIL, -2.25, 1.98, 0, { r: 0.02, ink: 0, shade: 0 });
    b.box(0.08, 0.76, 0.22, TAIL, -2.25, 1.98, 0, { r: 0.02, ink: 0, shade: 0 });
    siren(b, 1.4, 2.3);
  },
  (b) => { // 牛奶罐车
    truck(b, 0x8bc49e);
    b.cyl('x', 0.9, 3.0, 0xfffdf6, -0.75, 1.68, 0, { ink: 0.05 });
    [-1.75, 0.25].forEach((x) => b.cyl('x', 0.93, 0.14, 0x8bc49e, x, 1.68, 0, { ink: 0.02 }));
    [[0.3, 0.3], [-0.35, -0.25], [0.05, -0.45]].forEach(([y, z]) => b.cyl('x', 0.17, 0.06, 0x5a5048, -2.27, 1.68 + y, z, { ink: 0, shade: 0 }));
  },
  (b) => { // 冰淇淋车
    truck(b, 0xf3a9ba);
    b.box(3.0, 1.75, 1.95, 0xfff1e2, -0.75, 1.6, 0, { r: 0.2, ink: 0.05 });
    b.box(1.5, 0.7, 2.02, GLASS, -0.75, 1.75, 0, { r: 0.05, ink: 0.025, shade: 0 });
    b.box(1.8, 0.16, 2.3, 0xf3a9ba, -0.75, 2.2, 0, { r: 0.05, ink: 0.025 });
    b.cyl('y', 0.08, 0.8, 0xe0a860, -0.75, 2.85, 0, { r1: 0.36, ink: 0.035 });
    b.ball(0.42, 0xfff8eb, -0.75, 3.4, 0, { ink: 0.035 });
    b.ball(0.13, TAIL, -0.75, 3.86, 0, { ink: 0.025, shade: 0 });
  },
  (b) => { // 送菜皮卡
    truck(b, 0xd48a5f);
    [-1, 1].forEach((s) => b.box(3.0, 0.6, 0.12, 0xb9794f, -0.75, 1.05, s * 0.9, { r: 0.04, ink: 0.03 }));
    b.box(0.12, 0.6, 1.8, 0xb9794f, -2.2, 1.05, 0, { r: 0.04, ink: 0.03 });
    for (let i = 0; i < 8; i++) b.ball(0.42, [0xf08c3a, 0x86b868, 0xe5675c][i % 3], -1.75 + (i >> 1) * 0.68, 1.3, (i % 2 ? 1 : -1) * 0.42, { ink: 0.03 });
  },
  (b) => { // 快递小货车
    truck(b, 0x9a86c4);
    b.box(3.0, 2.0, 1.95, 0xcbb489, -0.75, 1.72, 0, { r: 0.1, ink: 0.05 });
    b.box(3.03, 0.2, 1.98, 0xf3e6c8, -0.75, 1.72, 0, { r: 0.02, ink: 0, shade: 0 });
    b.box(0.06, 1.6, 0.06, 0x7c6846, -2.27, 1.72, 0, { r: 0.02, ink: 0, shade: 0 });
  },
];
export const TRAFFIC_KINDS = KINDS.length;
export const makeTrafficCar = (kind = 0) => model(KINDS[kind % KINDS.length]);

const HALF = 2.5; // 小车半长
const GAP = 8; // 跟车距离（中心到中心）

export class Traffic {
  // env: { scene, laneZ, laneW, speed, gates, hidden(x), blocked(lane, x), bonus(lane, x) }
  constructor(env) {
    Object.assign(this, env);
    const order = Array.from({ length: KINDS.length }, (_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    this.pool = order.map((k) => {
      const m = makeTrafficCar(k);
      m.visible = false;
      this.scene.add(m);
      return m;
    });
    this.cars = [0, 1, 2, 3].map((i) => {
      const lane = [0, 2, 1, 0][i];
      return { m: this.pool.shift(), lane, x: 85 + i * 42, z: this.laneZ(lane), v: this.speed * 0.6, k: 0.56 + i * 0.03, push: 0, hitAt: 9, dodge: 0, on: false };
    });
  }

  // 换到一条空车道：没有路障、没有别的小车、不挡星星水果，也不会挤到主角
  freeLane(c, p, bonusFree = false) {
    return [c.lane - 1, c.lane + 1].filter((l) => l >= 0 && l <= 2).find((l) => !this.blocked(l, c.x)
      && !(bonusFree && this.bonus?.(l, c.x))
      && !this.cars.some((o) => o !== c && o.lane === l && Math.abs(o.x - c.x) < GAP)
      && !(p.lane === l && c.x + HALF > p.x - p.len - 3 && c.x - HALF < p.x + 9));
  }

  // p: { x, z, v, lane, len, half, busy, safe }；返回 'rear' | 'side' | null
  update(dt, p) {
    let hit = null;
    for (const c of this.cars) {
      if (c.x < p.x - p.len - 26 || c.x > p.x + 190) {
        c.m.visible = false;
        this.pool.push(c.m);
        c.m = this.pool.shift(); // 每次都换一辆不一样的
        c.x = Math.max(p.x + 100, ...this.cars.filter((o) => o !== c).map((o) => o.x + 16)) + Math.random() * 25;
        c.lane = Math.floor(Math.random() * 3);
        c.z = this.laneZ(c.lane);
        c.push = 0;
        c.hitAt = 9;
      }
      c.hitAt += dt;
      let want = this.speed * c.k;
      // 红灯、没抬的杆：大家都要停
      const gate = this.gates.find((g) => !g.open && g.x > c.x);
      if (gate) want = Math.min(want, Math.max(0, (gate.x - 6 - HALF - c.x) * 0.9));
      // 跟车：离前车太近就慢下来
      for (const o of this.cars) if (o !== c && o.lane === c.lane && o.x > c.x) want = Math.min(want, Math.max(0, (o.x - c.x - GAP) * 0.9));
      // 从后面来的小车不会撞上主角
      const tail = p.x - p.len;
      if (p.lane === c.lane && c.x < tail) want = Math.min(want, Math.max(0, (tail - 3 - HALF - c.x) * 0.9));
      c.v += (want - c.v) * Math.min(1, dt * 4);
      c.push *= Math.exp(-dt * 1.8);
      c.x += (c.v + c.push) * dt;
      if (gate) c.x = Math.min(c.x, Math.max(gate.x - 5.5 - HALF, c.x - (c.v + c.push) * dt));

      // 星星和水果不能被小车挡住：前面有奖励就换到没奖励的车道让出来
      const bonusAhead = !!this.bonus?.(c.lane, c.x);
      // 该让一让的时候换道：前面有路障 / 主角要停下来办事 / 快到红绿灯 / 给星星水果让道
      const near = c.x > tail - 4 && c.x < p.x + 32;
      const inWay = p.lane === c.lane && near && (p.busy || c.hitAt < 3 || (gate && gate.x - p.x < 75));
      if (inWay || bonusAhead || this.blocked(c.lane, c.x)) {
        const l = this.freeLane(c, p, bonusAhead);
        if (l !== undefined) c.lane = l;
      }
      c.z += (this.laneZ(c.lane) - c.z) * Math.min(1, dt * 3.2);

      c.on = !this.hidden(c.x);
      const over = c.on && c.x + HALF > tail && c.x - HALF < p.x + 0.4 && Math.abs(c.z - p.z) < p.half + 0.95;
      if (over && p.safe && c.hitAt > 1.2) {
        // 贴太近只让主角跟着慢下来，不把别人撞开、也不说教
        c.hitAt = 0;
        hit = { kind: 'yield', car: c };
      }
      const w = Math.max(0, 1 - c.hitAt / 0.9); // 碰一下，左右晃一晃
      c.m.visible = c.on;
      c.m.position.set(c.x, w * Math.abs(Math.sin(c.hitAt * 14)) * 0.4, c.z);
      c.m.rotation.set(w * Math.sin(c.hitAt * 16) * 0.16, w * Math.sin(c.hitAt * 11) * 0.3 - (this.laneZ(c.lane) - c.z) * 0.05, w * Math.sin(c.hitAt * 14) * 0.1);
    }
    return hit;
  }

  hide() { this.cars.forEach((c) => { c.m.visible = false; }); }
}
