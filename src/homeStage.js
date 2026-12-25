// 车车工厂的布景：室内修车工坊。奶油色墙、拱形大窗、工具墙、零件箱、吊灯，中间一个黄黑边的圆转盘。
// 房间跟着镜头转，车和转盘一起在房间里转；所以怎么转，墙和道具都在车后面，不会挡住车，也不会穿墙。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { PAL, arc, canvasTex, css, lathe, prof } from './kit.js';
import { model } from './road.js';

const CREAM = 0xfdf0d5;
const WOOD = 0xc98a55;
const WOOD_DARK = 0xa86c3e;
const BLUE = 0xa9d3ea;
const LINE = 0x6b4a35; // 墙上的细线用深棕色，比车身的黑线淡，车更突出
const FLOOR_Y = -0.26; // 地面比转盘低一点，车停在转盘上（y = 0）
const TOP = 8.6; // 天花板高度（房间自己的单位）
const { clamp } = THREE.MathUtils;

const basic = (o) => new THREE.MeshBasicMaterial({ fog: false, ...o });

// 道具的明暗直接画进顶点颜色：房间跟着镜头转，明暗也不会跟着跳，还省掉灯光计算
function prop(fn) {
  const g = model((b) => {
    // 背景里的方块圆角少分几段，面数省一大半
    b.box = (w, h, d, color, x, y, z, o = {}) => b.add(new RoundedBoxGeometry(w, h, d, 1, Math.min(o.r || 0.08, w / 2.01, h / 2.01, d / 2.01)), color, { at: [x, y, z], ...o });
    fn(b);
  });
  g.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = false;
    const { color, normal } = o.geometry.attributes;
    if (!color) return;
    for (let i = 0; i < color.count; i++) {
      const x = normal.getX(i);
      const y = normal.getY(i);
      const k = y > 0.6 ? 1.08 : y < -0.5 ? 0.76 : x > 0.6 ? 0.84 : x < -0.6 ? 0.9 : 1;
      color.setXYZ(i, Math.min(1, color.getX(i) * k), Math.min(1, color.getY(i) * k), Math.min(1, color.getZ(i) * k));
    }
    o.material.dispose();
    o.material = basic({ vertexColors: true, side: THREE.DoubleSide });
  });
  return g;
}

function card(map, w, h, x, y, z, o = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), basic({ map, transparent: true, depthWrite: false, ...o }));
  m.position.set(x, y, z);
  return m;
}

/* ---------- 贴图 ---------- */
// 8×8 块地砖，几块淡蓝色；铺满整个地面
const tileTex = () => {
  const t = canvasTex(1024, 1024, (x) => {
    x.fillStyle = css(0xfbf0da);
    x.fillRect(0, 0, 1024, 1024);
    x.fillStyle = css(0xf6e8cc);
    [[0, 0], [3, 1], [6, 2], [1, 3], [4, 4], [7, 5], [2, 6], [5, 7]].forEach(([i, j]) => x.fillRect(i * 128, j * 128, 128, 128));
    x.fillStyle = css(0xb9dcec);
    [[2, 0], [6, 1], [0, 2], [4, 3], [7, 4], [1, 5], [5, 6], [3, 7]].forEach(([i, j]) => x.fillRect(i * 128, j * 128, 128, 128));
    x.strokeStyle = css(0xdcc4a0);
    x.lineWidth = 5;
    x.beginPath();
    for (let i = 0; i <= 8; i++) { x.moveTo(i * 128, 0); x.lineTo(i * 128, 1024); x.moveTo(0, i * 128); x.lineTo(1024, i * 128); }
    x.stroke();
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};

// 一格黄、一格黑的斜条，首尾能接上
const hazardTex = () => {
  const t = canvasTex(128, 64, (x) => {
    x.fillStyle = css(0xffc931);
    x.fillRect(0, 0, 128, 64);
    x.fillStyle = css(0x3a3a42);
    [-128, 0].forEach((a) => { x.beginPath(); [[a + 32, 64], [a + 96, 64], [a + 128 + 16, 0], [a + 80, 0]].forEach((p) => x.lineTo(...p)); x.fill(); });
    [128].forEach((a) => { x.beginPath(); [[a + 32, 64], [a + 96, 64], [a + 144, 0], [a + 80, 0]].forEach((p) => x.lineTo(...p)); x.fill(); });
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
};

const viewTex = () => canvasTex(512, 300, (x) => {
  const g = x.createLinearGradient(0, 0, 0, 300);
  [[0, '#62bdf0'], [0.55, '#a5def8'], [1, '#dcf3fa']].forEach(([k, c]) => g.addColorStop(k, c));
  x.fillStyle = g;
  x.fillRect(0, 0, 512, 300);
  const puff = (cx, cy, k, a) => {
    x.fillStyle = `rgba(255,255,255,${a})`;
    x.beginPath();
    [[-46, 6, 20], [-20, -8, 28], [14, -14, 32], [44, 2, 22]].forEach(([dx, dy, r]) => { x.moveTo(cx + (dx + r) * k, cy + dy * k); x.arc(cx + dx * k, cy + dy * k, r * k, 0, 7); });
    x.rect(cx - 52 * k, cy, 104 * k, 24 * k);
    x.fill();
  };
  puff(96, 128, 0.95, 0.95); puff(256, 66, 0.8, 0.85); puff(420, 118, 1.1, 0.95); puff(190, 186, 0.6, 0.6);
  // 远处的小镇，颜色很淡
  [[0, 214, 62, '#f7cfae'], [54, 196, 46, '#bcd9ee'], [400, 206, 58, '#f6c3b4'], [452, 188, 60, '#f8dda6']].forEach(([a, b, w, c]) => { x.fillStyle = c; x.fillRect(a, b, w, 110); });
  x.fillStyle = '#a9d88c';
  x.beginPath(); x.moveTo(0, 300); x.lineTo(0, 256);
  x.quadraticCurveTo(120, 220, 256, 256); x.quadraticCurveTo(400, 288, 512, 244); x.lineTo(512, 300); x.fill();
});

const softTex = (rgb, a) => canvasTex(64, 64, (x) => {
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
});

/* ---------- 房间的壳：后墙两头拐一个大圆角，变成左右两面墙，一直伸到镜头后面 ---------- */
function shell(half) {
  const r = 2.6;
  const path = [[-half, 70]];
  for (let i = 0; i <= 8; i++) { const a = Math.PI + (i / 8) * (Math.PI / 2); path.push([-half + r + Math.cos(a) * r, r + Math.sin(a) * r]); }
  for (let i = 0; i <= 8; i++) { const a = Math.PI * 1.5 + (i / 8) * (Math.PI / 2); path.push([half - r + Math.cos(a) * r, r + Math.sin(a) * r]); }
  path.push([half, 70]);
  const pos = [];
  const col = [];
  const c = new THREE.Color();
  // 每一条：从 y0 到 y1，往屋里凸出 out
  const strip = (y0, y1, out, color) => {
    for (let i = 0; i + 1 < path.length; i++) {
      const q = [path[i], path[i + 1]].map(([x, z], n) => {
        const near = path[clamp(i + n, 1, path.length - 2)];
        const side = near[0] < 0 ? -1 : 1;
        const nx = Math.min(1, Math.max(0, Math.abs(near[0]) - (half - r)) / r); // 0 后墙，1 侧墙
        const nz = Math.sqrt(1 - nx * nx);
        return [x - side * nx * out, z + nz * out, 1 - 0.09 * nx];
      });
      const [a, b] = q;
      for (const [p, y] of [[a, y0], [b, y0], [b, y1], [a, y0], [b, y1], [a, y1]]) {
        pos.push(p[0], y, p[1]);
        c.set(color).multiplyScalar(p[2]).toArray(col, col.length);
      }
    }
  };
  strip(0, 60, 0, CREAM);
  strip(0, 2.05, 0.02, BLUE);
  strip(2.0, 2.24, 0.06, WOOD);
  strip(1.95, 2.0, 0.05, LINE);
  strip(2.24, 2.28, 0.05, LINE);
  strip(0, 0.42, 0.08, WOOD);
  strip(0.42, 0.47, 0.07, LINE);
  strip(TOP - 1.0, TOP, 0.3, WOOD);
  strip(TOP - 1.06, TOP - 1.0, 0.29, LINE);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/* ---------- 拱形大窗 ---------- */
const archPts = (w, y0, y1, rise, n = 24) => [[-w, y0], [w, y0], ...Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI; return [Math.cos(a) * w, y1 + Math.sin(a) * rise]; })];
const vec = (pts) => pts.map(([x, y]) => new THREE.Vector2(x, y));
function archWindow() {
  const g = new THREE.Group();
  const [w, y0, y1, rise] = [4.1, 2.3, 4.2, 2.1];
  const glass = new THREE.ShapeGeometry(new THREE.Shape(vec(archPts(w, y0, y1, rise))));
  const { position: p, uv } = glass.attributes;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + w) / (w * 2), (p.getY(i) - y0) / (y1 + rise - y0));
  const view = new THREE.Mesh(glass, basic({ map: viewTex() }));
  view.position.z = 0.1;
  const s = new THREE.Shape(vec(archPts(w + 0.42, y0 - 0.1, y1, rise + 0.42)));
  s.holes.push(new THREE.Path(vec(archPts(w, y0, y1, rise)).reverse()));
  g.add(view, prop((b) => {
    b.add(new THREE.ExtrudeGeometry(s, { depth: 0.36, bevelEnabled: false }), WOOD, { ink: 0.05, shade: 0.04 });
    [-1.85, 1.85].forEach((x) => b.box(0.2, 1.86 + y1 - y0, 0.14, WOOD, x, y0 + (1.86 + y1 - y0) / 2, 0.18, { r: 0.03, ink: 0.03, shade: 0 }));
    b.box(w * 2, 0.2, 0.14, WOOD, 0, y1, 0.2, { r: 0.03, ink: 0.03, shade: 0 });
    b.box(w * 2 + 1.7, 0.34, 0.9, WOOD, 0, y0 - 0.12, 0.42, { r: 0.1, ink: 0.05, shade: 0.06 });
  }));
  // 玻璃上两道斜斜的反光
  const shine = new THREE.Mesh(new THREE.ShapeGeometry([[[-3.4, 2.7], [-2.9, 2.7], [-2.1, 4], [-2.6, 4]], [[2.3, 4.45], [2.6, 4.45], [3.2, 5.3], [2.9, 5.3]]].map((q) => new THREE.Shape(vec(q)))), basic({ color: 0xffffff, transparent: true, opacity: 0.4, depthWrite: false }));
  shine.position.z = 0.13;
  g.add(shine);
  return g;
}

/* ---------- 左边：工具墙和红色工具车 ---------- */
const spare = (b, x, y, z, r) => {
  b.add(new THREE.TorusGeometry(r * 0.72, r * 0.28, 10, 28), PAL.tire, { at: [x, y, z], ink: 0.045, shade: 0 });
  b.cyl('z', r * 0.5, 0.2, 0xc7d0d9, x, y, z, { ink: 0.03, shade: 0 });
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; b.cyl('z', r * 0.09, 0.08, 0x59616e, x + Math.cos(a) * r * 0.3, y + Math.sin(a) * r * 0.3, z + 0.11, { ink: 0, shade: 0, seg: 10 }); }
};
function toolBoard() {
  const g = new THREE.Group();
  const [w, h] = [5.4, 3.7];
  g.add(prop((b) => {
    b.box(w, h, 0.22, WOOD, 0, 0, 0.12, { r: 0.1, ink: 0.05, shade: 0.05 });
    b.box(w - 0.44, h - 0.44, 0.1, 0xfff6e2, 0, 0, 0.22, { r: 0.04, ink: 0.025, shade: 0 });
  }));
  g.add(card(canvasTex(256, 176, (x) => {
    x.fillStyle = 'rgba(150,115,80,0.42)';
    for (let i = 0; i < 16; i++) for (let j = 0; j < 11; j++) { x.beginPath(); x.arc(8 + i * 16, 8 + j * 16, 2.2, 0, 7); x.fill(); }
  }), w - 0.6, h - 0.6, 0, 0, 0.29));
  g.add(prop((b) => {
    const z = 0.42;
    // 扳手：两头开口
    const jaw = (cy, up) => {
      const a = up * (Math.PI / 2);
      const [out, inn] = [arc(0, 0, 0.46, a + 0.52, a + Math.PI * 2 - 0.52, 18), arc(0, 0, 0.21, a + Math.PI * 2 - 0.9, a + 0.9, 10)];
      b.add(prof([...out, ...inn], 0.2, { bevel: 0.03 }), 0xaab6c2, { at: [-1.95, cy, z], ink: 0.045, shade: 0.05 });
    };
    b.box(0.34, 1.75, 0.17, 0xaab6c2, -1.95, 0.05, z, { r: 0.05, ink: 0.045, shade: 0 });
    jaw(1.12, 1); jaw(-1.05, -1);
    // 螺丝刀
    b.box(0.13, 1.25, 0.12, 0xb9c4cf, -1.0, 0.72, z, { r: 0.03, ink: 0.04, shade: 0 });
    b.cyl('y', 0.25, 1.2, 0xff9a2e, -1.0, -0.5, z, { r1: 0.2, ink: 0.045, shade: 0.1 });
    b.cyl('y', 0.17, 0.16, 0xd8434f, -1.0, 0.16, z, { ink: 0.035, shade: 0 });
    // 锤子
    b.box(0.26, 1.35, 0.2, 0xffc53d, 0.12, -0.45, z, { r: 0.08, ink: 0.045, shade: 0.08 });
    b.box(0.2, 0.7, 0.16, 0xb98352, 0.12, 0.5, z, { r: 0.04, ink: 0.04, shade: 0 });
    b.prof([[-0.5, 0.78, 0.05], [0.3, 0.78, 0.05], [0.62, 1.0, 0.06], [0.3, 1.26, 0.12], [-0.5, 1.26, 0.05]], 0.34, 0x9aa7b5, z, { at: [0.12, 0, z], ink: 0.045, bevel: 0.04 });
    // 胎压表
    b.tube([[1.62, 0.55, z], [1.3, 0.1, z], [0.95, 0.25, z], [0.98, 0.95, z]], 0.07, 0x4a4d59, { ink: 0.03, shade: 0 });
    b.cyl('z', 0.17, 0.18, 0xaab6c2, 0.98, 1.05, z, { ink: 0.04, shade: 0 });
    b.cyl('z', 0.62, 0.2, 0xd8434f, 1.72, 0.92, z, { ink: 0.05, shade: 0, seg: 32 });
    b.cyl('z', 0.47, 0.08, 0xffffff, 1.72, 0.92, z + 0.1, { ink: 0.02, shade: 0, seg: 32 });
    // 两个备胎
    spare(b, 0.92, -0.92, z, 0.62);
    spare(b, 2.0, -0.92, z, 0.62);
  }));
  g.add(card(canvasTex(128, 128, (x) => {
    x.translate(64, 64);
    x.strokeStyle = '#17161d';
    x.lineWidth = 5;
    for (let i = 0; i < 7; i++) { const a = Math.PI * 0.8 + (i / 6) * Math.PI * 1.4; x.beginPath(); x.moveTo(Math.cos(a) * 42, Math.sin(a) * 42); x.lineTo(Math.cos(a) * 54, Math.sin(a) * 54); x.stroke(); }
    x.strokeStyle = '#d8434f';
    x.lineWidth = 9;
    x.beginPath(); x.moveTo(0, 0); x.lineTo(26, -30); x.stroke();
    x.fillStyle = '#17161d';
    x.beginPath(); x.arc(0, 0, 9, 0, 7); x.fill();
  }), 0.92, 0.92, 1.72, 0.92, 0.58));
  return g;
}
function toolChest() {
  return prop((b) => {
    b.box(3, 2.2, 1.7, 0xe2483d, 0, 1.62, 0, { r: 0.12, ink: 0.055 });
    b.box(3.16, 0.24, 1.86, 0xee6152, 0, 2.78, 0, { r: 0.1, ink: 0.05 });
    [2.2, 1.58, 0.93].forEach((y, i) => {
      b.box(2.6, i === 2 ? 0.62 : 0.5, 0.14, 0xf05c4d, 0, y, 0.88, { r: 0.05, ink: 0.035, shade: 0.06 });
      b.box(1.3, 0.13, 0.16, 0xd9e0e6, 0, y + 0.06, 1.02, { r: 0.06, ink: 0.03, shade: 0 });
    });
    b.tube([[-1.5, 2.3, 0.6], [-1.95, 2.3, 0.6], [-1.95, 2.3, -0.6], [-1.5, 2.3, -0.6]], 0.09, 0xd9e0e6, { ink: 0.035, shade: 0 });
    [[-1.15, 0.55], [1.15, 0.55], [-1.15, -0.55], [1.15, -0.55]].forEach(([x, z]) => {
      b.box(0.3, 0.22, 0.3, 0x8f9cab, x, 0.48, z, { r: 0.04, ink: 0.03 });
      b.cyl('x', 0.25, 0.2, PAL.tire, x, 0.25, z, { ink: 0.035, shade: 0 });
    });
  });
}

/* ---------- 右边：零件箱、笑脸油壶、齿轮和水管 ---------- */
function partsBins() {
  return prop((b) => {
    const bin = (x, y, color, dark) => {
      const w = 2.15;
      const side = [[-0.8, -0.6, 0.08], [0.62, -0.6, 0.08], [0.86, 0.12, 0.05], [0.72, 0.18, 0.04], [-0.1, 0.62, 0.05], [-0.8, 0.62, 0.05]];
      const o = { at: [x, y, 0], rot: [0, -Math.PI / 2, 0] };
      b.add(prof(side, w, { bevel: 0.05 }), color, { ...o, ink: 0.05, shade: 0.1 });
      b.add(prof([[0.68, 0.2, 0.03], [-0.06, 0.6, 0.03], [-0.1, 0.5, 0.02], [0.62, 0.12, 0.02]], w - 0.36, { bevel: 0.02 }), dark, { ...o, at: [x, y + 0.03, 0.02], ink: 0.02, shade: 0 });
      b.box(0.8, 0.26, 0.06, 0xfff6e2, x, y - 0.22, 0.82, { r: 0.04, rot: [-0.32, 0, 0], ink: 0.02, shade: 0 });
    };
    const [l, r, lo, hi] = [-1.15, 1.15, 0.62, 1.92];
    bin(l, lo, 0x3f8fdc, 0x24588f); bin(l, hi, 0x4f9ee6, 0x24588f);
    bin(r, lo, 0x63b84a, 0x377a2b); bin(r, hi, 0xffc936, 0xb57f16);
    // 冒出来的小零件
    const bit = (x, y) => [x, y + 0.42, 0.34];
    [[l - 0.55, 0xffc53d], [l - 0.1, 0xff9a2e], [l + 0.35, 0xffc53d]].forEach(([x, c], i) => b.ball(0.24, c, ...bit(x, lo + (i % 2) * 0.03), { ink: 0.035 }));
    b.box(0.44, 0.26, 0.3, 0xe4573d, l + 0.72, lo + 0.42, 0.36, { r: 0.05, rot: [0.4, 0.3, 0.2], ink: 0.035 });
    [-0.5, 0.05, 0.6].forEach((d, i) => b.cyl('x', 0.14, 0.5, 0xb8c3ce, l + d, hi + 0.44 + (i % 2) * 0.06, 0.32, { ink: 0.035 }));
    [-0.45, 0.35].forEach((d) => b.add(new THREE.TorusGeometry(0.26, 0.12, 8, 20), PAL.tire, { at: bit(r + d, lo), rot: [-0.9, 0, 0], ink: 0.035, shade: 0 }));
    b.box(1.0, 0.16, 0.14, 0x9fb0bf, r - 0.2, hi + 0.5, 0.34, { r: 0.05, rot: [0, 0, 0.35], ink: 0.035 });
    b.box(0.8, 0.16, 0.14, 0x7ea6c4, r + 0.4, hi + 0.48, 0.3, { r: 0.05, rot: [0, 0, -0.4], ink: 0.035 });
  });
}
function oilCan() {
  const g = new THREE.Group();
  g.add(prop((b) => {
    b.prof([[-0.78, 0, 0.18], [0.78, 0, 0.18], [0.78, 1.3, 0.2], [0.36, 1.78, 0.14], [-0.78, 1.78, 0.24]], 0.86, 0xffc936, 0, { ink: 0.05, bevel: 0.1 });
    b.tube([[-0.5, 1.7, 0], [-0.42, 2.12, 0], [0.02, 2.14, 0], [0.12, 1.7, 0]], 0.12, 0xffc936, { ink: 0.04, shade: 0 });
    b.cyl('y', 0.2, 0.3, 0xe4573d, 0.52, 1.78, 0, { ink: 0.04, rot: [0, 0, -0.6] });
  }));
  g.add(card(canvasTex(128, 128, (x) => {
    x.fillStyle = '#f7937a';
    [22, 106].forEach((cx) => { x.beginPath(); x.arc(cx, 74, 11, 0, 7); x.fill(); });
    x.fillStyle = x.strokeStyle = '#17161d';
    [40, 88].forEach((cx) => { x.beginPath(); x.ellipse(cx, 50, 9, 13, 0, 0, 7); x.fill(); });
    x.fillStyle = '#ffffff';
    [43, 91].forEach((cx) => { x.beginPath(); x.arc(cx, 45, 4, 0, 7); x.fill(); });
    x.lineWidth = 7;
    x.beginPath(); x.arc(64, 64, 24, 0.35, Math.PI - 0.35); x.stroke();
  }), 1.15, 1.15, 0, 0.78, 0.46));
  return g;
}
function gears() {
  const g = new THREE.Group();
  g.add(prop((b) => {
    const gear = (x, y, r, n, turn) => {
      for (let i = 0; i < n; i++) {
        const a = turn + (i / n) * Math.PI * 2;
        b.box(r * 0.42, r * 0.36, 0.14, 0xcdb193, x + Math.cos(a) * r, y + Math.sin(a) * r, 0.1, { r: 0.04, rot: [0, 0, a], ink: 0.035, shade: 0 });
      }
      b.cyl('z', r * 0.95, 0.16, 0xcdb193, x, y, 0.1, { ink: 0.035, shade: 0, seg: 32 });
      b.cyl('z', r * 0.42, 0.06, CREAM, x, y, 0.18, { ink: 0.035, shade: 0 });
    };
    gear(-0.55, 0.1, 0.78, 9, 0);
    gear(0.78, -0.48, 0.46, 7, 0.3);
  }));
  return g;
}
const pipes = () => prop((b) => {
  const C = 0xa9b4bf;
  const flange = (x, y) => b.cyl('z', 0.3, 0.14, 0x8f9cab, x, y, 0.1, { ink: 0.035, shade: 0 });
  const run = (pts) => b.tube(pts.map(([x, y]) => [x, y, 0.42]), 0.15, C, { ink: 0.04, shade: 0, seg: 32 });
  const ring = (axis, x, y) => b.cyl(axis, 0.22, 0.2, 0x8f9cab, x, y, 0.42, { ink: 0.035, shade: 0 });
  // 一根从地面上来再拐弯，一根从天花板下来
  run([[0, 0], [0, 1.5], [0, 3.2], [-0.12, 3.62], [-0.5, 3.75], [-1.5, 3.75]]);
  ring('y', 0, 2.7); ring('x', -0.75, 3.75); flange(-1.55, 3.75);
  b.cyl('z', 0.15, 0.4, C, -1.5, 3.75, 0.25, { ink: 0.035, shade: 0 });
  run([[-2.4, TOP], [-2.4, 6.6], [-2.28, 6.18], [-1.9, 6.05], [0.6, 6.05]]);
  ring('y', -2.4, 7.0); ring('x', -1.6, 6.05);
});

/* ---------- 天花板下面：短短的木梁和暖黄吊灯 ---------- */
function lamp() {
  const g = new THREE.Group();
  g.add(prop((b) => {
    b.cyl('y', 0.06, 3, 0x6b625c, 0, 2.2, 0, { ink: 0.025, shade: 0 });
    b.cyl('y', 0.24, 0.34, 0x6b625c, 0, 0.86, 0, { r1: 0.14, ink: 0.035, shade: 0 });
    b.add(lathe([[1.05, 0], [1.0, 0.3], [0.78, 0.58], [0.42, 0.76], [0.001, 0.8]], 28), 0xffbd2e, { ink: 0.05, shade: 0.12 });
    b.ball(0.36, 0xfff7c9, 0, -0.06, 0, { ink: 0.03, shade: 0 });
  }));
  return g;
}

export function buildHomeStage(scene, stage) {
  const set = new THREE.Group(); // 房间：跟着镜头转，+z 朝着镜头
  const deck = new THREE.Group(); // 转盘：跟着车
  const room = new THREE.Group(); // 后墙和道具，原点在后墙脚下
  stage.add(set, deck);
  set.add(room);
  scene.fog.color.set(CREAM);

  /* 地面 */
  const tiles = tileTex();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), basic({ map: tiles }));
  floor.position.y = FLOOR_Y;
  set.add(floor);

  /* 转盘：半径 1，按车的大小放大；高度不跟着放大 */
  const hazard = hazardTex();
  const N = 26;
  const rimTop = new THREE.RingGeometry(0.88, 1, 104, 1).rotateX(-Math.PI / 2);
  for (let i = 0, a = rimTop.attributes; i < a.uv.count; i++) a.uv.setXY(i, ((i % 105) / 104) * N, i < 105 ? 1 : 0);
  const rimSide = new THREE.CylinderGeometry(1, 1, -FLOOR_Y - 0.03, 104, 1, true);
  for (let i = 0, a = rimSide.attributes; i < a.uv.count; i++) a.uv.setXY(i, ((i % 105) / 104) * N, 0);
  const ringFlat = (r0, r1, color, y) => { const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 96).rotateX(-Math.PI / 2), basic({ color })); m.position.y = y; return m; };
  const deckTop = new THREE.Mesh(new THREE.CircleGeometry(0.88, 96).rotateX(-Math.PI / 2), basic({ color: 0xcfdbe3 }));
  deckTop.position.y = -0.03;
  const top = new THREE.Mesh(rimTop, basic({ map: hazard }));
  top.position.y = -0.03;
  const side = new THREE.Mesh(rimSide, basic({ map: hazard, color: 0xc9c2b4 }));
  side.position.y = (FLOOR_Y - 0.03) / 2;
  const shadow = new THREE.Mesh(new THREE.RingGeometry(0.98, 1.05, 96).rotateX(-Math.PI / 2), basic({ color: 0x7a5b3c, transparent: true, opacity: 0.22, depthWrite: false }));
  shadow.position.y = FLOOR_Y + 0.015;
  deck.add(deckTop, top, side, shadow, ringFlat(0.876, 0.888, 0x2b2b33, -0.018), ringFlat(0.994, 1.004, 0x2b2b33, -0.018), ringFlat(0.997, 1.006, 0x2b2b33, FLOOR_Y + 0.02), ringFlat(0.8, 0.808, 0x9fb2bf, -0.018));

  /* 墙和天花板；天花板只有朝下的一面，镜头升到上面往下看也不会被挡住 */
  const walls = new THREE.Mesh(new THREE.BufferGeometry(), basic({ vertexColors: true, side: THREE.DoubleSide }));
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(200, 70).rotateX(Math.PI / 2), basic({ color: 0xfff8e8 }));
  ceiling.position.set(0, TOP, 35);
  room.add(walls, ceiling, archWindow());

  const dark = softTex('90,62,38', 0.5);
  const under = (g, w, d) => { const m = card(dark, w, d, 0, 0.02, 0); m.rotation.x = -Math.PI / 2; g.add(m); };

  const left = new THREE.Group();
  const board = toolBoard();
  board.position.set(0, 4.45, 0);
  const chest = toolChest();
  chest.position.set(-0.7, 0, 1.75);
  chest.rotation.y = 0.32;
  under(chest, 4.4, 3);
  left.add(board, chest);

  const right = new THREE.Group();
  const bins = partsBins();
  bins.position.set(0, 0, 1.3);
  bins.rotation.y = -0.16;
  under(bins, 6, 2.9);
  const oil = oilCan();
  oil.position.set(3.05, 0, 2.1);
  oil.rotation.y = -0.2;
  under(oil, 2.6, 1.8);
  const cogs = gears();
  cogs.position.set(-0.7, 4.75, 0);
  right.add(bins, oil, cogs);
  const pipe = pipes();
  room.add(left, right, pipe);

  const glow = softTex('255,214,110', 0.6);
  const proto = lamp();
  const lamps = [-1, -0.41, 0.41, 1].map((k) => {
    const g = proto.clone();
    g.add(card(glow, 3.6, 3.6, 0, -0.1, 0.5));
    room.add(g);
    return { g, k };
  });
  const beam = prop((b) => b.box(0.7, 0.7, 5, WOOD_DARK, 0, 0, 2.5, { r: 0.05, ink: 0.05, shade: 0.05 }));
  const beams = [-0.62, 0.62].map((k) => { const g = beam.clone(); g.position.y = TOP - 0.4; room.add(g); return { g, k }; });

  let back = 10;
  let dirty = true;
  let aspect = 0;
  const dir = new THREE.Vector3();

  // 按镜头刚摆好的样子布置一次：墙有多高、道具放多开。之后放大缩小，房间都不会跟着变
  function arrange(camera, flatLen) {
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    const far = flatLen + back;
    const pitch = Math.atan2(dir.y, flatLen);
    const seen = camera.position.y + far * Math.tan((camera.fov * Math.PI) / 360 - pitch); // 后墙上看得到多高
    const k = clamp(seen, 5, 20) / 8.5;
    const half = (far * tan * camera.aspect) / k;
    room.scale.setScalar(k);
    const wall = Math.max(half * 0.95, 11.5);
    walls.geometry.dispose();
    walls.geometry = shell(wall);
    left.position.x = -Math.max(half * 0.55, 7.6);
    right.position.x = Math.max(half * 0.6, 7.4);
    pipe.position.x = Math.max(right.position.x + 3.6, wall - 1.6);
    const spread = Math.max(half * 0.8, 6);
    lamps.forEach(({ g, k: s }) => g.position.set(s * spread, Math.abs(s) === 1 ? 5.75 : 6.1, Math.abs(s) === 1 ? 2.2 : 1.3));
    beams.forEach(({ g, k: s }) => { g.position.x = s * spread; });
  }

  return {
    // 等车库小照片拍完再挂背景色，小照片保持透明底
    showSky() { scene.background = new THREE.Color(CREAM); },
    // 转盘大小跟着车走；拆开以后零件最远飞到哪，后墙就让到哪
    fit(closed, open) {
      const cx = (closed.max.x + closed.min.x) / 2;
      const R = Math.max(closed.max.x - closed.min.x, 7) * 0.62 + 1.7;
      const openR = Math.max(Math.abs(open.min.x - cx), Math.abs(open.max.x - cx), open.max.z);
      back = Math.max(R * 1.3, openR + 1.6);
      set.position.x = deck.position.x = cx;
      deck.scale.set(R, 1, R);
      room.position.set(0, FLOOR_Y, -back);
      const size = 160;
      floor.scale.set(size, 1, size);
      floor.position.z = size / 2 - back - 1;
      tiles.repeat.setScalar(size / (R * 2.6)); // 地砖跟着转盘一起放大，小车大车看起来一样
      tiles.offset.x = -tiles.repeat.x / 2;
      dirty = true;
    },
    // 房间永远在车后面，正对镜头
    update(camera, target) {
      dir.copy(camera.position).sub(target);
      const flatLen = Math.hypot(dir.x, dir.z);
      if (flatLen > 0.01) set.rotation.y = Math.atan2(dir.x, dir.z);
      if (!dirty && aspect === camera.aspect) return;
      dirty = false;
      aspect = camera.aspect;
      arrange(camera, flatLen);
    },
  };
}
