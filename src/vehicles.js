import * as THREE from 'three';
import { makeBelt, Rig, Face, PAL as C, CHROME, rbox, prof, arc, cyl, lathe, deform, textTex, windowTex, plateTex, css } from './kit.js';

const PI = Math.PI;
const both = (fn) => [-1, 1].forEach(fn);

/* ================= 通用零件 ================= */
// 车尾：红色尾灯 + 车牌，从后面看也完整
function tail(b, x, y, z, text) {
  both((s) => {
    b.box(0.1, 0.22, 0.5, C.red, x, y, s * z, { r: 0.05, shade: 0, ink: 0.026 });
    b.box(0.1, 0.22, 0.16, C.amber, x, y, s * (z - 0.36), { r: 0.04, shade: 0, ink: 0.022 });
  });
  if (text) {
    b.box(0.06, 0.26, 0.56, C.yellow, x, y, 0, { r: 0.03, ink: 0.022 });
    const m = b.decal(plateTex(text), 0.54, 0.26, b.origin);
    m.geometry.rotateY(PI).translate(x - 0.04 - b.origin[0], y - b.origin[1], -b.origin[2]);
  }
}

function rails(r, x0, x1, y = 1.0) {
  r.rail = [x0, x1, y];
  const f = r.part('frame');
  const len = x1 - x0;
  both((s) => f.box(len, 0.26, 0.2, C.dark, (x0 + x1) / 2, y, s * 0.45));
  for (let i = 0; i <= 4; i++) f.box(0.18, 0.18, 0.9, C.steel, x0 + 0.2 + ((len - 0.4) * i) / 4, y, 0, { ink: 0.02 });
  return f;
}

// 一台看得出细节的发动机：缸体、红色缸盖、风扇、管子；发电机单独做一个零件
function engine(r, x, y, dir, s = 1, altDir = [dir[0] + 0.3, dir[1] * 0.55, 1.5]) {
  const e = r.part('engine', dir, [x, y, 0]);
  const at = (dx, dy, dz) => [x + dx * s, y + dy * s, dz * s];
  e.add(rbox(1.0 * s, 0.5 * s, 0.6 * s, 0.08), C.steel, { at: at(0, 0, 0) });
  e.add(rbox(0.8 * s, 0.22 * s, 0.44 * s, 0.06), C.dark, { at: at(0, -0.32, 0) });
  both((d) => {
    e.add(rbox(0.86 * s, 0.2 * s, 0.24 * s, 0.07), C.red, { at: at(0, 0.32, d * 0.18), rot: [d * 0.35, 0, 0] });
    for (let i = 0; i < 3; i++) {
      e.tube([at(-0.28 + i * 0.28, 0.12, d * 0.3), at(-0.28 + i * 0.28, 0.02, d * 0.46), at(-0.36 + i * 0.28, -0.2, d * 0.44)], 0.05 * s, C.orange, { ink: 0.018, seg: 8 });
    }
  });
  e.add(cyl('y', 0.2 * s, 0.2 * s, 0.14 * s), CHROME, { at: at(-0.05, 0.5, 0) });
  e.add(cyl('x', 0.1 * s, 0.1 * s, 0.16 * s), C.dark, { at: at(0.58, 0.05, 0), ink: 0.02 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2;
    e.add(rbox(0.04, 0.26 * s, 0.13 * s, 0.02), C.yellow, {
      at: at(0.66, 0.05 + Math.cos(a) * 0.17, -Math.sin(a) * 0.17), rot: [-a, 0.35, 0], ink: 0.016 });
  }
  const g = r.part('alternator', altDir, [x + 0.32 * s, y - 0.08 * s, 0.46 * s]);
  g.add(cyl('x', 0.17 * s, 0.17 * s, 0.32 * s), CHROME, { at: at(0.32, -0.08, 0.46) });
  g.add(cyl('x', 0.11 * s, 0.11 * s, 0.1 * s), C.dark, { at: at(0.54, -0.08, 0.46), ink: 0.02 });
  g.add(cyl('x', 0.175 * s, 0.175 * s, 0.06 * s), C.orange, { at: at(0.3, -0.08, 0.46), ink: 0.02 });
}

function stack(r, x, y0, y1, z, dir) {
  const e = r.part('exhaust', dir, [x, y0, z]);
  e.cyl('y', 0.15, (y1 - y0) * 0.5, CHROME, x, y0 + (y1 - y0) * 0.34, z);
  for (let i = 0; i < 4; i++) e.cyl('y', 0.16, 0.05, C.dark, x, y0 + (y1 - y0) * (0.18 + i * 0.1), z, { ink: 0 });
  e.tube([[x, y0, z], [x, y1 - 0.25, z], [x - 0.03, y1 - 0.05, z], [x - 0.22, y1 + 0.1, z]], 0.085, CHROME);
}

function tank(r, id, x, y, z, len, R, color, dir) {
  const t = r.part(id, dir, [x, y, z]);
  t.cyl('x', R, len, color, x, y, z);
  both((s) => t.cyl('x', R + 0.02, 0.09, C.dark, x + s * len * 0.28, y, z, { ink: 0.012 }));
  t.cyl('y', 0.08, 0.1, CHROME, x + len * 0.1, y + R + 0.02, z, { ink: 0.02 });
}

function lampPair(b, x, y, z, w = 0.52) {
  b.box(0.12, 0.3, w, CHROME, x, y, z, { r: 0.06 });
  both((s) => b.cyl('x', 0.095, 0.05, C.lamp, x + 0.07, y, z + s * w * 0.22, { ink: 0.02, shade: 0 }));
}

function mirrors(b, x, y, z, color = CHROME) {
  both((s) => {
    b.tube([[x - 0.14, y + 0.42, s * (z - 0.46)], [x, y + 0.44, s * z], [x, y - 0.4, s * z], [x - 0.14, y - 0.42, s * (z - 0.46)]], 0.028, C.dark, { ink: 0.014, seg: 14 });
    b.box(0.13, 0.62, 0.25, color, x + 0.02, y, s * z, { r: 0.05 });
  });
}

function roofGear(b, x, y, w) {
  for (let i = -2; i <= 2; i++) b.ball(0.075, C.amber, x, y + 0.04, i * w * 0.18, { ink: 0.02, shade: 0 });
  both((s) => {
    b.cyl('x', 0.045, 0.5, CHROME, x - 0.42, y + 0.2, s * w * 0.3, { r1: 0.06, ink: 0.022 });
    b.cyl('x', 0.06, 0.14, CHROME, x - 0.12, y + 0.2, s * w * 0.3, { r1: 0.15, ink: 0.022 });
    b.cyl('y', 0.035, 0.2, C.dark, x - 0.35, y + 0.08, s * w * 0.3, { ink: 0.012 });
  });
}

function bumper(r, x, y, w, h, dir, plate, color = CHROME) {
  const b = r.part('bumper', dir, [x, y, 0]);
  b.add(deform(rbox(0.3, h, w, 0.09), (v) => { v.x -= v.z * v.z * 0.07; }), color, { at: [x, y, 0] });
  b.fitDecal(r.face.lips, Math.min(w * 0.66, h * 3.6), h * 0.96, [x + 0.17, y + 0.01, w * 0.03]);
  if (plate) {
    b.box(0.06, 0.28, 0.54, C.yellow, x + 0.05, y - 0.05, -w * 0.4, { r: 0.03, ink: 0.02 });
    b.decal(plateTex(plate), 0.54, 0.28, [x + 0.1, y - 0.05, -w * 0.4]);
  }
  return b;
}
function cabWindows(b, x, y, z, w, h, lid) {
  const t = windowTex(css(lid));
  b.decal(t, w, h, [x, y, z], 'left');
  b.decal(t, w, h, [x, y, -z], 'right');
}

function rivets(b, x0, x1, y, z, n) {
  both((s) => {
    for (let i = 0; i < n; i++) b.ball(0.026, CHROME, x0 + ((x1 - x0) * i) / (n - 1), y, s * z, { ink: 0.01 });
  });
}

/* ---------- 长鼻子车头（自卸车 / 大件运输车 / 搅拌车共用骨架，每辆配色和表情不同） ---------- */
function noseFront(r, o) {
  const { X0, cab, hood, fenL, fenR, rim, logo, plate } = o;
  r.face = new Face({ lid: cab, iris: o.iris, sass: o.sass });
  const xw = X0 + 0.78;

  engine(r, X0 + 0.72, 1.5, [0.2, 0.75, 0], 1, [0.75, 1.75, 0.55]);

  // 驾驶室
  const c = r.part('cab', [-0.5, 2.5, 0], [X0 - 0.75, 1.3, 0]);
  c.prof([[X0 - 1.5, 1.2], [X0 - 1.5, 3.45, 0.25], [X0 - 0.14, 3.45, 0.18], [X0, 2.2], [X0, 1.2]], 2.3, cab);
  c.add(deform(rbox(1.95, 0.2, 2.5, 0.09), (v) => { v.y -= v.z * v.z * 0.05 + (v.x > 0.7 ? 0.05 : 0); }), cab, { at: [X0 - 0.66, 3.52, 0] });
  roofGear(c, X0 + 0.12, 3.6, 2.4);
  c.decal(r.face.eyes, 2.16, 1.13, [X0 - 0.045, 2.78, 0], 'front', 0.11);
  cabWindows(c, X0 - 0.72, 2.8, 1.16, 1.0, 0.92, cab);
  c.decal(textTex(logo), 1.25, 0.54, [X0 - 0.74, 1.95, 1.162], 'left');
  c.decal(textTex(logo), 1.25, 0.54, [X0 - 0.74, 1.95, -1.162], 'right');
  both((s) => {
    c.box(0.3, 0.06, 0.05, CHROME, X0 - 1.15, 2.24, s * 1.18, { r: 0.02, ink: 0.018 });
    c.box(0.85, 0.12, 0.3, C.dark, X0 - 0.72, 1.14, s * 1.12, { r: 0.04 });
  });
  rivets(c, X0 - 1.35, X0 - 0.12, 1.5, 1.16, 7);
  mirrors(c, X0 + 0.04, 2.75, 1.52);

  // 引擎盖
  const h = r.part('hood', [0.5, 2.7, 0], [X0 + 0.7, 1.9, 0]);
  h.add(deform(prof([[X0 - 0.06, 1.62], [X0 - 0.06, 2.36, 0.1], [X0 + 1.5, 2.26, 0.2], [X0 + 1.5, 1.62]], 1.5, { bevel: 0.13 }),
    (v) => { v.z *= 1 - (v.x - X0) * 0.05; }), hood);
  h.box(1.1, 0.06, 0.1, C.cream, X0 + 0.72, 2.36, 0, { r: 0.03, ink: 0.018, rot: [0, 0, -0.064] });
  both((s) => {
    for (let i = 0; i < 4; i++) h.box(0.07, 0.34, 0.05, C.dark, X0 + 0.45 + i * 0.17, 1.95, s * 0.735, { r: 0.02, ink: 0 });
  });

  // 镀铬格栅
  const g = r.part('grille', [1.7, 0.3, 0], [X0 + 1.56, 1.7, 0]);
  g.box(0.22, 1.5, 1.42, CHROME, X0 + 1.58, 1.72, 0, { r: 0.1 });
  g.box(0.1, 1.22, 1.14, C.black, X0 + 1.66, 1.68, 0, { r: 0.06, ink: 0.02 });
  for (let i = 0; i < 7; i++) g.box(0.06, 0.055, 1.08, CHROME, X0 + 1.72, 1.19 + i * 0.16, 0, { r: 0.02, ink: 0.01 });
  g.box(0.08, 0.14, 0.42, C.red, X0 + 1.71, 2.35, 0, { r: 0.04, ink: 0.02 });

  // 挡泥板（左右故意不同色，像补过漆的老车）+ 大灯
  both((s) => {
    const f = r.part('fender', [0.9, 0.35, s * 1.5], [xw, 1.7, s * 1.1]);
    f.prof([[X0 + 1.74, 1.18, 0.05], [X0 + 1.74, 1.86, 0.18], [X0 + 1.3, 2.02, 0.3], [X0 + 0.2, 1.98, 0.35], [X0 - 0.18, 1.3, 0.1],
      ...arc(xw, 0.82, 0.93, PI - 0.5, 0.42, 12)], 0.8, s > 0 ? fenL : fenR, s * 1.1, { bevel: 0.1 });
    f.cyl('y', 0.06, 0.12, C.dark, X0 + 1.1, 2.05, s * 1.24, { ink: 0.018 });
    f.cyl('x', 0.12, 0.16, C.amber, X0 + 1.12, 2.18, s * 1.24, { shade: 0 });
    const l = r.part('headlight', [2.1, 0.55, s * 1.6], [X0 + 1.76, 1.56, s * 1.1]);
    lampPair(l, X0 + 1.77, 1.55, s * 1.1, 0.58);
  });

  bumper(r, X0 + 2.0, 0.82, 3.0, 0.6, [2.7, 0, 0], plate);
  stack(r, X0 - 1.68, 1.3, 4.1, 0.98, [-0.7, 2.4, 1.3]);
  stack(r, X0 - 1.68, 1.3, 4.1, -0.98, [-0.7, 2.4, -1.3]);
  both((s) => r.wheel(xw, s * 1.12, 0.82, 0.66, rim));
}

function dualAxle(r, x, rim, R = 0.82) {
  both((s) => {
    r.wheel(x, s * 1.3, R, 0.46, rim, { out: 2.3 });
    r.wheel(x, s * 0.8, R, 0.46, rim, { text: false, out: 1.7 });
  });
}

function shaft(r, x0, x1, y = 0.82) {
  const d = r.part('driveshaft', [0, 0.15, 0], [(x0 + x1) / 2, y, 0]);
  d.cyl('x', 0.09, x1 - x0, CHROME, (x0 + x1) / 2, y, 0);
  both((s) => d.box(0.2, 0.24, 0.24, C.orange, s > 0 ? x1 : x0, y, 0, { r: 0.05 }));
}

/* ================= 1 挖掘机 ================= */
function tracks(r, x0, x1, R, z, w, color, dz = 1.7) {
  both((s) => {
    const t = r.part('tracks', [0, 0, s * dz], [0, R, s * z]);
    t.prof([...arc(x1, R, R, -PI / 2, PI / 2, 10), ...arc(x0, R, R, PI / 2, PI * 1.5, 10)], w, C.tire, s * z, { bevel: 0.05 });
    const L = x1 - x0;
    const per = 2 * L + 2 * PI * R;
    const n = Math.round(per / 0.26);
    const belt = makeBelt((b) => b.add(new THREE.BoxGeometry(0.15, 0.08, w + 0.1), C.lug, { ink: 0.016, shade: 0 }), n, x0, x1, R);
    belt.g.position.set(0, -R, 0);
    t.group.add(belt.g);
    t.meshes.push(belt.mesh);
    r.belts.push(belt);
    const zo = s * (z + w / 2);
    [x0, x1].forEach((x) => {
      const k = r.sub(t, [x, R, s * z]);
      k.cyl('z', R * 0.66, 0.1, color, x, R, zo);
      k.cyl('z', R * 0.24, 0.16, CHROME, x, R, zo, { ink: 0.02 });
      for (let i = 0; i < 5; i++) {
        const q = (i / 5) * PI * 2;
        k.cyl('z', R * 0.1, 0.14, C.dark, x + Math.cos(q) * R * 0.44, R + Math.sin(q) * R * 0.44, zo, { ink: 0 });
      }
      r.rollers.push({ g: k.group, R });
    });
    const m = Math.max(2, Math.round(L / 0.55));
    for (let i = 1; i < m; i++) t.cyl('z', R * 0.36, 0.1, C.steel, x0 + (L * i) / m, R * 0.62, zo, { ink: 0.022 });
  });
}

function excavator() {
  const r = new Rig();
  r.view = [1, 0.3, 0.95];
  r.face = new Face({ lid: C.yellow, iris: '#3aa05a', sass: 0.2 });
  tracks(r, -1.5, 1.5, 0.52, 1.25, 0.72, C.yellow);
  const f = r.part('frame');
  f.box(2.2, 0.36, 1.8, C.dark, 0, 0.8, 0);
  const t = r.part('turntable', [0, 0.75, 0], [0, 1.1, 0]);
  t.cyl('y', 0.95, 0.24, C.steel, 0, 1.08, 0);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * PI * 2;
    t.box(0.1, 0.16, 0.1, C.dark, Math.cos(a) * 0.95, 1.08, Math.sin(a) * 0.95, { r: 0.02, ink: 0.012 });
  }
  const b = r.part('platform', [0, 1.6, 0], [0, 1.35, 0]);
  b.prof([[-1.7, 1.22], [-1.7, 1.6], [1.25, 1.6], [1.25, 1.22]], 2.7, C.orange);

  const c = r.part('cab', [0.7, 2.7, 1.1], [0.55, 1.6, 0.6]);
  c.prof([[-0.35, 1.58], [-0.35, 3.45, 0.3], [1.05, 3.45, 0.25], [1.32, 2.35, 0.2], [1.32, 1.58]], 1.6, C.yellow, 0.62, { bevel: 0.12 });
  c.box(1.6, 0.14, 1.72, C.orange, 0.38, 3.5, 0.62, { r: 0.07 });
  c.cyl('y', 0.12, 0.2, C.amber, 0.1, 3.66, 0.9, { shade: 0 });
  c.decal(r.face.eyes, 1.5, 0.92, [1.2, 2.9, 0.62], 'front', 0.24);
  c.fitDecal(r.face.lips, 1.05, 0.44, [1.335, 1.98, 0.62]);
  c.decal(windowTex(css(C.yellow)), 1.0, 1.05, [0.35, 2.75, 1.425], 'left');
  c.decal(textTex('挖挖', { color: '#fff', size: 170 }), 0.95, 0.42, [0.4, 1.95, 1.425], 'left');

  engine(r, -0.85, 2.0, [-0.6, 1.9, 0.2], 0.95);
  const h = r.part('hood', [-1.1, 3.6, 0], [-0.9, 2.2, 0]);
  h.prof([[-1.55, 1.62], [-1.55, 2.5, 0.25], [-0.42, 2.62, 0.2], [-0.42, 1.62]], 2.4, C.yellow, 0, { bevel: 0.14 });
  both((s) => { for (let i = 0; i < 4; i++) h.box(0.08, 0.44, 0.05, C.dark, -1.25 + i * 0.18, 2.1, s * 1.2, { r: 0.02, ink: 0 }); });
  const w = r.part('counterweight', [-2.0, 1.2, 0], [-1.8, 1.8, 0]);
  w.prof([[-2.25, 1.3, 0.3], [-2.25, 2.25, 0.4], [-1.55, 2.35, 0.1], [-1.55, 1.2, 0.1]], 2.7, C.dark, 0, { bevel: 0.16 });
  w.box(0.05, 0.3, 1.6, C.yellow, -2.26, 1.75, 0, { r: 0.02, ink: 0.02 });
  stack(r, -0.75, 2.4, 3.5, -0.75, [-0.6, 4.0, -1.1]);
  const k = r.part('fueltank', [0.3, 1.2, -2.0], [0.5, 1.85, -0.98]);
  k.box(0.95, 0.62, 0.55, C.red, 0.55, 1.92, -0.98, { r: 0.1 });
  k.cyl('y', 0.1, 0.12, CHROME, 0.6, 2.27, -0.98, { ink: 0.02 });

  // 三节手臂，一节挂一节
  const p0 = [1.0, 1.85, -0.35];
  const boom = r.part('boom', [0.8, 2.0, -0.4], p0);
  boom.prof([[0.75, 1.65, 0.2], [0.75, 2.1, 0.2], [2.2, 2.62, 0.4], [3.75, 2.1, 0.15], [3.75, 1.75, 0.15], [2.2, 2.0, 0.4]], 0.42, C.orange, -0.35);
  both((s) => {
    boom.cyl('z', 0.2, 0.06, CHROME, 1.0, 1.85, -0.35 + s * 0.23, { ink: 0.02 });
    boom.tube([[1.3, 2.02, -0.35 + s * 0.27], [2.1, 2.3, -0.35 + s * 0.27]], 0.09, C.dark, { seg: 4 });
    boom.tube([[2.1, 2.3, -0.35 + s * 0.27], [2.6, 2.33, -0.35 + s * 0.27], [3.3, 2.05, -0.35 + s * 0.27]], 0.05, CHROME, { seg: 10, ink: 0.018 });
  });
  const p1 = [3.6, 1.93, -0.35];
  const st = r.part('stick', [0.9, 0.5, 0], p1, boom);
  st.prof([[3.15, 2.15, 0.1], [3.65, 2.2, 0.15], [5.35, 2.02, 0.1], [5.35, 1.82, 0.1], [3.6, 1.7, 0.15]], 0.34, C.yellow, -0.35);
  both((s) => st.cyl('z', 0.13, 0.06, CHROME, 3.6, 1.93, -0.35 + s * 0.2, { ink: 0.02 }));
  const p2 = [5.25, 1.92, -0.35];
  const bk = r.part('bucket', [0.9, 0, 0], p2, st);
  bk.prof([[5.05, 2.05, 0.1], [5.6, 2.1, 0.2], [6.15, 1.65, 0.3], [6.05, 1.05, 0.2], [5.7, 0.85, 0.05], [5.72, 1.4, 0.2], [5.1, 1.72, 0.1]], 1.15, C.steel, -0.35);
  for (let i = -2; i <= 2; i++) bk.add(cyl('y', 0.03, 0.09, 0.3, 6), CHROME, { at: [5.8, 0.75, -0.35 + i * 0.24], ink: 0.018 });
  const pose = (q) => {
    boom.group.rotation.z = 0.62 - q * 0.42;
    st.group.rotation.z = -1.75 + q * 0.5;
    bk.group.rotation.z = -0.35 - q * 0.75;
  };
  pose(0);
  r.act = { label: '挖一挖', line: 'act_excavator', fn: (q, t) => pose(q * (0.5 - 0.5 * Math.cos(t * 2.6))) };
  return r.finish();
}

/* ================= 2 自卸车 ================= */
function dump() {
  const r = new Rig();
  rails(r, -4.0, 3.1);
  tail(r.builders[0], -4.08, 1.0, 0.85, 'DUDU');
  shaft(r, -2.6, 1.4);
  noseFront(r, { X0: 1.3, cab: C.red, hood: C.yellow, fenL: C.yellow, fenR: C.purple, rim: C.red, logo: '大力', plate: 'DUDU', iris: '#1aa3b8', sass: 0.9 });
  tank(r, 'fueltank', 0.42, 0.98, 1.08, 1.05, 0.38, CHROME, [0, 0, 2.1]);
  const b = r.part('bed', [-1.2, 3.0, 0], [-3.7, 1.45, 0]);
  b.box(3.5, 0.24, 2.6, C.dark, -2.15, 1.36, 0);
  both((s) => {
    b.prof([[-4.15, 1.5, 0.05], [-4.35, 2.95, 0.1], [-0.42, 2.95, 0.1], [-0.42, 1.5, 0.05]], 0.2, C.teal, s * 1.28);
    for (let i = 0; i < 5; i++) b.box(0.16, 1.25, 0.14, C.teal, -3.75 + i * 0.77, 2.2, s * 1.42, { r: 0.05 });
    b.box(3.95, 0.18, 0.32, C.teal, -2.38, 2.98, s * 1.32, { r: 0.07 });
  });
  b.box(0.2, 1.75, 2.6, C.teal, -0.44, 2.35, 0);
  b.add(rbox(0.2, 1.5, 2.5), C.teal, { at: [-4.2, 2.2, 0], rot: [0, 0, 0.13] });
  const load = new THREE.SphereGeometry(1, 14, 8);
  const ld = r.sub(b, [-2.3, 1.5, 0]); // 石头单独一块，工地里可以先空着再装满
  ld.add(deform(load, (v) => { v.x *= 1.8; v.y *= 0.75; v.z *= 1.16; }), C.brown, { at: [-2.3, 2.55, 0] });
  [[-3.1, 2.98, 0.4, 0.34], [-2.2, 3.22, -0.3, 0.42], [-1.4, 3.02, 0.45, 0.36], [-2.5, 3.2, 0.6, 0.26], [-1.3, 2.98, -0.6, 0.3], [-3.2, 2.95, -0.6, 0.28]]
    .forEach(([x, y, z, s], i) => ld.add(new THREE.IcosahedronGeometry(s, 0), i % 2 ? C.steel : 0xb98a5b, { at: [x, y, z], rot: [i, i * 2, 0] }));
  dualAxle(r, -1.05, C.red);
  dualAxle(r, -2.8, C.red);
  r.load = ld.group;
  r.act = { label: '翻斗', line: 'act_dump', fn: (q) => { b.group.rotation.z = q * 0.8; } };
  return r.finish();
}

/* ================= 3 大件运输车（34 个轮胎，运火箭） ================= */
function rocket(p, x, y, L, R) {
  p.add(lathe([[0.001, L / 2 + R * 1.5], [R * 0.35, L / 2 + R * 1.2], [R * 0.75, L / 2 + R * 0.6], [R, L / 2 - 0.1], [R, -L / 2], [R * 0.8, -L / 2 - 0.15], [0.001, -L / 2 - 0.15]])
    .rotateZ(PI / 2), C.white, { at: [x, y, 0] });
  p.cyl('x', R + 0.03, 0.5, C.red, x - L * 0.12, y, 0);
  p.cyl('x', R + 0.03, 0.22, C.blue, x + L * 0.32, y, 0);
  p.cyl('x', R * 0.9, 0.7, C.dark, x + L / 2 + 0.4, y, 0, { r1: R * 0.5 });
  for (let i = 0; i < 4; i++) {
    const a = PI / 4 + (i * PI) / 2;
    const g = prof([[x + L / 2 - 1.3, R * 0.9, 0.05], [x + L / 2 + 0.35, R * 0.9, 0.05], [x + L / 2 + 0.55, R * 1.75, 0.15], [x + L / 2 - 0.1, R * 1.75, 0.2]], 0.16, { bevel: 0.04 });
    p.add(g.rotateX(a), C.red, { at: [0, y, 0] });
  }
  both((s) => {
    for (let i = 0; i < 2; i++) {
      p.cyl('z', 0.32, 0.12, CHROME, x - L * 0.3 + i * 1.0 - 0.3, y + 0.15, s * R * 0.99);
      p.cyl('z', 0.22, 0.14, C.teal, x - L * 0.3 + i * 1.0 - 0.3, y + 0.15, s * R * 1.0, { ink: 0.02 });
    }
    p.decal(textTex('火箭', { color: '#d8434f', ink: false, size: 170 }), 1.7, 0.75, [x + L * 0.12, y, s * (R + 0.02)], s > 0 ? 'left' : 'right');
  });
}

function lowboy() {
  const r = new Rig();
  r.view = [1, 0.32, 0.72];
  rails(r, 1.2, 7.0);
  shaft(r, 2.2, 5.4);
  noseFront(r, { X0: 5.2, cab: C.blue, hood: C.orange, fenL: C.orange, fenR: C.mint, rim: C.yellow, logo: '超能', plate: 'BIG', iris: '#7a4fc0', sass: 0.5 });
  tank(r, 'fueltank', 4.35, 0.98, 1.08, 1.0, 0.38, CHROME, [0, 0, 2.1]);
  dualAxle(r, 2.9, C.yellow);
  dualAxle(r, 1.15, C.yellow);
  const d = r.part('deck', [0, 1.3, 0], [-3, 1.4, 0]);
  d.prof([[3.2, 1.75, 0.08], [3.2, 2.05, 0.08], [0.1, 2.05, 0.2], [-0.5, 1.55, 0.2], [-10.2, 1.55, 0.08], [-10.2, 1.18, 0.08], [-0.6, 1.18, 0.2], [0.1, 1.75, 0.2]], 3.0, C.yellow);
  for (let i = 0; i < 12; i++) both((s) => d.box(0.38, 0.2, 0.06, i % 2 ? C.dark : C.cream, -9.8 + i * 0.8, 1.36, s * 1.51, { r: 0.02, ink: 0.014 }));
  tail(d, -10.24, 1.36, 1.15, 'BIG');
  // 平板下面的悬挂梁，把轮子和平板连起来
  for (let i = 0; i < 6; i++) {
    const x = -3.3 - i * 1.2;
    d.cyl('z', 0.08, 2.4, C.steel, x, 0.53, 0, { ink: 0.018 });
    both((s) => d.box(0.26, 0.7, 0.2, C.dark, x, 0.86, s * 0.42, { r: 0.05, ink: 0.022 }));
  }
  const g = r.part('cargo', [0, 3.0, 0], [-4.6, 2.9, 0]);
  rocket(g, -4.7, 2.95, 6.0, 1.12);
  [-6.6, -3.0].forEach((x) => g.prof([[x - 0.3, 1.58, 0.05], [x - 0.3, 2.3, 0.05], [x + 0.3, 2.3, 0.05], [x + 0.3, 1.58, 0.05]], 2.2, C.brown));
  for (let i = 0; i < 6; i++) dualAxle(r, -3.3 - i * 1.2, C.yellow, 0.53);
  r.act = { label: '按喇叭', line: 'act_lowboy', honk: true, fn: () => {} };
  return r.finish();
}

/* ================= 4 百轮平板车（SPMT，会横着走，运轮船） ================= */
function spmt() {
  const r = new Rig();
  r.view = [1, 0.32, 0.72];
  r.face = new Face({ lid: C.teal, iris: '#e0762a', sass: 0.1 });
  const AX = Array.from({ length: 12 }, (_, i) => 5.35 - i * 1.02);
  const d = r.part('deck', [0, 1.5, 0], [0, 1.4, 0]);
  d.box(12.7, 0.4, 3.4, C.orange, -0.25, 1.5, 0, { r: 0.08 });
  for (let i = 0; i < 13; i++) both((s) => d.box(0.42, 0.22, 0.06, i % 2 ? C.dark : C.cream, -6.1 + i * 0.84, 1.5, s * 1.71, { r: 0.02, ink: 0.014 }));
  tail(d, -6.62, 1.5, 1.3, 'WOW');
  // 每组轮子上方都有转向盘 + 液压支腿，稳稳顶住平板
  for (const x of AX) both((s) => {
    d.cyl('y', 0.26, 0.12, C.steel, x, 1.27, s * 1.06, { ink: 0.02, seg: 14 });
    d.box(0.2, 0.72, 0.14, C.yellow, x, 0.86, s * 1.06, { r: 0.04, ink: 0.022 });
    d.cyl('z', 0.09, 0.62, C.steel, x, 0.47, s * 1.06, { ink: 0.018, seg: 12 });
  });
  const pw = r.part('powerpack', [1.2, 2.6, 0], [5.4, 1.7, 0]);
  pw.prof([[4.45, 1.66, 0.08], [4.45, 3.3, 0.3], [5.95, 3.3, 0.35], [6.25, 2.35, 0.2], [6.25, 1.66, 0.12]], 3.0, C.teal, 0, { bevel: 0.16 });
  pw.box(1.75, 0.16, 3.2, C.orange, 5.2, 3.35, 0, { r: 0.07 });
  both((s) => pw.cyl('y', 0.14, 0.24, C.amber, 5.0, 3.54, s, { shade: 0 }));
  pw.decal(r.face.eyes, 2.3, 1.08, [6.13, 2.72, 0], 'front', 0.3);
  both((s) => pw.decal(textTex('百轮', { size: 170 }), 1.2, 0.52, [5.25, 2.4, s * 1.505], s > 0 ? 'left' : 'right'));
  engine(r, 5.3, 2.25, [0.4, 1.1, 0], 0.85, [0.5, 1.7, 0.5]);
  both((s) => {
    const l = r.part('headlight', [2.6, 1.2, s * 1.4], [6.26, 1.9, s * 1.12]);
    lampPair(l, 6.28, 1.95, s * 1.08, 0.6);
  });
  bumper(r, 6.3, 1.42, 3.2, 0.56, [2.7, 0.2, 0], 'WOW');
  stack(r, 4.3, 1.75, 4.1, -1.2, [-0.5, 3.1, -1.6]);
  tank(r, 'fueltank', 4.0, 1.98, -0.6, 0.55, 0.26, C.red, [0.2, 0.9, -2.4]);

  // 货物：一艘小轮船
  const g = r.part('cargo', [0, 3.0, 0], [-1.5, 2.6, 0]);
  [-4.2, -1.9, 0.4].forEach((x) => g.box(0.5, 0.5, 2.4, C.brown, x, 1.93, 0));
  const hullShape = (y0, y1, c) => g.add(deform(prof([[-5.3, y0, 0.2], [-5.6, y1, 0.1], [3.4, y1 + 0.35, 0.1], [2.2, y0, 0.5]], 2.8, { bevel: 0.12 }),
    (v) => { const f = Math.max(0, (v.x - 0.2) / 3.2); v.z *= Math.max(0.3, 1 - f * f * 0.72); }), c);
  hullShape(2.05, 2.75, C.red);
  hullShape(2.72, 3.4, C.white);
  g.box(3.6, 0.8, 1.7, C.cream, -2.6, 3.85, 0, { r: 0.14 });
  g.box(1.9, 0.7, 1.4, C.white, -2.2, 4.55, 0, { r: 0.14 });
  both((s) => {
    for (let i = 0; i < 4; i++) g.cyl('z', 0.19, 0.08, C.blue, -3.9 + i * 0.88, 3.88, s * 0.85, { ink: 0.026 });
    for (let i = 0; i < 2; i++) g.box(0.5, 0.34, 0.06, C.blue, -2.6 + i * 0.75, 4.6, s * 0.7, { r: 0.04 });
  });
  g.cyl('y', 0.36, 1.0, C.orange, -3.1, 5.2, 0, { r1: 0.32 });
  g.cyl('y', 0.37, 0.24, C.dark, -3.1, 5.5, 0, { r1: 0.36 });

  for (const x of AX) both((s) => {
    r.wheel(x, s * 1.36, 0.47, 0.36, C.yellow, { text: false, out: 2.6 });
    r.wheel(x, s * 0.76, 0.47, 0.36, C.yellow, { text: false, out: 1.6 });
  });
  r.act = { label: '轮子转弯', line: 'act_spmt', fn: (q, t) => r.wheels.forEach((w) => { w.steer.rotation.y = q * Math.sin(t * 1.8) * 0.75; }) };
  return r.finish();
}

/* ================= 5 搅拌车 ================= */
function mixer() {
  const r = new Rig();
  rails(r, -4.1, 3.1);
  tail(r.builders[0], -4.18, 1.0, 0.85, 'ROLL');
  shaft(r, -2.6, 1.4);
  noseFront(r, { X0: 1.3, cab: C.green, hood: C.cream, fenL: C.cream, fenR: C.orange, rim: C.orange, logo: '转转', plate: 'ROLL', iris: '#c9682a', sass: 0.25 });
  tank(r, 'fueltank', 0.42, 0.98, 1.08, 1.05, 0.38, C.red, [0, 0, 2.1]);
  const base = r.part('drumbase', [0, 0.9, 0], [-2, 1.4, 0]);
  base.prof([[-0.6, 1.2, 0.05], [-0.6, 2.3, 0.1], [-0.95, 2.3, 0.1], [-1.3, 1.2, 0.05]], 1.5, C.steel);
  base.prof([[-3.3, 1.2, 0.05], [-3.5, 2.6, 0.1], [-3.85, 2.6, 0.1], [-3.95, 1.2, 0.05]], 1.5, C.steel);
  const O = [-2.1, 2.75, 0];
  const d = r.part('drum', [-0.4, 3.0, 0], O);
  d.group.rotation.z = -0.22;
  const s = r.sub(d);
  const P = [[0.001, -1.55], [0.75, -1.5], [1.38, -0.55], [1.42, 0.35], [0.72, 1.85], [0.6, 2.0], [0.001, 2.0]];
  s.add(lathe(P, 40).rotateZ(PI / 2), C.cream, { at: O });
  const rad = (y) => { for (let i = 1; i < P.length; i++) if (y <= P[i][1]) { const [a, b] = [P[i - 1], P[i]]; return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]); } return 0.6; };
  for (let j = 0; j < 3; j++) {
    const pts = [];
    for (let i = 0; i <= 26; i++) {
      const y = -1.35 + (i / 26) * 3.1;
      const a = (i / 26) * PI * 1.5 + (j * PI * 2) / 3;
      pts.push([O[0] - y, O[1] + Math.cos(a) * rad(y), Math.sin(a) * rad(y)]);
    }
    s.tube(pts, 0.13, j ? C.orange : C.green, { seg: 60 });
  }
  const h = r.part('chute', [-1.8, 1.6, 0], [-4.4, 2.6, 0]);
  h.add(lathe([[0.3, -0.35], [0.62, 0.4], [0.54, 0.4], [0.24, -0.3], [0.3, -0.35]]), C.orange, { at: [-4.35, 3.75, 0] });
  h.box(0.16, 1.5, 0.7, C.steel, -4.3, 2.7, 0);
  h.add(prof([[-4.3, 2.35, 0.05], [-4.3, 2.55, 0.05], [-5.6, 1.55, 0.05], [-5.6, 1.35, 0.05]], 0.62), C.orange, {});
  dualAxle(r, -1.05, C.orange);
  dualAxle(r, -2.8, C.orange);
  r.act = { label: '转罐子', line: 'act_mixer', fn: (q, t, dt) => { s.group.rotation.x += dt * (0.35 + q * 5); } };
  return r.finish();
}

/* ---------- 平头车头（起重机 / 消防车） ---------- */
function flatCab(r, { x0, x1, y0, y1, w, color, trim, logo, dir, siren }) {
  const c = r.part('cab', dir, [(x0 + x1) / 2, y0, 0]);
  const slope = 0.2;
  c.prof([[x0, y0, 0.1], [x0, y1, 0.3], [x1 - slope, y1, 0.3], [x1, y0 + (y1 - y0) * 0.42, 0.2], [x1, y0, 0.12]], w, color, 0, { bevel: 0.15 });
  c.box(x1 - x0 + 0.05, 0.16, w + 0.12, trim, (x0 + x1) / 2 - 0.1, y1 + 0.02, 0, { r: 0.07 });
  c.box(0.06, 0.16, w * 0.94, trim, x1 + 0.0, y0 + 0.62, 0, { r: 0.03, ink: 0.02 });
  const eh = (y1 - y0) * 0.5;
  c.decal(r.face.eyes, w * 0.9, eh * 1.05, [x1 - slope * 0.5 + 0.035, y1 - eh * 0.56 - 0.1, 0], 'front', Math.atan(slope / ((y1 - y0) * 0.58)));
  cabWindows(c, (x0 + x1) / 2, y1 - eh * 0.62, w / 2 + 0.01, (x1 - x0) * 0.62, eh * 0.86, color);
  c.decal(textTex(logo), 1.2, 0.52, [(x0 + x1) / 2, y0 + 0.76, w / 2 + 0.012], 'left');
  c.decal(textTex(logo), 1.2, 0.52, [(x0 + x1) / 2, y0 + 0.76, -w / 2 - 0.012], 'right');
  mirrors(c, x1 - 0.22, y1 - eh * 0.6, w / 2 + 0.36, trim);
  if (!siren) roofGear(c, x1 - 0.35, y1 + 0.1, w);
  return c;
}

/* ================= 6 起重机（10 个大轮胎） ================= */
function crane() {
  const r = new Rig();
  r.view = [1, 0.3, 0.8];
  r.face = new Face({ lid: C.yellow, iris: '#2d72c4', sass: 0.6 });
  rails(r, -5.0, 4.6, 0.95);
  const d = r.part('platform', [0, 1.1, 0], [-1, 1.6, 0]);
  d.box(7.8, 0.4, 2.8, C.yellow, -1.2, 1.78, 0, { r: 0.1 });
  for (let i = 0; i < 9; i++) both((s) => d.box(0.42, 0.22, 0.06, i % 2 ? C.dark : C.cream, -4.7 + i * 0.85, 1.78, s * 1.41, { r: 0.02, ink: 0.014 }));
  flatCab(r, { x0: 2.9, x1: 4.8, y0: 1.2, y1: 3.15, w: 2.8, color: C.yellow, trim: C.dark, logo: '高高', dir: [1.3, 2.6, 0] });
  engine(r, 3.8, 1.55, [0.6, 0.8, 0], 0.9);
  both((s) => { const l = r.part('headlight', [2.6, 0.7, s * 1.3], [4.84, 1.5, s]); lampPair(l, 4.86, 1.5, s * 1.0, 0.56); });
  bumper(r, 4.98, 0.92, 2.95, 0.6, [2.9, 0, 0], 'UP');
  tail(d, -5.12, 1.78, 1.05, 'UP');
  const t = r.part('turntable', [-0.3, 1.9, 0], [-2.2, 2.1, 0]);
  t.cyl('y', 0.95, 0.3, C.steel, -2.2, 2.1, 0);
  t.box(2.2, 0.24, 1.5, C.orange, -2.2, 2.34, -0.2, { r: 0.06 });
  both((s) => t.prof([[-3.45, 2.25, 0.1], [-3.45, 3.75, 0.25], [-2.7, 3.75, 0.25], [-1.5, 2.45, 0.1], [-1.5, 2.25, 0.1]], 0.16, C.orange, -0.2 + s * 0.46, { bevel: 0.04 }));
  t.cyl('z', 0.17, 1.16, CHROME, -3.05, 3.4, -0.2);
  // 顶臂油缸：一头在转台，一头顶着吊臂
  const A = [-1.35, 2.5];
  const ram = r.sub(t, [A[0], A[1], -0.2]);
  ram.cyl('x', 0.13, 0.8, C.dark, A[0] + 0.4, A[1], -0.2);
  const rod = r.sub(ram, [A[0], A[1], -0.2]);
  rod.cyl('x', 0.075, 0.8, CHROME, A[0] - 0.4, A[1], -0.2, { ink: 0.02 });
  rod.ball(0.13, CHROME, A[0], A[1], -0.2, { ink: 0.02 });
  const cw = r.part('counterweight', [-2.0, 2.0, 0], [-4, 2.6, 0]);
  cw.prof([[-4.5, 2.2, 0.2], [-4.5, 3.1, 0.3], [-3.4, 3.1, 0.1], [-3.4, 2.2, 0.1]], 2.7, C.dark, 0, { bevel: 0.14 });
  const oc = r.part('opcab', [-0.3, 2.6, 2.0], [-1.7, 2.3, 0.95]);
  oc.prof([[-2.4, 2.15, 0.1], [-2.4, 3.55, 0.25], [-1.35, 3.55, 0.25], [-1.05, 2.15, 0.1]], 0.95, C.cream, 0.95);
  oc.decal(windowTex('#fff0cf'), 0.85, 0.85, [-1.8, 2.95, 1.432], 'left');
  const p = [-3.05, 3.4, -0.2];
  const b = r.part('craneboom', [0.2, 3.6, -0.6], p);
  b.box(5.0, 0.66, 0.62, C.yellow, -0.75, 3.5, -0.2, { r: 0.08 });
  b.box(0.2, 0.76, 0.72, C.orange, 1.7, 3.5, -0.2, { r: 0.05 });
  b.decal(textTex('加油', { color: '#d8434f', ink: false, size: 160 }), 1.6, 0.64, [0.1, 3.5, 0.12], 'left');
  const mid = r.sub(b);
  mid.box(4.7, 0.5, 0.46, C.orange, -0.6, 3.5, -0.2, { r: 0.06 });
  mid.box(0.14, 0.58, 0.54, C.dark, 1.72, 3.5, -0.2, { r: 0.04 });
  const s1 = r.sub(mid);
  s1.box(4.6, 0.36, 0.32, C.cream, -0.45, 3.5, -0.2, { r: 0.05 });
  s1.box(0.42, 0.6, 0.56, C.dark, 2.0, 3.5, -0.2, { r: 0.08 });
  s1.cyl('z', 0.22, 0.62, CHROME, 2.2, 3.5, -0.2);
  const hk = r.sub(s1, [2.28, 3.5, -0.2], 'hook');
  both((s) => hk.cyl('y', 0.025, 0.55, C.dark, 2.28, 3.15, -0.2 + s * 0.1, { ink: 0.012 }));
  hk.box(0.34, 0.36, 0.34, C.red, 2.28, 2.78, -0.2, { r: 0.1 });
  hk.tube([[2.28, 2.6, -0.2], [2.28, 2.48, -0.2], [2.43, 2.34, -0.2], [2.32, 2.18, -0.2], [2.13, 2.25, -0.2]], 0.06, CHROME);
  const legs = [];
  [0.75, -4.78].forEach((x) => both((s) => {
    const o = r.part('outrigger', [x > 0 ? 0 : -0.5, 0.1, s * 2.7], [x, 1.4, s * 1.2]);
    o.box(0.36, 0.34, 0.8, C.orange, x, 1.38, s * 1.3, { r: 0.05 });
    const leg = r.sub(o);
    leg.cyl('y', 0.12, 0.8, CHROME, x, 1.05, s * 1.52);
    leg.cyl('y', 0.3, 0.1, C.dark, x, 0.62, s * 1.52);
    legs.push(leg);
  }));
  tank(r, 'fueltank', 1.1, 2.26, -1.05, 1.1, 0.28, C.red, [0.2, 0.5, 3.6]);
  stack(r, 2.62, 1.9, 3.7, -1.15, [-0.5, 2.6, -1.3]);
  [3.8, 2.1, -0.62, -2.24, -3.86].forEach((x) => both((s) => r.wheel(x, s * 1.12, 0.78, 0.66, C.cream)));
  r.act = {
    label: '举高高', line: 'act_crane', fn: (q) => {
      // 先撑腿，再抬臂，最后伸长：和真的起重机一样的顺序
      const part = (from, to) => THREE.MathUtils.smoothstep(q, from, to);
      legs.forEach((l) => { l.group.position.y = -0.57 * part(0, 0.35); });
      const a = part(0.2, 0.85) * 0.95;
      b.group.rotation.z = a;
      mid.group.position.x = s1.group.position.x = part(0.45, 1) * 3.0;
      hk.group.rotation.z = -a;
      const [dx, dy] = [2.55, -0.26]; // 油缸在吊臂上的顶点（相对吊臂支点）
      const hx = p[0] + dx * Math.cos(a) - dy * Math.sin(a) - A[0];
      const hy = p[1] + dx * Math.sin(a) + dy * Math.cos(a) - A[1];
      ram.group.rotation.z = Math.atan2(hy, hx);
      rod.group.position.x = Math.hypot(hx, hy);
    },
  };
  return r.finish();
}

/* ================= 7 消防车 ================= */
function fire() {
  const r = new Rig();
  r.face = new Face({ lid: C.red, iris: '#2c8f5c', sass: 0.75 });
  rails(r, -4.0, 3.2);
  shaft(r, -2.3, 1.6);
  flatCab(r, { x0: 1.2, x1: 3.3, y0: 1.1, y1: 3.2, w: 2.7, color: C.red, trim: C.cream, logo: '消防', dir: [1.2, 2.9, 0], siren: true });
  engine(r, 2.2, 1.55, [0.6, 0.9, 0], 0.95);
  both((s) => { const l = r.part('headlight', [2.5, 0.7, s * 1.3], [3.34, 1.42, s]); lampPair(l, 3.37, 1.42, s * 0.95, 0.56); });
  bumper(r, 3.5, 0.84, 2.95, 0.6, [2.8, 0, 0], '119');
  const sr = r.part('siren', [1.6, 4.1, 0], [2.6, 3.4, 0]);
  sr.box(0.42, 0.12, 1.9, CHROME, 2.5, 3.34, 0, { r: 0.05 });
  both((s) => sr.box(0.38, 0.28, 0.72, s > 0 ? C.blue : C.red, 2.5, 3.52, s * 0.52, { r: 0.12, shade: 0 }));
  sr.box(0.3, 0.2, 0.24, C.cream, 2.5, 3.48, 0, { r: 0.05 });
  const b = r.part('body', [-0.8, 2.3, 0], [-1.6, 2, 0]);
  const xa = -1.75;
  b.prof([[1.0, 1.15, 0.05], [1.0, 2.95, 0.15], [-4.1, 2.95, 0.2], [-4.1, 1.15, 0.1], [-2.72, 1.15, 0.05], ...arc(xa, 0.82, 0.98, PI - 0.36, 0.36, 12), [-0.75, 1.15, 0.05]], 2.7, C.red);
  both((s) => {
    [[-3.35, 0.95], [0.12, 1.3]].forEach(([x, w]) => {
      b.box(w, 1.15, 0.08, C.steel, x, 1.98, s * 1.35, { r: 0.04 });
      for (let i = 0; i < 5; i++) b.box(w - 0.1, 0.05, 0.05, C.white, x, 1.58 + i * 0.2, s * 1.4, { r: 0.02, ink: 0.01 });
    });
    b.box(1.7, 0.5, 0.08, C.yellow, xa, 2.5, s * 1.35, { r: 0.05 });
    b.decal(textTex('119', { size: 170 }), 1.2, 0.5, [xa, 2.5, s * 1.4], s > 0 ? 'left' : 'right');
    b.box(5.0, 0.12, 0.06, C.cream, -1.55, 2.86, s * 1.34, { r: 0.03, ink: 0.016 });
  });
  tail(b, -4.12, 1.4, 1.0, null);
  const wt = r.part('watertank', [-0.6, 0.55, 0], [-1.4, 1.5, 0]);
  wt.box(2.6, 0.85, 1.7, C.blue, -1.4, 1.62, 0, { r: 0.16 });
  both((s) => wt.box(0.12, 0.92, 1.78, CHROME, -1.4 + s * 0.8, 1.62, 0, { r: 0.05, ink: 0.02 }));
  const hs = r.part('hose', [-2.4, 1.3, 0], [-4.2, 1.9, 0]);
  for (let i = 0; i < 3; i++) hs.add(new THREE.TorusGeometry(0.52 - i * 0.16, 0.085, 8, 28).rotateY(PI / 2), C.yellow, { at: [-4.22, 2.0, 0] });
  hs.cyl('x', 0.1, 0.4, CHROME, -4.36, 2.0, 0, { r1: 0.06 });
  const p = [-3.4, 3.2, 0];
  const ld = r.part('ladder', [-0.4, 4.0, 0], p);
  ld.cyl('y', 0.5, 0.26, C.dark, -3.4, 3.12, 0);
  const rung = (q, x0, x1, w, y, c) => {
    both((s) => { q.box(x1 - x0, 0.1, 0.1, c, (x0 + x1) / 2, y, s * w, { r: 0.03 }); q.box(x1 - x0, 0.07, 0.07, c, (x0 + x1) / 2, y + 0.3, s * w, { r: 0.02, ink: 0.022 }); });
    for (let x = x0 + 0.15; x < x1; x += 0.4) {
      q.cyl('z', 0.045, w * 2, c, x, y, 0, { ink: 0.018, seg: 8 });
      both((s) => q.cyl('y', 0.03, 0.3, c, x, y + 0.15, s * w, { ink: 0.014, seg: 8 }));
    }
  };
  rung(ld, -3.7, 1.6, 0.52, 3.4, C.cream);
  const l2 = r.sub(ld);
  rung(l2, -3.2, 1.5, 0.38, 3.52, C.steel);
  tank(r, 'fueltank', 0.55, 0.85, -1.1, 0.8, 0.28, C.orange, [0, 0, -2.2]);
  both((s) => r.wheel(2.3, s * 1.1, 0.82, 0.64, C.cream));
  dualAxle(r, xa, C.cream);
  r.act = {
    label: '升云梯', line: 'act_fire', siren: true, autoReturn: 1.5, fn: (q, t) => {
      ld.group.rotation.z = q * 0.45;
      l2.group.position.x = q * 1.8;
      sr.meshes[0].material.emissive.setHex(q > 0.05 && Math.sin(t * 14) > 0 ? 0x4466ff : 0);
      sr.meshes[0].material.emissiveIntensity = 0.7;
    },
  };
  return r.finish();
}

/* ================= 8 铲车 ================= */
function loader() {
  const r = new Rig();
  r.view = [1, 0.32, 0.95];
  r.face = new Face({ lid: C.purple, iris: '#2f9e8f', sass: 0.0 });
  const f = r.part('frame');
  f.box(4.6, 0.5, 1.1, C.dark, -0.2, 1.15, 0);
  engine(r, -1.85, 1.95, [-0.4, 1.1, 0], 1.05);
  const h = r.part('hood', [-1.3, 3.0, 0], [-1.9, 2.2, 0]);
  h.prof([[-3.0, 1.45, 0.15], [-3.0, 2.5, 0.35], [-0.95, 2.75, 0.15], [-0.95, 1.45, 0.05]], 1.75, C.yellow, 0, { bevel: 0.15 });
  both((s) => { for (let i = 0; i < 5; i++) h.box(0.09, 0.5, 0.05, C.dark, -2.5 + i * 0.22, 2.1, s * 0.88, { r: 0.02, ink: 0 }); });
  const w = r.part('counterweight', [-2.3, 0.4, 0], [-3.1, 1.3, 0]);
  w.prof([[-3.4, 0.95, 0.2], [-3.4, 1.7, 0.25], [-2.9, 1.7, 0.05], [-2.9, 0.95, 0.05]], 2.3, C.purple, 0, { bevel: 0.13 });
  tail(w, -3.42, 1.4, 0.8, 'CHAN');
  stack(r, -1.4, 2.6, 3.9, -0.55, [-0.9, 3.5, -1.0]);
  const c = r.part('cab', [0, 2.8, 0], [-0.1, 1.6, 0]);
  c.prof([[-0.95, 1.5, 0.1], [-0.95, 3.75, 0.25], [0.65, 3.75, 0.25], [0.9, 2.5, 0.15], [0.9, 1.5, 0.1]], 1.95, C.purple, 0, { bevel: 0.13 });
  c.box(2.0, 0.18, 2.2, C.yellow, -0.12, 3.8, 0, { r: 0.08 });
  roofGear(c, 0.55, 3.9, 2.0);
  c.decal(r.face.eyes, 1.78, 1.05, [0.8, 3.12, 0], 'front', 0.2);
  c.fitDecal(r.face.lips, 1.15, 0.46, [0.915, 2.2, 0]);
  cabWindows(c, -0.1, 3.05, 0.985, 1.1, 1.1, C.purple);
  c.decal(textTex('铲铲'), 1.1, 0.48, [-0.05, 2.1, 0.99], 'left');
  mirrors(c, 0.95, 3.05, 1.3, C.yellow);
  tank(r, 'fueltank', -0.3, 1.25, 0.95, 0.9, 0.3, C.red, [0, 0.2, 2.3]);
  both((s) => { const l = r.part('headlight', [1.6, 1.5, s * 1.5], [1.2, 2.0, s]); l.cyl('y', 0.05, 0.4, C.dark, 1.15, 2.0, s * 1.05, { ink: 0.02 }); lampPair(l, 1.2, 2.3, s * 1.05, 0.42); });
  const p = [0.95, 1.95, 0];
  const a = r.part('arm', [1.5, 1.4, 0], p);
  both((s) => {
    a.prof([[0.75, 1.75, 0.1], [0.8, 2.15, 0.15], [2.1, 2.0, 0.3], [3.35, 1.0, 0.15], [3.2, 0.7, 0.1], [1.9, 1.55, 0.3]], 0.26, C.yellow, s * 0.62);
    a.tube([[0.9, 1.5, s * 0.62], [2.0, 1.5, s * 0.62]], 0.08, CHROME, { seg: 4 });
  });
  a.box(0.24, 0.3, 1.3, C.dark, 2.35, 1.6, 0);
  const b = r.part('lbucket', [1.5, 0, 0], [3.2, 0.9, 0], a);
  b.prof([[3.1, 0.2, 0.1], [3.05, 1.55, 0.2], [3.4, 1.8, 0.1], [3.5, 1.65, 0.05], [3.35, 0.95, 0.4], [3.6, 0.42, 0.2], [4.7, 0.2, 0.03], [4.7, 0.1, 0.03]], 3.3, C.orange);
  both((s) => b.prof([[3.12, 0.2, 0.1], [3.12, 1.6, 0.1], [3.45, 1.75, 0.1], [4.6, 0.2, 0.05]], 0.14, C.orange, s * 1.6));
  for (let i = -3; i <= 3; i++) b.box(0.34, 0.1, 0.18, CHROME, 4.75, 0.15, i * 0.46, { r: 0.03 });
  [1.5, -1.75].forEach((x) => both((s) => r.wheel(x, s * 1.3, 1.05, 0.82, C.yellow, { out: 2.0 })));
  r.act = { label: '铲起来', line: 'act_loader', fn: (q) => { a.group.rotation.z = q * 0.95; b.group.rotation.z = q * -0.35; } };
  return r.finish();
}

/* ================= 9 推土机 ================= */
function dozer() {
  const r = new Rig();
  r.view = [1, 0.32, 0.95];
  r.face = new Face({ lid: C.orange, iris: '#8a5a2b', sass: 1 });
  tracks(r, -1.7, 1.5, 0.62, 1.25, 0.74, C.orange);
  const f = r.part('frame');
  f.box(3.4, 0.5, 1.7, C.dark, -0.1, 1.0, 0);
  engine(r, 0.95, 1.75, [0.5, 1.2, 0], 1.0);
  const h = r.part('hood', [0.8, 3.0, 0], [1, 2, 0]);
  h.prof([[0.05, 1.3, 0.05], [0.05, 2.5, 0.1], [1.75, 2.35, 0.25], [1.75, 1.3, 0.05]], 1.5, C.yellow, 0, { bevel: 0.13 });
  both((s) => { for (let i = 0; i < 4; i++) h.box(0.09, 0.46, 0.05, C.dark, 0.5 + i * 0.24, 1.85, s * 0.755, { r: 0.02, ink: 0 }); });
  const g = r.part('grille', [1.6, 1.0, 0], [1.85, 1.8, 0]);
  g.box(0.18, 1.1, 1.36, CHROME, 1.84, 1.8, 0, { r: 0.08 });
  for (let i = 0; i < 6; i++) g.box(0.08, 0.07, 1.12, C.black, 1.93, 1.42 + i * 0.15, 0, { r: 0.02, ink: 0 });
  stack(r, -1.85, 2.4, 4.2, 0.75, [-2.4, 2.6, 0.9]);
  const c = r.part('cab', [-0.7, 2.7, 0], [-0.8, 1.6, 0]);
  c.prof([[-1.6, 1.25, 0.1], [-1.6, 3.7, 0.25], [-0.2, 3.7, 0.25], [0.0, 2.45, 0.15], [0.0, 1.25, 0.1]], 1.95, C.orange, 0, { bevel: 0.13 });
  c.box(1.85, 0.18, 2.2, C.yellow, -0.82, 3.76, 0, { r: 0.08 });
  roofGear(c, -0.25, 3.86, 2.0);
  c.decal(r.face.eyes, 1.8, 1.02, [-0.07, 3.1, 0], 'front', 0.16);
  cabWindows(c, -0.85, 3.05, 0.985, 0.95, 1.0, C.orange);
  c.decal(textTex('推推'), 1.05, 0.46, [-0.8, 2.2, 0.99], 'left');
  mirrors(c, 0.05, 3.05, 1.3, C.yellow);
  const k = r.part('fueltank', [-1.8, 1.6, 0], [-1.85, 1.9, 0]);
  k.box(0.5, 0.95, 1.6, C.red, -1.9, 1.95, 0, { r: 0.14 });
  k.cyl('y', 0.1, 0.12, CHROME, -1.9, 2.47, 0.4, { ink: 0.02 });
  tail(k, -2.17, 2.1, 0.55, null);
  both((s) => { const l = r.part('headlight', [1.2, 1.9, s * 1.6], [1.5, 2.4, s * 0.8]); lampPair(l, 1.55, 2.55, s * 0.55, 0.4); });
  const b = r.part('blade', [2.1, 0.2, 0], [0.6, 0.8, 0]);
  both((s) => b.box(2.4, 0.26, 0.2, C.yellow, 1.55, 0.75, s * 1.8, { r: 0.06 }));
  b.prof([[2.75, 0.1, 0.05], [2.5, 0.75, 0.5], [2.72, 1.55, 0.1], [2.95, 1.55, 0.05], [2.78, 0.8, 0.5], [3.05, 0.1, 0.03]], 4.0, C.yellow);
  b.box(0.12, 0.2, 4.0, CHROME, 3.0, 0.14, 0, { r: 0.03 });
  b.fitDecal(r.face.lips, 2.5, 0.72, [2.885, 0.86, 0]);
  const q0 = r.part('ripper', [-2.4, 0.5, 0], [-2.3, 1.2, 0]);
  q0.box(0.4, 0.4, 1.4, C.dark, -2.45, 1.2, 0);
  [-0.5, 0, 0.5].forEach((z) => q0.prof([[-2.65, 1.4, 0.05], [-2.9, 1.4, 0.05], [-3.0, 0.5, 0.2], [-2.6, 0.15, 0.02], [-2.75, 0.6, 0.2]], 0.16, C.steel, z, { bevel: 0.03 }));
  r.act = { label: '推一推', line: 'act_dozer', fn: (q, t) => { b.group.rotation.z = q * (0.16 + 0.14 * Math.sin(t * 3)); } };
  return r.finish();
}

/* ================= 10 小轿车（油车 / 电车） ================= */
function car(ev) {
  const r = new Rig();
  r.view = [1, 0.32, 0.95];
  const paint = ev ? C.mint : C.red;
  const trim = ev ? C.white : C.cream;
  r.face = new Face({ lid: paint, iris: ev ? '#3f86d0' : '#8a5a2b', sass: ev ? 0 : 0.4 });
  const [xf, xr, R] = [1.45, -1.45, 0.66];
  const f = r.part('frame');
  both((s) => f.box(3.9, 0.14, 0.16, C.dark, 0, 0.5, s * 0.62, { r: 0.04 }));
  [-1.9, -0.6, 0.6, 1.9].forEach((x) => f.box(0.16, 0.12, 1.3, C.steel, x, 0.5, 0, { r: 0.03, ink: 0.02 }));

  const b = r.part('body', [0, ev ? 2.2 : 2.3, 0], [0, 1, 0]);
  b.prof([[2.2, 0.55, 0.15], [2.25, 1.15, 0.3], [0.9, 1.42, 0.3], [-1.2, 1.5, 0.3], [-2.25, 1.35, 0.4], [-2.3, 0.55, 0.2],
    ...arc(xr, R, 0.76, PI + 0.14, 0 - 0.14, 14), ...arc(xf, R, 0.76, PI + 0.14, 0 - 0.14, 14)], 2.35, paint, 0, { bevel: 0.2 });
  both((s) => {
    b.box(1.25, 0.05, 0.05, trim, 0, 1.08, s * 1.17, { r: 0.02, ink: 0.014 });
    b.box(0.26, 0.07, 0.06, CHROME, -0.42, 1.24, s * 1.17, { r: 0.03, ink: 0.018 });
    b.decal(textTex(ev ? '电电' : '嘟嘟', { size: 170 }), 0.95, 0.42, [0.05, 0.82, s * 1.18], s > 0 ? 'left' : 'right');
    b.box(0.08, 0.2, 0.36, C.red, -2.26, 1.12, s * 0.8, { r: 0.04 });
  });

  const g = r.part('glass', [-0.3, 3.7, 0], [-0.3, 1.9, 0]);
  g.add(deform(prof([[0.98, 1.36, 0.1], [0.5, 2.42, 0.35], [-1.1, 2.46, 0.5], [-1.95, 1.4, 0.2]], 2.1, { bevel: 0.16 }), (v) => { v.z *= 1 - Math.max(0, v.y - 1.4) * 0.16; }), paint);
  g.decal(r.face.eyes, 1.86, 1.0, [0.8, 1.9, 0], 'front', 0.43);
  const wt = windowTex(css(paint));
  both((s) => [[-0.02, 0.72], [-0.86, 0.72]].forEach(([x, w]) => {
    const m = g.decal(wt, w, 0.66, g.origin, s > 0 ? 'left' : 'right');
    m.geometry.rotateX(s * -0.17).translate(x - g.origin[0], 1.93 - g.origin[1], s * 0.975);
  }));
  if (!ev) {
    // 行李架四只脚扎进车顶，行李稳稳压在架子上
    both((s) => [-0.75, 0.12].forEach((x) => g.box(0.16, 0.2, 0.14, C.dark, x, 2.42, s * 0.46, { r: 0.03, ink: 0.016 })));
    g.box(1.15, 0.08, 1.2, CHROME, -0.31, 2.49, 0, { r: 0.03, ink: 0.022 });
    g.box(0.75, 0.42, 0.95, C.brown, -0.34, 2.71, 0, { r: 0.12 });
  }
  const h = r.part('hood', [1.2, 3.0, 0], [1.6, 1.4, 0]);
  h.prof([[0.95, 1.36, 0.05], [0.95, 1.58, 0.1], [1.6, 1.5, 0.3], [2.16, 1.3, 0.1], [2.16, 1.12, 0.05]], 1.75, ev ? C.white : C.yellow, 0, { bevel: 0.06 });

  both((s) => {
    const l = r.part('headlight', [2.0, 0.9, s * 1.0], [2.25, 1.0, s * 0.8]);
    l.cyl('x', 0.25, 0.22, CHROME, 2.2, 1.0, s * 0.82);
    l.cyl('x', 0.19, 0.08, C.lamp, 2.33, 1.0, s * 0.82, { ink: 0.02, shade: 0 });
  });
  bumper(r, 2.36, 0.6, 2.3, 0.42, [2.4, 0, 0], null, ev ? C.white : CHROME);
  [xf, xr].forEach((x) => both((s) => r.wheel(x, s * 1.02, R, 0.46, ev ? C.white : C.cream)));

  if (ev) {
    const m = r.part('motor', [0.9, 0.85, 0], [1.45, 0.8, 0]);
    m.cyl('z', 0.32, 0.72, C.purple, 1.45, 0.82, 0);
    for (let i = 0; i < 5; i++) m.cyl('z', 0.345, 0.05, CHROME, 1.45, 0.82, -0.26 + i * 0.13, { ink: 0.008 });
    m.cyl('z', 0.09, 1.0, CHROME, 1.45, 0.82, 0);
    const t = r.part('battery', [0, 0.5, 0], [-0.1, 0.7, 0]);
    t.box(2.0, 0.3, 1.5, C.green, -0.05, 0.72, 0, { r: 0.07 });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) t.box(0.4, 0.12, 0.6, i % 2 ? C.cream : C.yellow, -0.75 + i * 0.47, 0.9, (j - 0.5) * 0.7, { r: 0.04, ink: 0.02 });
    const c = r.part('chargeport', [-0.9, 1.6, 1.9], [-1.5, 1.35, 1.1]);
    c.cyl('z', 0.17, 0.1, C.white, -1.85, 1.12, 1.17);
    c.cyl('z', 0.1, 0.12, C.blue, -1.85, 1.12, 1.18, { ink: 0.02 });
  } else {
    engine(r, 1.4, 0.95, [0.9, 0.75, 0], 0.72);
    const gb = r.part('gearbox', [0.2, 0.55, 0], [0.6, 0.72, 0]);
    gb.cyl('x', 0.2, 0.6, C.teal, 0.62, 0.75, 0, { r1: 0.3 });
    gb.box(0.26, 0.2, 0.26, C.steel, 0.55, 1.0, 0, { r: 0.05 });
    shaft(r, -1.35, 0.25, 0.7);
    const t = r.part('fueltank', [-1.5, 0.9, 0], [-1.7, 0.85, 0]);
    t.box(0.62, 0.42, 1.2, C.orange, -1.75, 0.92, 0, { r: 0.12 });
    t.cyl('y', 0.08, 0.12, CHROME, -1.75, 1.18, 0.35, { ink: 0.02 });
    const e = r.part('exhaust', [-0.9, 0.05, 2.4], [-0.6, 0.4, 0.35]);
    e.tube([[1.0, 0.42, 0.4], [-1.2, 0.36, 0.4], [-2.0, 0.36, 0.55], [-2.62, 0.38, 0.55]], 0.06, CHROME, { seg: 20 });
    e.cyl('x', 0.14, 0.7, CHROME, -0.9, 0.38, 0.4);
  }
  r.act = { label: '按喇叭', line: ev ? 'act_ev' : 'act_car', honk: true, fn: () => {} };
  return r.finish();
}

/* =====================================================================
 * 10. 水陆两栖巴士（船底 + 观光巴士车厢 + 救生圈 + 船尾螺旋桨）
 * ===================================================================== */
function amphibus() {
  const r = new Rig();
  const R = 0.62;
  rails(r, -3.2, 2.75, 0.78, 0.96);
  shaft(r, -2.55, 1.5, 0.72);
  engine(r, 2.15, 1.12, [0.9, 0.8, 0], 0.8);

  // 船底（防水船身，车头微微上翘像船头）
  const hull = r.part('hull', [0, 1.2, 0], [0, 1.15, 0]);
  hull.prof([[-3.55, 0.82, 0.08], [-3.55, 1.72, 0.1], [3.65, 1.78, 0.12], [3.95, 1.38, 0.16], [3.45, 0.82, 0.12]], 2.34, C.blue, 0, { bevel: 0.08 });
  // 白色水线装饰条
  hull.box(7.2, 0.16, 2.4, C.white, 0.05, 1.55, 0, { r: 0.04, ink: 0.02 });
  tail(hull, -3.56, 1.32, 1.05, 'DUCK');

  // 引擎盖（在船头上方，掀开可以看到发动机）
  const hood = r.part('hood', [1.4, 3.2, 0], [3.1, 1.82, 0]);
  hood.box(1.1, 0.22, 1.7, C.teal, 3.12, 1.86, 0, { r: 0.06 });

  // 观光巴士车厢和驾驶室
  const body = r.part('body', [0, 2.9, 0], [-0.2, 2.5, 0]);
  body.box(6.1, 1.52, 2.24, C.yellow, -0.35, 2.48, 0, { r: 0.14 });
  // 白色遮阳车顶 + 观光顶灯
  body.box(6.35, 0.22, 2.38, C.white, -0.35, 3.3, 0, { r: 0.08 });
  for (let i = -2; i <= 2; i++) body.ball(0.08, C.amber, 2.7, 3.43, i * 0.34, { ink: 0.015, shade: 0 });
  // 两侧大观光车窗
  both((s) => {
    for (let i = 0; i < 4; i++) {
      body.box(1.12, 0.78, 0.08, 0x9fd8ec, -2.55 + i * 1.38, 2.66, s * 1.13, { r: 0.04, ink: 0.025 });
    }
    body.decal(textTex('两栖', { fg: '#17161d', stroke: '#ffffff' }), 1.2, 0.45, [1.85, 2.02, s * 1.14], s > 0 ? 'right' : 'left');
  });
  // 后视镜
  both((s) => {
    body.box(0.08, 0.08, 0.45, C.dark, 2.65, 2.65, s * 1.28, { ink: 0.015 });
    body.box(0.14, 0.36, 0.16, C.dark, 2.68, 2.65, s * 1.48, { r: 0.03 });
  });
  // 笑脸：眼睛在前挡风玻璃上，嘴巴在保险杠上
  r.face = new Face({ lid: C.yellow, iris: '#2d72c4', sass: 0.1 });
  body.decal(r.face.eyes, 1.88, 0.92, [2.76, 2.68, 0], 'front', 0);

  // 救生圈（挂在船身两侧）
  both((s) => {
    const lb = r.part('lifebuoy', [-0.4, 1.1, s * 2.5], [-2.2, 1.85, s * 1.24]);
    lb.cyl('z', 0.36, 0.14, C.red, -2.2, 1.85, s * 1.24);
    lb.cyl('z', 0.18, 0.16, C.white, -2.2, 1.85, s * 1.24, { ink: 0.018 });
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      lb.box(0.14, 0.14, 0.15, C.white, -2.2 + Math.cos(a) * 0.27, 1.85 + Math.sin(a) * 0.27, s * 1.24, { ink: 0.012 });
    }
  });

  // 船尾螺旋桨（下水后转起来！）
  const prop = r.part('propeller', [-2.6, 0.2, 0], [-3.78, 0.96, 0]);
  prop.cyl('x', 0.14, 0.42, CHROME, -3.62, 0.96, 0);
  const spin = r.sub(prop, [-3.82, 0.96, 0]);
  spin.ball(0.18, C.orange, -3.82, 0.96, 0);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    spin.box(0.08, 0.48, 0.22, C.orange, -3.84, 0.96 + Math.cos(a) * 0.3, Math.sin(a) * 0.3, { r: 0.03, rot: [a, 0.28, 0] });
  }

  both((s) => {
    const l = r.part('headlight', [2.2, 0.6, s * 0.9], [3.85, 1.4, s * 0.85]);
    l.cyl('x', 0.22, 0.18, CHROME, 3.82, 1.4, s * 0.85);
    l.cyl('x', 0.17, 0.08, C.lamp, 3.92, 1.4, s * 0.85, { ink: 0.02, shade: 0 });
  });
  bumper(r, 3.88, 1.02, 2.38, 0.36, [2.5, 0, 0], null, C.white);
  tank(r, 'fueltank', 0.35, 0.95, 1.18, 0.95, 0.28, C.red, [0, 0, 2.3]);
  stack(r, -3.45, 1.7, 3.85, -0.88, [-1.2, 1.4, -2.0]);

  [2.15, -1.05, -2.45].forEach((x) => both((s) => r.wheel(x, s * 1.12, R, 0.48, C.yellow)));

  r.act = {
    label: '下水啦', line: 'act_amphibus',
    fn: (q, t, dt) => {
      spin.group.rotation.x += dt * 16 * q;
      r.root.position.y = Math.sin(t * 4.2) * 0.12 * q;
      r.root.rotation.z = Math.sin(t * 3.1) * 0.025 * q;
    },
  };
  return r.finish();
}


/* ================= 12~20 新增 9 台特色车（星星解锁，凑齐 20 台） ================= */
// 车身侧面：上沿从车头画到车尾，下沿自动留出圆圆的轮拱
const shell = (top, xs, R, y0, gap = 0.1) => {
  const a = Math.asin((y0 - R) / (R + gap));
  return [...top, ...[...xs].sort((p, q) => p - q).flatMap((x) => arc(x, R, R + gap, PI - a, a, 14))];
};
function lowFrame(r, x0, x1, y) {
  const f = r.part('frame');
  const L = x1 - x0;
  both((s) => f.box(L, 0.16, 0.18, C.dark, (x0 + x1) / 2, y, s * 0.6, { r: 0.04 }));
  for (let i = 0; i < 4; i++) f.box(0.16, 0.12, 1.3, C.steel, x0 + 0.15 + ((L - 0.3) * i) / 3, y, 0, { r: 0.03, ink: 0.02 });
}
function roundLamps(r, x, y, z, R = 0.24) {
  both((s) => {
    const l = r.part('headlight', [2.0, 0.8, s], [x, y, s * z]);
    l.cyl('x', R, 0.2, CHROME, x, y, s * z);
    l.cyl('x', R * 0.76, 0.08, C.lamp, x + 0.12, y, s * z, { ink: 0.02, shade: 0 });
  });
}
// 车顶警灯：两只灯轮流鼓起来，一闪一闪
function lightBar(r, x, y, w, c1 = C.red, c2 = C.blue) {
  const b = r.part('siren', [0.2, 1.7, 0], [x, y, 0]);
  both((s) => b.box(0.18, 0.16, 0.14, C.dark, x, y + 0.04, s * w * 0.32, { r: 0.03, ink: 0.016 }));
  b.box(0.48, 0.12, w, CHROME, x, y + 0.15, 0, { r: 0.05 });
  b.box(0.34, 0.2, w * 0.18, C.cream, x, y + 0.28, 0, { r: 0.05, ink: 0.022 });
  const lamps = [1, -1].map((s) => {
    const q = r.sub(b, [x, y + 0.2, s * w * 0.31]);
    q.box(0.42, 0.3, w * 0.36, s > 0 ? c1 : c2, x, y + 0.34, s * w * 0.31, { r: 0.13, shade: 0 });
    return q.group;
  });
  return (q, t) => lamps.forEach((g, i) => g.scale.setScalar(1 + q * 0.4 * Math.max(0, Math.sin(t * 12 + i * PI))));
}
const sideText = (b, text, w, h, x, y, z, o) => both((s) => b.decal(textTex(text, o), w, h, [x, y, s * z], s > 0 ? 'left' : 'right'));

function police() {
  const r = new Rig();
  r.view = [1, 0.32, 0.95];
  r.face = new Face({ lid: C.white, iris: '#2d72c4', sass: 0.7 });
  const [xf, xr, R] = [1.7, -1.6, 0.72];
  lowFrame(r, -2.3, 2.3, 0.56);
  const b = r.part('body', [0, 2.2, 0], [0, 1, 0]);
  b.prof(shell([[2.55, 0.6, 0.15], [2.62, 1.36, 0.32], [1.1, 1.66, 0.25], [-2.5, 1.72, 0.3], [-2.6, 0.6, 0.2]], [xf, xr], R, 0.6), 2.45, C.white, 0, { bevel: 0.2 });
  both((s) => {
    b.box(1.72, 0.62, 0.06, C.navy, 0.04, 1.04, s * 1.21, { r: 0.05, ink: 0.022 });
    b.box(4.5, 0.1, 0.05, C.blue, -0.05, 1.5, s * 1.2, { r: 0.02, ink: 0.014 });
    [-0.35, 0.62].forEach((x) => b.box(0.24, 0.07, 0.07, CHROME, x, 1.28, s * 1.25, { r: 0.03, ink: 0.016 }));
  });
  sideText(b, '警察', 1.15, 0.5, 0.04, 1.0, 1.25, { color: '#ffffff', ink: false, size: 170 });
  tail(b, -2.62, 1.2, 0.88, '110');
  const g = r.part('glass', [-0.3, 3.7, 0], [-0.4, 2.1, 0]);
  g.add(deform(prof([[1.2, 1.6, 0.1], [0.55, 2.78, 0.35], [-1.95, 2.8, 0.4], [-2.4, 1.66, 0.2]], 2.2, { bevel: 0.16 }), (v) => { v.z *= 1 - Math.max(0, v.y - 1.6) * 0.13; }), C.white);
  g.decal(r.face.eyes, 1.95, 1.08, [0.945, 2.2, 0], 'front', 0.5);
  const wt = windowTex(css(C.navy));
  both((s) => [[0.12, 0.8], [-0.8, 0.8], [-1.62, 0.6]].forEach(([x, w]) => {
    const m = g.decal(wt, w, 0.72, g.origin, s > 0 ? 'left' : 'right');
    m.geometry.rotateX(s * -0.14).translate(x - g.origin[0], 2.2 - g.origin[1], s * 1.03);
  }));
  const h = r.part('hood', [1.3, 3.0, 0], [1.8, 1.6, 0]);
  h.prof([[1.12, 1.58, 0.05], [1.12, 1.8, 0.1], [2.5, 1.5, 0.2], [2.5, 1.3, 0.05]], 1.8, C.navy, 0, { bevel: 0.06 });
  // 车头防撞护栏
  const k = bumper(r, 2.72, 0.66, 2.4, 0.46, [2.4, 0, 0], null);
  both((s) => k.tube([[2.72, 0.8, s * 0.42], [2.92, 0.95, s * 0.42], [2.86, 1.32, s * 0.4]], 0.055, C.dark, { ink: 0.018 }));
  k.cyl('z', 0.055, 0.95, C.dark, 2.87, 1.3, 0, { ink: 0.018 });
  roundLamps(r, 2.56, 1.12, 0.84);
  engine(r, 1.6, 1.02, [0.9, 0.85, 0], 0.72);
  mirrorsSmall(g, 1.0, 1.82, 1.2, C.navy);
  const flash = lightBar(r, -0.55, 2.8, 1.5);
  const sp = r.part('spare', [-1.6, 0.6, 0], [-2.7, 1.5, 0]);
  sp.cyl('x', 0.5, 0.2, C.tire, -2.68, 1.62, 0); sp.cyl('x', 0.3, 0.24, C.navy, -2.7, 1.62, 0, { ink: 0.02 });
  [xf, xr].forEach((x) => both((s) => r.wheel(x, s * 1.06, R, 0.48, C.steel)));
  r.act = { label: '闪警灯', line: 'act_police', siren: true, fn: flash };
  return r.finish();
}
function mirrorsSmall(b, x, y, z, color) {
  both((s) => {
    b.box(0.08, 0.07, 0.3, C.dark, x, y, s * (z - 0.12), { r: 0.02, ink: 0.014 });
    b.box(0.16, 0.26, 0.2, color, x, y + 0.08, s * (z + 0.08), { r: 0.06, ink: 0.026 });
  });
}

function ambulance() {
  const r = new Rig();
  r.view = [1, 0.32, 0.95];
  r.face = new Face({ lid: C.red, iris: '#2f9e8f', sass: 0.1 });
  const [xf, xr, R] = [1.95, -1.75, 0.74];
  lowFrame(r, -2.8, 2.6, 0.58);
  const c = r.part('cab', [1.3, 1.6, 0], [1.6, 1.4, 0]);
  c.prof(shell([[2.98, 0.62, 0.14], [3.04, 1.42, 0.3], [2.4, 1.7, 0.2], [1.62, 2.92, 0.3], [0.5, 2.95, 0.05], [0.5, 0.62, 0.05]], [xf], R, 0.62), 2.36, C.white, 0, { bevel: 0.17 });
  c.decal(r.face.eyes, 1.95, 1.12, [2.05, 2.32, 0], 'front', 0.575);
  cabWindows(c, 1.08, 2.25, 1.19, 0.95, 0.85, C.red);
  both((s) => { c.box(0.9, 0.16, 0.06, C.red, 1.0, 1.62, s * 1.18, { r: 0.03, ink: 0.016 }); c.box(0.24, 0.07, 0.07, CHROME, 0.78, 1.42, s * 1.2, { r: 0.03, ink: 0.016 }); });
  mirrorsSmall(c, 2.02, 1.86, 1.28, C.red);
  const h = r.part('hood', [1.4, 2.6, 0], [2.6, 1.6, 0]);
  h.prof([[2.32, 1.62, 0.05], [2.32, 1.82, 0.08], [2.98, 1.54, 0.12], [2.98, 1.36, 0.05]], 1.7, C.red, 0, { bevel: 0.06 });
  const b = r.part('body', [-0.8, 2.4, 0], [-1.2, 1.8, 0]);
  b.prof(shell([[0.46, 0.62, 0.05], [0.46, 3.42, 0.22], [-3.05, 3.42, 0.28], [-3.05, 0.62, 0.14]], [xr], R, 0.62), 2.6, C.white, 0, { bevel: 0.16 });
  both((s) => {
    b.box(3.42, 0.32, 0.06, C.red, -1.3, 1.78, s * 1.29, { r: 0.04, ink: 0.02 });
    b.box(3.42, 0.09, 0.05, C.amber, -1.3, 1.52, s * 1.29, { r: 0.02, ink: 0.012 });
    b.cyl('z', 0.5, 0.06, C.cream, -0.55, 2.62, s * 1.29, { ink: 0.026 });
    b.box(0.66, 0.22, 0.08, C.red, -0.55, 2.62, s * 1.31, { r: 0.04, ink: 0.014 });
    b.box(0.22, 0.66, 0.08, C.red, -0.55, 2.62, s * 1.31, { r: 0.04, ink: 0.014 });
    b.decal(windowTex(css(C.white)), 1.15, 0.72, [-2.0, 2.65, s * 1.312], s > 0 ? 'left' : 'right');
    b.box(0.1, 1.6, 0.06, C.steel, -3.07, 2.4, s * 0.06, { r: 0.02, ink: 0.012 });
  });
  sideText(b, '120', 0.95, 0.42, -0.35, 1.13, 1.312, { color: '#d8434f', ink: false, size: 190 });
  b.box(0.05, 0.07, 1.8, C.amber, -3.08, 3.1, 0, { r: 0.02, ink: 0.014, shade: 0 });
  tail(b, -3.08, 1.2, 0.95, '120');
  engine(r, 2.0, 1.05, [0.9, 0.9, 0], 0.7);
  roundLamps(r, 3.02, 1.14, 0.8);
  bumper(r, 3.16, 0.68, 2.36, 0.46, [2.5, 0, 0], null);
  const flash = lightBar(r, 1.0, 2.94, 1.6, C.blue, C.red);
  [xf, xr].forEach((x) => both((s) => r.wheel(x, s * 1.04, R, 0.5, C.red)));
  r.act = { label: '响警笛', line: 'act_ambulance', siren: true, fn: flash };
  return r.finish();
}

function schoolbus() {
  const r = new Rig();
  r.view = [1, 0.32, 0.9];
  r.face = new Face({ lid: C.yellow, iris: '#8a5a2b', sass: 0 });
  const [xf, xr, R] = [2.85, -2.2, 0.8];
  rails(r, -3.6, 3.6, 0.86);
  shaft(r, -2.0, 1.9, 0.8);
  const b = r.part('body', [-0.4, 2.6, 0], [-0.6, 2.0, 0]);
  b.prof(shell([[2.12, 0.86, 0.05], [2.16, 2.0, 0.08], [1.92, 3.5, 0.35], [-3.8, 3.54, 0.4], [-3.85, 0.86, 0.18]], [xr], R, 0.86), 2.6, C.yellow, 0, { bevel: 0.16 });
  b.prof([[1.86, 3.42, 0.05], [1.7, 3.66, 0.15], [-3.6, 3.7, 0.15], [-3.76, 3.42, 0.05]], 2.3, C.cream, 0, { bevel: 0.1 });
  b.decal(r.face.eyes, 2.2, 1.15, [2.085, 2.72, 0], 'front', 0.16);
  const wt = windowTex('#3d404d');
  both((s) => {
    for (let i = 0; i < 5; i++) b.decal(wt, 0.86, 0.86, [1.24 - i * 1.06, 2.76, s * 1.312], s > 0 ? 'left' : 'right');
    [2.12, 1.26].forEach((y) => b.box(5.7, 0.1, 0.05, C.dark, -0.95, y, s * 1.3, { r: 0.02, ink: 0.01 }));
    [1, -1].forEach((k) => b.ball(0.13, k * s > 0 ? C.red : C.amber, 1.78, 3.62, s * 0.95 - k * s * 0.17, { ink: 0.02, shade: 0 }));
  });
  sideText(b, '校车', 1.35, 0.6, -0.35, 1.7, 1.312, { color: '#3d404d', ink: false, size: 180 });
  tail(b, -3.87, 1.36, 0.98, 'BUS');
  mirrors(b, 2.2, 2.6, 1.62, C.dark);
  // 长鼻子
  const h = r.part('hood', [1.6, 2.2, 0], [3.0, 1.6, 0]);
  h.add(deform(prof([[2.1, 1.0, 0.05], [2.1, 2.02, 0.12], [3.9, 1.8, 0.28], [3.92, 1.0, 0.1]], 1.7, { bevel: 0.15 }), (v) => { v.z *= 1 - Math.max(0, v.x - 2.1) * 0.05; }), C.yellow);
  h.box(1.3, 0.05, 0.12, C.dark, 2.95, 1.96, 0, { r: 0.02, ink: 0.012, rot: [0, 0, -0.12] });
  both((s) => {
    const f = r.part('fender', [1.0, 0.4, s * 1.5], [xf, 1.5, s]);
    f.prof([[3.9, 1.0, 0.05], [3.84, 1.62, 0.25], [3.1, 1.82, 0.35], [2.2, 1.72, 0.25], [2.05, 1.0, 0.05], ...arc(xf, R, 0.92, PI - 0.22, 0.22, 12)], 0.62, C.yellow, s * 1.02, { bevel: 0.1 });
  });
  const g = r.part('grille', [2.2, 0.6, 0], [3.95, 1.4, 0]);
  g.box(0.14, 0.72, 1.0, CHROME, 3.95, 1.4, 0, { r: 0.08 });
  for (let i = 0; i < 4; i++) g.box(0.08, 0.07, 0.8, C.black, 4.01, 1.18 + i * 0.15, 0, { r: 0.02, ink: 0 });
  roundLamps(r, 3.86, 1.36, 0.98, 0.21);
  bumper(r, 4.12, 0.78, 2.6, 0.5, [2.6, 0, 0], null);
  engine(r, 2.95, 1.42, [0.7, 0.9, 0], 0.8);
  const sign = r.part('stopsign', [0, 1.0, 2.2], [0.75, 1.68, 1.34]);
  sign.box(0.5, 0.08, 0.06, C.dark, 0.98, 1.68, 1.35, { r: 0.02, ink: 0.014 });
  sign.cyl('z', 0.34, 0.07, C.red, 1.3, 1.68, 1.36, { seg: 8, ink: 0.026 });
  sign.decal(textTex('停', { ink: false, color: '#ffffff', size: 190 }), 0.72, 0.34, [1.3, 1.68, 1.4], 'left');
  both((s) => { r.wheel(xf, s * 1.08, R, 0.5, C.dark); r.wheel(xr, s * 1.08, R, 0.52, C.dark); });
  r.act = { label: '伸停牌', line: 'act_schoolbus', fn: (q) => { sign.group.rotation.y = -q * 1.45; } };
  return r.finish();
}

function icecream() {
  const r = new Rig();
  r.view = [1, 0.32, 0.95];
  r.face = new Face({ lid: C.pink, iris: '#8a5a2b', sass: 0 });
  const [xf, xr, R] = [1.7, -1.6, 0.68];
  lowFrame(r, -2.5, 2.4, 0.54);
  const b = r.part('body', [0, 2.3, 0], [0, 1.5, 0]);
  b.prof([[2.78, 1.3, 0.1], [2.6, 1.95, 0.25], [2.12, 3.12, 0.5], [-2.6, 3.12, 0.6], [-2.76, 1.3, 0.1]], 2.44, C.cream, 0, { bevel: 0.26 });
  b.prof(shell([[2.86, 0.56, 0.2], [2.92, 1.5, 0.35], [2.6, 1.72, 0.1], [-2.8, 1.72, 0.15], [-2.84, 0.56, 0.25]], [xf, xr], R, 0.56), 2.56, C.pink, 0, { bevel: 0.2 });
  // 奶油顺着车身往下滴
  both((s) => {
    for (let i = 0; i < 12; i++) {
      const long = [0.1, 0.24, 0.05, 0.18][i % 4];
      b.box(0.4, 0.26 + long, 0.07, C.cream, -2.3 + i * 0.41, 1.66 - long / 2, s * 1.27, { r: 0.13, ink: 0.014, shade: 0 });
    }
    b.box(4.9, 0.14, 0.09, C.cream, -0.04, 1.76, s * 1.26, { r: 0.04, ink: 0, shade: 0 });
    b.decal(windowTex(css(C.pink)), 0.72, 0.72, [1.62, 2.38, s * 1.232], s > 0 ? 'left' : 'right');
  });
  b.decal(r.face.eyes, 1.95, 1.08, [2.4, 2.46, 0], 'front', 0.39);
  tail(b, -2.86, 1.0, 0.86, 'ICE');
  both((s) => {
    const w = r.part('counter', [0, 0.6, s * 2.2], [-0.6, 2.2, s * 1.22]);
    w.box(2.5, 0.96, 0.08, C.dark, -0.6, 2.36, s * 1.2, { r: 0.06 });
    [[-1.3, C.pink], [-0.6, C.mint], [0.1, C.yellow]].forEach(([x, c]) => { // 橱窗里的小冰淇淋
      w.cyl('y', 0.03, 0.3, C.orange, x, 2.1, s * 1.27, { r1: 0.13, ink: 0.014 });
      w.ball(0.18, c, x, 2.36, s * 1.27, { ink: 0.018 });
    });
    w.box(2.7, 0.12, 0.42, C.white, -0.6, 1.88, s * 1.4, { r: 0.05 });
    for (let i = 0; i < 8; i++) w.box(0.35, 0.08, 0.72, i % 2 ? C.white : C.red, -1.82 + i * 0.35, 2.9, s * 1.5, { r: 0.03, rot: [s * 0.42, 0, 0], ink: 0.018 });
  });
  const k = r.part('cone', [0, 1.6, 0], [-0.6, 3.1, 0]);
  k.cyl('y', 0.62, 0.12, C.pink, -0.6, 3.14, 0);
  const sp = r.sub(k);
  sp.cyl('y', 0.16, 0.85, C.orange, -0.6, 3.58, 0, { r1: 0.44 });
  [[0.25, 3.42], [0.33, 3.65], [0.41, 3.88]].forEach(([q, y]) => sp.add(new THREE.TorusGeometry(q, 0.03, 6, 24).rotateX(PI / 2), C.brown, { at: [-0.6, y, 0], ink: 0 }));
  sp.ball(0.52, C.pink, -0.6, 4.22, 0);
  sp.ball(0.4, C.white, -0.58, 4.72, 0.02);
  sp.ball(0.14, C.red, -0.56, 5.16, 0.02, { ink: 0.024, shade: 0 });
  for (let i = 0; i < 12; i++) { const a = i * 2.4; const y = 0.05 + (i % 4) * 0.11; const q = Math.sqrt(0.27 - y * y); sp.box(0.13, 0.05, 0.05, [C.yellow, C.blue, C.green][i % 3], -0.6 + Math.cos(a) * q, 4.22 + y, Math.sin(a) * q, { r: 0.02, rot: [0, i, 0.4], ink: 0.01, shade: 0 }); }
  roundLamps(r, 2.88, 1.14, 0.82);
  bumper(r, 3.02, 0.66, 2.4, 0.44, [2.4, 0, 0], null);
  [xf, xr].forEach((x) => both((s) => r.wheel(x, s * 1.06, R, 0.48, C.white)));
  r.act = { label: '转冰淇淋', line: 'act_icecream', fn: (q, t) => { sp.group.rotation.y = q * t * 4; } };
  return r.finish();
}

// 垃圾车和洒水车的车头底盘
function workTruck(r, o) {
  r.face = new Face({ lid: o.color, iris: o.iris, sass: o.sass });
  rails(r, -3.7, 3.2);
  shaft(r, -1.9, 1.7);
  flatCab(r, { x0: 1.3, x1: 3.4, y0: 1.1, y1: 3.2, w: 2.6, color: o.color, trim: o.trim, logo: o.logo, dir: [1.2, 2.6, 0] });
  engine(r, 2.3, 1.55, [0.6, 0.9, 0], 0.95);
  roundLamps(r, 3.44, 1.42, 0.95);
  bumper(r, 3.6, 0.84, 2.85, 0.6, [2.7, 0, 0], o.plate);
  tank(r, 'fueltank', 0.55, 0.85, -1.08, 0.8, 0.28, C.orange, [0, 0, -2.2]);
  both((s) => r.wheel(2.4, s * 1.08, 0.82, 0.62, o.rim));
  dualAxle(r, -1.75, o.rim);
}
function garbage() {
  const r = new Rig();
  r.view = [1, 0.32, 0.9];
  workTruck(r, { color: C.green, trim: C.cream, logo: '净净', plate: 'OK', iris: '#8a5a2b', sass: 0.3, rim: C.yellow });
  const b = r.part('bed', [-0.4, 2.4, 0], [-0.9, 2.2, 0]);
  b.box(4.0, 0.22, 2.3, C.dark, -0.95, 1.34, 0);
  b.prof([[1.05, 1.42, 0.08], [1.05, 3.3, 0.35], [-2.75, 3.5, 0.25], [-2.75, 1.42, 0.05]], 2.7, C.cream, 0, { bevel: 0.16 });
  both((s) => {
    [0.75, -0.42, -1.6].forEach((x) => b.box(0.16, 1.78, 0.1, C.green, x, 2.36, s * 1.36, { r: 0.04, ink: 0.022 }));
    b.box(3.7, 0.2, 0.1, C.green, -0.86, 1.6, s * 1.36, { r: 0.04, ink: 0.022 });
  });
  sideText(b, '回收', 1.0, 0.5, -1.0, 2.5, 1.4, { color: '#5a9236', ink: false, size: 190 });
  const hp = r.part('hopper', [-1.9, 0.9, 0], [-2.8, 3.4, 0]);
  hp.prof([[-2.8, 1.05, 0.05], [-2.8, 3.48, 0.1], [-3.35, 3.36, 0.35], [-4.15, 2.3, 0.3], [-4.05, 1.05, 0.3]], 2.6, C.green, 0, { bevel: 0.14 });
  both((s) => {
    hp.tube([[-2.95, 3.1, s * 1.34], [-3.5, 2.1, s * 1.36]], 0.09, C.dark, { seg: 4 });
    hp.tube([[-3.4, 2.28, s * 1.36], [-3.75, 1.62, s * 1.36]], 0.055, CHROME, { seg: 4, ink: 0.018 });
  });
  for (let i = 0; i < 4; i++) hp.box(0.06, 0.16, 0.5, i % 2 ? C.dark : C.yellow, -4.14, 1.86, -0.75 + i * 0.5, { r: 0.02, ink: 0.012 });
  const bin = r.sub(hp, [-4.2, 1.5, 0]);
  bin.prof([[-4.2, 0.75, 0.06], [-4.2, 1.5, 0.05], [-4.9, 1.5, 0.05], [-4.8, 0.75, 0.06]], 0.8, C.blue, 0, { bevel: 0.05 });
  bin.box(0.8, 0.1, 0.9, C.yellow, -4.55, 1.55, 0, { r: 0.04 });
  tail(r.builders[0], -3.76, 1.0, 0.85, null);
  r.act = { label: '压一压', line: 'act_garbage', fn: (q, t) => { bin.group.rotation.z = -q * (0.9 + 0.7 * Math.sin(t * 3)); hp.group.rotation.z = -q * 0.12 * (1 + Math.sin(t * 3)); } };
  return r.finish();
}

function sprinkler() {
  const r = new Rig();
  r.view = [1, 0.32, 0.9];
  workTruck(r, { color: C.blue, trim: C.white, logo: '洒洒', plate: 'H2O', iris: '#c9682a', sass: 0.15, rim: C.white });
  const w = r.part('watertank', [-0.6, 2.4, 0], [-1.35, 2.4, 0]);
  [-2.9, -0.2].forEach((x) => w.prof([[x - 0.3, 1.14, 0.05], [x - 0.3, 1.9, 0.05], [x + 0.3, 1.9, 0.05], [x + 0.3, 1.14, 0.05]], 2.0, C.dark));
  w.add(lathe([[0.001, 2.45], [0.72, 2.4], [1.0, 2.15], [1.06, 1.9], [1.06, -1.9], [1.0, -2.15], [0.72, -2.4], [0.001, -2.45]], 40).rotateZ(PI / 2).scale(1, 1, 1.2), C.white, { at: [-1.35, 2.42, 0] });
  [-3.0, -1.35, 0.3].forEach((x) => w.add(cyl('x', 1.085, 1.085, 0.2, 40).scale(1, 1, 1.2), C.blue, { at: [x, 2.42, 0], ink: 0.018 }));
  both((s) => [[-2.15, 2.5, 0.2], [-0.55, 2.5, 0.2], [-2.45, 2.15, 0.12], [-0.85, 2.12, 0.12]].forEach(([x, y, q]) => { // 小水滴
    const z = s * 1.2 * Math.sqrt(1.12 - (y - 2.42) ** 2);
    w.add(lathe([[0.001, -q], [q * 0.8, -q * 0.6], [q, 0], [q * 0.6, q * 0.8], [0.001, q * 1.8]], 16).scale(1, 1, 0.3), 0x6cc3e8, { at: [x, y, z], ink: 0.02, shade: 0 });
  }));
  w.box(3.6, 0.08, 0.7, C.steel, -1.35, 3.5, 0, { r: 0.03, ink: 0.022 });
  w.cyl('y', 0.3, 0.2, C.yellow, -1.35, 3.62, 0);
  both((s) => { w.tube([[-3.55, 1.3, s * 0.3], [-3.86, 1.6, s * 0.3], [-3.86, 3.1, s * 0.3], [-3.3, 3.55, s * 0.3]], 0.045, CHROME, { ink: 0.018 }); });
  for (let i = 0; i < 5; i++) w.cyl('z', 0.04, 0.6, CHROME, -3.86, 1.62 + i * 0.36, 0, { ink: 0.016 });
  const n = r.part('nozzle', [-1.9, 0.2, 0], [-3.95, 0.95, 0]);
  n.cyl('z', 0.1, 2.3, CHROME, -3.9, 0.95, 0, { ink: 0.026 });
  [-0.9, -0.3, 0.3, 0.9].forEach((z) => n.cyl('x', 0.12, 0.26, C.yellow, -4.05, 0.92, z, { r1: 0.07, ink: 0.02 }));
  const jet = r.sub(n);
  [-0.9, -0.3, 0.3, 0.9].forEach((z) => jet.tube([[-4.15, 0.95, z], [-4.7, 1.15, z * 1.25], [-5.3, 0.75, z * 1.5], [-5.6, 0.08, z * 1.6]], 0.075, 0x8fd3ef, { ink: 0.014, shade: 0 }));
  jet.group.scale.setScalar(0.001);
  tail(r.builders[0], -3.76, 1.2, 0.85, null);
  r.act = { label: '洒水啦', line: 'act_sprinkler', fn: (q, t) => { jet.group.scale.setScalar(Math.max(0.001, q * (0.94 + 0.06 * Math.sin(t * 18)))); } };
  return r.finish();
}

function roller() {
  const r = new Rig();
  r.view = [1, 0.34, 0.95];
  r.face = new Face({ lid: C.yellow, iris: '#3aa05a', sass: 0.35 });
  const R = 1.0;
  const X = 2.05;
  const f = r.part('frame');
  f.box(2.9, 0.42, 1.2, C.dark, -1.4, 1.05, 0, { r: 0.08 });
  f.cyl('y', 0.3, 0.7, C.steel, 0.35, 1.05, 0);
  // 前叉：两边抱住大铁轮
  const y = r.part('yoke', [1.0, 1.7, 0], [0.4, 1.1, 0]);
  y.box(0.42, 0.5, 2.96, C.orange, 0.68, 1.12, 0, { r: 0.1 });
  y.box(0.3, 0.42, 2.96, C.orange, X + 1.28, 1.12, 0, { r: 0.1 });
  both((s) => {
    y.box(2.8, 0.42, 0.22, C.orange, X - 0.04, 1.12, s * 1.42, { r: 0.08 });
    y.cyl('z', 0.3, 0.12, C.dark, X, 1.05, s * 1.55, { ink: 0.024 });
    y.cyl('z', 0.14, 0.16, C.yellow, X, 1.05, s * 1.58, { ink: 0.018 });
  });
  for (let i = 0; i < 6; i++) y.box(0.05, 0.2, 0.3, i % 2 ? C.dark : C.yellow, X + 1.45, 1.12, -1.0 + i * 0.4, { r: 0.02, ink: 0.01 });
  const d = r.part('steelroll', [2.4, 0, 0], [X, R, 0]);
  const spin = r.sub(d);
  spin.cyl('z', R, 2.5, CHROME, X, R, 0, { seg: 40, ink: 0.045 });
  both((s) => {
    spin.cyl('z', R * 0.8, 0.06, C.steel, X, R, s * 1.25, { seg: 32, ink: 0.022 });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; spin.cyl('z', 0.11, 0.08, C.yellow, X + Math.cos(a) * 0.55, R + Math.sin(a) * 0.55, s * 1.28, { ink: 0.016 }); }
  });
  r.rollers.push({ g: spin.group, R });
  const h = r.part('hood', [-1.2, 1.9, 0], [-2.2, 1.8, 0]);
  h.prof([[-3.15, 1.12, 0.12], [-3.2, 1.95, 0.35], [-2.2, 2.36, 0.25], [-1.0, 2.42, 0.05], [-1.0, 1.12, 0.05]], 1.5, C.yellow, 0, { bevel: 0.15 });
  both((s) => { for (let i = 0; i < 5; i++) h.box(0.09, 0.5, 0.05, C.dark, -2.85 + i * 0.2, 1.72, s * 0.755, { r: 0.02, ink: 0 }); });
  tail(h, -3.2, 1.5, 0.5, null);
  engine(r, -2.1, 1.75, [-0.6, 1.2, 0], 0.8);
  stack(r, -1.55, 2.3, 3.5, 0.5, [-1.2, 2.6, 0.9]);
  const c = r.part('cab', [0, 2.7, 0], [-0.4, 1.8, 0]);
  c.prof([[-1.15, 1.28, 0.08], [-1.15, 3.5, 0.25], [0.3, 3.5, 0.25], [0.62, 2.4, 0.18], [0.5, 1.28, 0.1]], 1.95, C.yellow, 0, { bevel: 0.14 });
  c.box(1.9, 0.18, 2.24, C.orange, -0.4, 3.56, 0, { r: 0.08 });
  roofGear(c, 0.3, 3.64, 2.0);
  c.decal(r.face.eyes, 1.8, 1.02, [0.49, 2.95, 0], 'front', 0.28);
  c.fitDecal(r.face.lips, 1.2, 0.48, [0.6, 2.05, 0]);
  cabWindows(c, -0.45, 2.88, 0.985, 1.05, 0.95, C.yellow);
  sideText(c, '平平', 1.05, 0.46, -0.4, 1.95, 0.99);
  mirrorsSmall(c, 0.42, 2.9, 1.18, C.orange);
  both((s) => { const l = r.part('headlight', [1.4, 1.4, s * 1.4], [0.9, 1.7, s * 1.2]); l.cyl('y', 0.05, 0.4, C.dark, 0.72, 1.5, s * 1.15, { ink: 0.018 }); lampPair(l, 0.76, 1.78, s * 1.15, 0.4); });
  both((s) => r.wheel(-1.75, s * 1.12, 1.0, 0.66, C.orange, { out: 2 }));
  r.act = { label: '压平平', line: 'act_roller', fn: (q, t) => { y.group.position.y = y.group.userData.home.y + q * 0.035 * Math.sin(t * 40); } };
  return r.finish();
}

function tow() {
  const r = new Rig();
  r.view = [1, 0.32, 0.9];
  rails(r, -3.9, 3.1);
  shaft(r, -2.0, 1.4);
  noseFront(r, { X0: 1.3, cab: C.orange, hood: C.cream, fenL: C.orange, fenR: C.blue, rim: C.yellow, logo: '拉拉', plate: 'SOS', iris: '#2d72c4', sass: 0.6 });
  tank(r, 'fueltank', 0.42, 0.98, 1.08, 1.05, 0.38, CHROME, [0, 0, 2.1]);
  const d = r.part('deck', [-0.6, 0.9, 0], [-2.2, 1.5, 0]);
  d.prof([[-0.45, 1.3, 0.05], [-0.45, 2.05, 0.12], [-3.9, 1.85, 0.12], [-3.95, 1.3, 0.05], [-3.1, 1.3, 0.05], ...arc(-2.0, 0.82, 1.0, PI - 0.5, 0.5, 12), [-0.9, 1.3, 0.05]], 2.7, C.orange, 0, { bevel: 0.1 });
  both((s) => { for (let i = 0; i < 7; i++) d.box(0.32, 0.17, 0.05, i % 2 ? C.dark : C.yellow, -3.5 + i * 0.44, 1.86 + i * 0.018, s * 1.36, { r: 0.02, ink: 0.012 }); });
  tail(d, -3.97, 1.56, 1.0, 'SOS');
  const a = r.part('towarm', [-0.8, 1.8, 0], [-1.25, 2.1, 0]);
  both((s) => {
    a.box(0.5, 0.7, 0.16, C.dark, -1.25, 2.2, s * 0.42, { r: 0.05 });
    a.prof([[-0.95, 2.1, 0.1], [-1.1, 2.55, 0.12], [-4.1, 4.02, 0.1], [-4.25, 3.75, 0.1]], 0.2, C.yellow, s * 0.42, { bevel: 0.05 });
    a.tube([[-1.9, 2.0, s * 0.42], [-2.9, 3.2, s * 0.42]], 0.08, CHROME, { seg: 4 });
  });
  [-2.2, -3.2].forEach((x, i) => a.box(0.2, 0.2, 0.8, C.dark, x, 2.92 + i * 0.5, 0, { r: 0.04, ink: 0.022 }));
  a.cyl('z', 0.24, 1.0, C.dark, -4.12, 3.86, 0);
  a.cyl('z', 0.34, 0.6, C.red, -1.3, 2.62, 0);
  const hk = r.sub(a, [-4.35, 3.8, 0], 'hook');
  hk.cyl('y', 0.035, 1.1, C.dark, -4.36, 3.25, 0, { ink: 0.012 });
  hk.box(0.3, 0.32, 0.3, C.red, -4.36, 2.66, 0, { r: 0.1 });
  hk.tube([[-4.36, 2.5, 0], [-4.36, 2.36, 0], [-4.2, 2.22, 0], [-4.32, 2.06, 0], [-4.52, 2.14, 0]], 0.06, CHROME);
  // 车尾托架：托住坏车的轮子
  const k = r.part('towfork', [-1.6, 0, 0], [-4.0, 0.8, 0]);
  k.box(1.1, 0.2, 0.36, C.steel, -4.4, 0.72, 0, { r: 0.05 });
  k.box(0.22, 0.2, 2.1, C.yellow, -4.9, 0.66, 0, { r: 0.05 });
  both((s) => k.box(0.5, 0.12, 0.2, C.dark, -5.1, 0.58, s * 0.9, { r: 0.04 }));
  const flash = lightBar(r, 0.35, 3.62, 1.7, C.amber, C.amber);
  dualAxle(r, -2.0, C.yellow);
  r.act = { label: '升拖臂', line: 'act_tow', fn: (q, t) => { a.group.rotation.z = -q * 0.28; hk.group.rotation.z = q * (0.28 + 0.12 * Math.sin(t * 3)); flash(q, t); } };
  return r.finish();
}

function doublebus() {
  const r = new Rig();
  r.view = [1, 0.3, 0.9];
  r.face = new Face({ lid: C.red, iris: '#2f9e8f', sass: 0 });
  const [xf, xr, R] = [2.3, -2.2, 0.8];
  rails(r, -3.4, 3.4, 0.86);
  const b = r.part('body', [0, 1.8, 0], [0, 1.8, 0]);
  b.prof(shell([[3.62, 0.78, 0.18], [3.68, 2.7, 0.1], [-3.6, 2.7, 0.1], [-3.62, 0.78, 0.22]], [xf, xr], R, 0.78), 2.6, C.red, 0, { bevel: 0.18 });
  b.decal(r.face.eyes, 2.2, 1.14, [3.695, 1.98, 0], 'front', 0.03);
  const wt = windowTex('#b93541');
  both((s) => {
    for (let i = 0; i < 4; i++) b.decal(wt, 1.12, 0.82, [1.5 - i * 1.26, 2.05, s * 1.312], s > 0 ? 'left' : 'right');
    b.box(0.72, 1.62, 0.06, C.cream, 3.02, 1.78, s * 1.3, { r: 0.06, ink: 0.022 });
    b.box(0.54, 1.2, 0.06, 0x8fc1d6, 3.02, 1.92, s * 1.33, { r: 0.05, ink: 0.016, shade: 0 });
    b.box(5.0, 0.1, 0.05, C.yellow, -0.7, 1.44, s * 1.3, { r: 0.02, ink: 0.012 });
  });
  tail(b, -3.64, 1.2, 0.98, '2F');
  const u = r.part('glass', [0, 4.0, 0], [0, 3.4, 0]);
  u.prof([[3.68, 2.86, 0.08], [3.42, 4.42, 0.5], [-3.5, 4.42, 0.55], [-3.6, 2.86, 0.08]], 2.6, C.red, 0, { bevel: 0.2 });
  u.box(7.3, 0.24, 2.68, C.cream, 0.03, 2.8, 0, { r: 0.07 });
  u.prof([[3.1, 4.36, 0.05], [2.95, 4.58, 0.12], [-3.0, 4.58, 0.12], [-3.2, 4.36, 0.05]], 2.0, C.cream, 0, { bevel: 0.08 });
  u.decal(wt, 2.2, 0.98, [3.575, 3.58, 0], 'front', 0.165);
  both((s) => { for (let i = 0; i < 5; i++) u.decal(wt, 1.12, 0.86, [2.5 - i * 1.26, 3.6, s * 1.312], s > 0 ? 'left' : 'right'); });
  const g = r.part('routesign', [2.0, 1.6, 0], [3.72, 2.8, 0]);
  g.box(0.12, 0.36, 1.7, C.dark, 3.74, 2.8, 0, { r: 0.05 });
  g.decal(textTex('车车小镇', { color: '#ffd34d', ink: false, size: 118 }), 1.6, 0.68, [3.81, 2.8, 0]);
  roundLamps(r, 3.68, 1.1, 0.95, 0.21);
  bumper(r, 3.82, 0.74, 2.6, 0.46, [2.5, 0, 0], null);
  engine(r, -2.9, 1.4, [-0.9, 0.3, 0], 0.8);
  mirrorsSmall(b, 3.66, 2.3, 1.46, C.dark);
  const bell = r.part('bell', [1.0, 1.2, 0], [2.3, 5.0, 0]);
  both((s) => bell.box(0.1, 0.62, 0.1, C.dark, 2.3, 4.84, s * 0.38, { r: 0.03, ink: 0.018 }));
  bell.box(0.12, 0.1, 0.92, C.dark, 2.3, 5.16, 0, { r: 0.03, ink: 0.018 });
  const sw = r.sub(bell, [2.3, 5.12, 0]);
  sw.add(lathe([[0.001, 0.34], [0.12, 0.32], [0.17, 0.12], [0.27, 0], [0.001, 0]], 20), C.yellow, { at: [2.3, 4.76, 0], ink: 0.026 });
  sw.ball(0.07, C.dark, 2.3, 4.74, 0, { ink: 0.014 });
  both((s) => { r.wheel(xf, s * 1.08, R, 0.52, C.cream); r.wheel(xr, s * 1.08, R, 0.52, C.cream); });
  r.act = { label: '叮叮响', line: 'act_doublebus', fn: (q, t) => { sw.group.rotation.x = q * Math.sin(t * 9) * 0.7; } };
  return r.finish();
}

export const VEHICLES = [
  { id: 'dump', name: '自卸车', build: dump },
  { id: 'lowboy', name: '大件运输车', build: lowboy },
  { id: 'spmt', name: '超多轮平板车', build: spmt },
  { id: 'excavator', name: '挖掘机', build: excavator },
  { id: 'crane', name: '起重机', build: crane },
  { id: 'mixer', name: '搅拌车', build: mixer },
  { id: 'loader', name: '铲车', build: loader },
  { id: 'dozer', name: '推土机', build: dozer },
  { id: 'fire', name: '消防车', build: fire },
  { id: 'amphibus', name: '水陆两栖巴士', build: amphibus },
  { id: 'car', name: '小轿车', build: () => car(false), ev: () => car(true) },
  { id: 'police', name: '警车', build: police },
  { id: 'ambulance', name: '救护车', build: ambulance },
  { id: 'schoolbus', name: '校车', build: schoolbus },
  { id: 'icecream', name: '冰淇淋车', build: icecream },
  { id: 'garbage', name: '垃圾车', build: garbage },
  { id: 'sprinkler', name: '洒水车', build: sprinkler },
  { id: 'roller', name: '压路机', build: roller },
  { id: 'tow', name: '清障车', build: tow },
  { id: 'doublebus', name: '双层巴士', build: doublebus },
];
