// 六种立体水果：和星星、车辆同一套上色、描边。水果大收集和天气大冒险共用
// 正面朝 +z，底部在 y=0，宽和高都不超过 2。每个水果只有两个网格：上色 + 墨线
import * as THREE from 'three';
import { Builder, PAL, cyl, deform, lathe, tube } from './kit.js';

// 主色：车斗条纹也用它
export const FRUIT_COLOR = { apple: 0xf0403c, banana: 0xffd21f, orange: 0xff9420, grape: 0x9a55d6, pear: 0xe2de30, peach: 0xff93a4 };
export const FRUIT_IDS = Object.keys(FRUIT_COLOR);

const LEAF = 0x4cb648;
const STEM = 0x8a5a33;
const INK = 0.06;

// 把几个控制点连成圆滑的轮廓，再转一圈
const round = (pts, n = 14) => lathe(new THREE.SplineCurve(pts.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(n).map((p) => [Math.max(0.001, p.x), p.y]), 22);
const ball = (r, a = 16, b = 12) => new THREE.SphereGeometry(r, a, b);
// 一片胖叶子，从 at 往 rot 方向长出去
const leaf = (b, at, rot, k = 1) => b.add(ball(1, 12, 8).scale(0.42 * k, 0.09, 0.21 * k).translate(0.4 * k, 0, 0), LEAF, { at, rot, ink: 0.045, shade: 0 });
const stem = (b, pts, r = 0.075) => b.add(tube(pts, r, 5), STEM, { ink: 0.04, shade: 0 });
// 左上角一小块高光，让水果看起来圆鼓鼓、亮晶晶
const shine = (b, at, rot, k = 1) => b.add(ball(1, 10, 8).scale(0.12 * k, 0.21 * k, 0.04), PAL.white, { at, rot, ink: 0, shade: 0 });

function banana(b, z, turn) {
  const n = 12;
  const pts = Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) * 2 - 1; return [Math.max(0.09, 0.36 * (1 - Math.abs(t) ** 3.2) ** 0.6), t]; });
  const R = 1.15;
  const bend = (v) => { const a = v.y * 0.98; const r = R + v.x; v.set(Math.sin(a) * r, R - Math.cos(a) * r, v.z); };
  const add = (g, c, ink) => b.add(deform(g, bend).rotateZ(turn), c, { at: [0, 0, z], ink, shade: 0.06 });
  add(lathe(pts, 12), FRUIT_COLOR.banana, INK);
  add(cyl('y', 0.1, 0.1, 0.2, 8).translate(0, -1.05, 0), 0x6b4a2a, 0.04);
  add(cyl('y', 0.11, 0.13, 0.3, 8).translate(0, 1.1, 0), 0x8f7a2c, 0.04);
}

const MAKE = {
  apple(b) {
    b.add(deform(round([[0, 0.14], [0.34, 0.02], [0.78, 0.26], [0.99, 0.72], [1.1, 1.2], [0.84, 1.64], [0.38, 1.68], [0, 1.3]], 16), (v) => {
      const k = 1 + Math.cos(Math.atan2(v.z, v.x) * 5) * 0.03; // 苹果底下一瓣一瓣的
      v.x *= k; v.z *= k;
    }), FRUIT_COLOR.apple, { ink: INK });
    stem(b, [[0, 1.36, 0], [0.03, 1.68, 0], [0.14, 1.98, 0]], 0.08);
    leaf(b, [0.08, 1.74, 0.02], [0.5, 0, 0.42], 1.15);
    shine(b, [-0.55, 1.2, 0.95], [-0.15, -0.5, 0.3], 1.1);
  },
  banana(b) {
    banana(b, 0.27, 0.42);
    banana(b, -0.27, 0.62);
  },
  orange(b) {
    b.add(ball(1, 22, 16).scale(1, 0.94, 1), FRUIT_COLOR.orange, { at: [0, 0.94, 0], ink: INK });
    for (let i = 0; i < 5; i++) b.add(ball(1, 8, 6).scale(0.2, 0.06, 0.1).translate(0.16, 0, 0), LEAF, { at: [0, 1.87, 0], rot: [0, (i / 5) * Math.PI * 2, 0], ink: 0.03, shade: 0 });
    b.cyl('y', 0.08, 0.16, STEM, 0, 1.97, 0, { ink: 0.035, seg: 8, shade: 0 });
    leaf(b, [0.06, 1.95, 0.02], [0.5, 0, 0.25], 1.2);
    // 橙子皮上的小坑
    for (const [u, v] of [[0.35, 0.25], [0.7, -0.1], [0.1, -0.2], [-0.35, -0.35], [0.4, -0.55], [-0.75, -0.05], [0.05, 0.5]]) {
      const w = Math.sqrt(1 - u * u - v * v);
      b.add(ball(0.045, 6, 5), 0xe06f0c, { at: [u, 0.94 + v * 0.94, w * 0.99], ink: 0, shade: 0 });
    }
    shine(b, [-0.52, 1.36, 0.73], [-0.45, -0.6, 0.3]);
  },
  grape(b) {
    // 从上往下一圈比一圈小
    const g = (x, y, z) => b.add(ball(0.37, 11, 8), FRUIT_COLOR.grape, { at: [x, y, z], ink: 0.05, shade: 0.1 });
    for (const [y, r, n, o] of [[1.5, 0.52, 5, 0.3], [1.02, 0.42, 4, 0.9], [0.62, 0.24, 3, 0.52]]) for (let i = 0; i < n; i++) { const a = o + (i / n) * Math.PI * 2; g(Math.cos(a) * r * 1.15, y, Math.sin(a) * r); }
    g(0, 0.26, 0.04);
    g(0, 1.78, 0.02);
    stem(b, [[0, 2.0, 0], [0, 2.25, 0], [-0.16, 2.45, 0]], 0.08);
    leaf(b, [0.02, 2.16, 0.05], [0.7, 0, 0.12], 1.5);
    leaf(b, [-0.02, 2.14, 0.05], [0.7, Math.PI, -0.12], 1.05);
    for (const [x, y, z] of [[-0.5, 1.68, 0.52], [0.12, 1.66, 0.8], [0.42, 1.14, 0.74]]) shine(b, [x, y, z], [-0.3, -0.3, 0.3], 0.5);
  },
  pear(b) {
    b.add(round([[0, 0.06], [0.45, 0.02], [0.9, 0.36], [0.96, 0.8], [0.7, 1.26], [0.47, 1.62], [0.38, 1.92], [0.2, 2.08], [0, 2.1]], 18), FRUIT_COLOR.pear, { ink: INK });
    stem(b, [[0, 2.06, 0], [0.02, 2.3, 0], [0.12, 2.52, 0]], 0.08);
    leaf(b, [0.06, 2.26, 0.02], [0.5, 0, 0.3], 1.2);
    shine(b, [-0.5, 0.98, 0.72], [-0.25, -0.6, 0.25], 1.1);
  },
  peach(b) {
    // 正面一道桃缝，顶上一个小尖
    const dent = (v) => {
      const d = Math.atan2(v.x, v.z);
      const h = (v.y + 1) / 2;
      const k = v.z > 0 ? 1 - 0.17 * Math.exp(-((d / 0.2) ** 2)) * Math.sin(Math.min(1, h * 1.1) * Math.PI) ** 0.5 : 1;
      v.x *= k * 1.05; v.z *= k;
      v.y += Math.max(0, h - 0.8) ** 2 * 5;
    };
    b.add(deform(ball(0.97, 32, 14), dent), FRUIT_COLOR.peach, { at: [0, 0.97, 0], ink: INK });
    const line = Array.from({ length: 9 }, (_, i) => { const a = 1.35 - (i / 8) * 2.0; const v = new THREE.Vector3(0, Math.sin(a) * 0.97, Math.cos(a) * 0.97); dent(v); return [0, v.y + 0.97, v.z + 0.005]; });
    b.add(tube(line, 0.032, 12), 0xc9405c, { ink: 0, shade: 0 });
    stem(b, [[0, 2.0, 0], [0, 2.26, 0]], 0.08);
    leaf(b, [0.03, 2.12, 0.02], [0.6, 0, 0.12], 1.4);
    leaf(b, [-0.03, 2.12, 0.02], [0.6, Math.PI, -0.12], 1.4);
    shine(b, [-0.58, 1.3, 0.72], [-0.35, -0.65, 0.3]);
  },
};

// 几何体和材质全程只做一份，整个游戏共用：退出一局时只把水果从场景里拿走，不要 dispose
const cache = new Map();
let paint = null;
export function makeFruit(id) {
  if (!cache.has(id)) {
    const g = new THREE.Group();
    const b = new Builder('fruit', g);
    MAKE[id](b);
    b.finish();
    const box = new THREE.Box3().setFromObject(g);
    const size = box.getSize(new THREE.Vector3());
    const k = 2 / Math.max(size.x, size.y);
    paint ||= b.meshes[0].material;
    b.meshes[0].material = paint;
    for (const m of g.children) m.geometry.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2).scale(k, k, k);
    cache.set(id, g);
  }
  return cache.get(id).clone();
}
