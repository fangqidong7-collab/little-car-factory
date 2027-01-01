// 阳光农场照顾手势的 3D 实体道具：复用小镇主场景的渲染器与灯光拍透明小图，
// 和车车建模同源，替换掉过去只有一个汉字的工具块。
import * as THREE from 'three';
import { snapshot } from './snap.js';

const mat = (c, rough = 0.42, metal = 0.04) =>
  new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
const add = (g, geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  g.add(m);
  return m;
};
const bag = (color, label) => {
  const g = new THREE.Group();
  const body = mat(color), trim = mat(0xfff5dd), ink = mat(0x4b2b1e);
  // 立式方形饲料袋 + 顶部封口折边 + 正面大标签，轮廓一眼能认出是粮袋
  add(g, new THREE.BoxGeometry(0.98, 1.12, 0.56), body, 0, -0.14, 0);
  add(g, new THREE.BoxGeometry(0.96, 0.16, 0.54), trim, 0, 0.48, 0);
  add(g, new THREE.BoxGeometry(0.88, 0.12, 0.46), body, 0, 0.6, 0);
  add(g, new THREE.BoxGeometry(0.66, 0.56, 0.05), trim, 0, -0.14, 0.3);
  // 标签上摆几颗饲料粒，让「粮袋」一眼可辨
  for (const [x, y, r] of [[-0.14, -0.04, 0.075], [0.11, -0.02, 0.07], [-0.02, -0.26, 0.08], [0.17, -0.25, 0.055]]) {
    add(g, new THREE.SphereGeometry(r, 10, 8), label, x, y, 0.34);
  }
  add(g, new THREE.BoxGeometry(0.66, 0.06, 0.04), ink, 0, 0.22, 0.3);
  return g;
};
const scoop = () => {
  const g = new THREE.Group();
  const wood = mat(0xd89a5b), steel = mat(0xc9d2dc, 0.28, 0.45), sand = mat(0xf4e7c8);
  add(g, new THREE.CylinderGeometry(0.09, 0.11, 1.5, 10), wood, -0.15, 0.55, 0, 0, 0, -0.32);
  add(g, new THREE.BoxGeometry(0.72, 0.12, 0.62), steel, 0.28, -0.25, 0);
  add(g, new THREE.BoxGeometry(0.72, 0.26, 0.08), steel, 0.28, -0.12, 0.28);
  add(g, new THREE.BoxGeometry(0.72, 0.26, 0.08), steel, 0.28, -0.12, -0.28);
  add(g, new THREE.BoxGeometry(0.08, 0.26, 0.62), steel, 0.62, -0.12, 0);
  add(g, new THREE.SphereGeometry(0.09, 8, 6), sand, 0.2, -0.11, 0.1);
  add(g, new THREE.SphereGeometry(0.07, 8, 6), sand, 0.36, -0.11, -0.1);
  return g;
};
const bubbleBottle = () => {
  const g = new THREE.Group();
  const blue = mat(0x6ec6e8), cap = mat(0xf9f2dc), foam = mat(0xffffff, 0.18, 0.0);
  add(g, new THREE.CylinderGeometry(0.42, 0.46, 1.05, 16), blue, 0, -0.2, 0);
  add(g, new THREE.CylinderGeometry(0.18, 0.24, 0.34, 12), cap, 0, 0.48, 0);
  add(g, new THREE.CylinderGeometry(0.25, 0.12, 0.24, 12), cap, 0, 0.75, 0);
  add(g, new THREE.SphereGeometry(0.22, 12, 10), foam, 0.55, 0.5, 0.12);
  add(g, new THREE.SphereGeometry(0.13, 10, 8), foam, 0.78, 0.82, -0.05);
  add(g, new THREE.SphereGeometry(0.09, 8, 6), foam, 0.38, 0.86, -0.1);
  return g;
};
const heartBrush = () => {
  const g = new THREE.Group();
  const wood = mat(0xdfa769), pink = mat(0xf58aa0), soft = mat(0xffe6ee);
  add(g, new THREE.CylinderGeometry(0.1, 0.12, 1.15, 10), wood, 0, -0.5, 0, 0, 0, 0.22);
  add(g, new THREE.SphereGeometry(0.32, 14, 12), pink, -0.18, 0.24, 0);
  add(g, new THREE.SphereGeometry(0.32, 14, 12), pink, 0.18, 0.24, 0);
  add(g, new THREE.ConeGeometry(0.44, 0.52, 4), pink, 0, -0.06, 0, Math.PI, Math.PI / 4);
  add(g, new THREE.SphereGeometry(0.12, 10, 8), soft, -0.16, 0.32, 0.25);
  return g;
};
const shears = () => {
  const g = new THREE.Group();
  const steel = mat(0xd6dfe8, 0.22, 0.55), red = mat(0xe86b5a), blue = mat(0x6fa9dc);
  add(g, new THREE.BoxGeometry(0.14, 1.15, 0.06), steel, -0.1, 0.42, 0, 0, 0, -0.14);
  add(g, new THREE.BoxGeometry(0.14, 1.15, 0.06), steel, 0.1, 0.42, 0, 0, 0, 0.14);
  add(g, new THREE.TorusGeometry(0.23, 0.075, 8, 16), red, -0.28, -0.52, 0);
  add(g, new THREE.TorusGeometry(0.23, 0.075, 8, 16), blue, 0.28, -0.52, 0);
  add(g, new THREE.SphereGeometry(0.07, 8, 6), mat(0xf6c15a), 0, -0.1, 0.08);
  return g;
};
const milkBottle = () => {
  const g = new THREE.Group();
  const white = mat(0xfffdf5), blue = mat(0x8ec7e8), cream = mat(0xf3e2b6);
  add(g, new THREE.CylinderGeometry(0.38, 0.44, 1.12, 16), white, 0, -0.18, 0);
  add(g, new THREE.CylinderGeometry(0.2, 0.28, 0.28, 12), white, 0, 0.52, 0);
  add(g, new THREE.SphereGeometry(0.17, 12, 10), cream, 0, 0.76, 0);
  add(g, new THREE.TorusGeometry(0.4, 0.05, 8, 16), blue, 0, -0.1, 0, Math.PI / 2);
  add(g, new THREE.TorusGeometry(0.42, 0.04, 8, 16), blue, 0, -0.42, 0, Math.PI / 2);
  return g;
};
let towelTex = null;
const towelTexture = () => {
  if (towelTex) return towelTex;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#ffccd9'; x.fillRect(0, 0, 256, 256);
  x.fillStyle = '#fffaf3';
  for (let y = 22; y < 256; y += 56) x.fillRect(0, y, 256, 18);
  x.fillStyle = 'rgba(255,255,255,0.2)';
  for (let y = 0; y < 256; y += 6) x.fillRect(0, y, 256, 1);
  x.strokeStyle = 'rgba(227,132,160,0.5)'; x.lineWidth = 4; x.strokeRect(2, 2, 252, 252);
  towelTex = new THREE.CanvasTexture(c);
  towelTex.colorSpace = THREE.SRGBColorSpace;
  return towelTex;
};
const towelCloth = (w, h, amp) => {
  const geo = new THREE.PlaneGeometry(w, h, 16, 12);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const nx = x / (w / 2), ny = y / (h / 2);
    // 布面柔和起伏 + 边角自然垂落，避免硬邦邦的方块感
    p.setZ(i, Math.sin(nx * 3.1 + ny * 1.7) * amp + Math.cos(ny * 4.2) * amp * 0.5);
    p.setY(i, y - Math.pow(Math.abs(nx), 3) * 0.05);
    p.setX(i, x * (1 - 0.035 * Math.pow(Math.abs(ny), 4)));
  }
  geo.computeVertexNormals();
  return geo;
};
const towel = () => {
  const g = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ map: towelTexture(), roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
  const fold = new THREE.Group();
  fold.rotation.set(0.12, -0.25, -0.18);
  g.add(fold);
  // 卷起的条纹浴巾 + 两端卷层
  add(fold, new THREE.CylinderGeometry(0.34, 0.34, 1.3, 24), cloth, 0, 0.06, 0, 0, 0, Math.PI / 2);
  const edge = mat(0xf3a8bf, 0.95);
  for (const x of [-0.66, 0.66]) {
    add(fold, new THREE.TorusGeometry(0.22, 0.018, 6, 20), edge, x, 0.06, 0, 0, Math.PI / 2);
    add(fold, new THREE.TorusGeometry(0.11, 0.016, 6, 16), edge, x, 0.06, 0, 0, Math.PI / 2);
  }
  // 松开垂下的布尾，说明是柔软织物而不是硬卷筒
  add(fold, towelCloth(1.28, 0.52, 0.05), cloth, 0, -0.42, 0.2, -0.35, 0, 0.04);
  // 中间缎带与小蝴蝶结
  const ribbon = mat(0x9fd8f0, 0.6);
  add(fold, new THREE.TorusGeometry(0.35, 0.045, 8, 24), ribbon, 0, 0.06, 0, 0, Math.PI / 2);
  add(fold, new THREE.SphereGeometry(0.07, 10, 8), ribbon, -0.03, 0.42, 0.06);
  add(fold, new THREE.SphereGeometry(0.07, 10, 8), ribbon, 0.09, 0.42, 0.06);
  const fringe = mat(0xfff4ec, 0.95);
  for (let i = -3; i <= 3; i++) add(fold, new THREE.CapsuleGeometry(0.015, 0.12, 3, 6), fringe, i * 0.17, -0.72, 0.28, 0, 0, 0.1);
  return g;
};
const sponge = () => {
  const g = new THREE.Group();
  const yellow = mat(0xf6d15b), foam = mat(0xffffff, 0.18, 0);
  add(g, new THREE.BoxGeometry(1.0, 0.34, 0.72), yellow, 0, -0.1, 0, 0.1, -0.2, 0.06);
  add(g, new THREE.SphereGeometry(0.16, 10, 8), foam, 0.42, 0.24, 0.1);
  add(g, new THREE.SphereGeometry(0.11, 8, 6), foam, -0.3, 0.28, -0.05);
  add(g, new THREE.SphereGeometry(0.08, 8, 6), foam, 0.1, 0.36, 0.2);
  return g;
};
const shower = () => {
  const g = new THREE.Group();
  const blue = mat(0x5eb8e2, 0.32, 0.12), pale = mat(0xd6f1fb, 0.24, 0.25),
    grip = mat(0x3f8db8, 0.5), face = mat(0xeaf7fc, 0.35, 0.1), foam = mat(0xffffff, 0.18, 0);
  const water = new THREE.MeshStandardMaterial({
    color: 0x8ed8ff, roughness: 0.1, metalness: 0, transparent: true, opacity: 0.78,
  });
  const body = new THREE.Group();
  g.add(body);
  // 右上短握把 + 防滑纹 + 尾端挂环
  add(body, new THREE.CylinderGeometry(0.11, 0.13, 0.72, 14), blue, 0.38, 0.82, 0, 0, 0, -0.4);
  add(body, new THREE.SphereGeometry(0.13, 12, 10), grip, 0.52, 1.15, 0);
  add(body, new THREE.TorusGeometry(0.09, 0.028, 8, 14), pale, 0.56, 1.27, 0, 0, 0, -0.4);
  for (let i = 0; i < 3; i++) {
    add(body, new THREE.TorusGeometry(0.12, 0.018, 6, 14), pale, 0.30 + i * 0.035, 0.60 + i * 0.11, 0, 0, 0, Math.PI / 2 - 0.4);
  }
  // 鹅颈弯管：握把接到莲蓬头背面
  add(body, new THREE.CylinderGeometry(0.07, 0.08, 0.52, 12), pale, 0.09, 0.28, 0.02, 0, 0, 2.53);
  // 宽大莲蓬头：出水面朝向镜头略偏下，一整圈喷孔清楚可见
  const head = new THREE.Group();
  head.position.set(-0.06, 0.02, 0.14);
  head.rotation.x = -1.12;
  body.add(head);
  add(head, new THREE.CylinderGeometry(0.46, 0.48, 0.14, 24), blue, 0, 0, 0);
  add(head, new THREE.SphereGeometry(0.44, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), pale, 0, 0.06, 0);
  add(head, new THREE.CylinderGeometry(0.44, 0.44, 0.03, 24), face, 0, -0.08, 0);
  add(head, new THREE.TorusGeometry(0.45, 0.035, 8, 24), blue, 0, -0.08, 0, Math.PI / 2);
  const holes = [[0, 0]];
  for (let i = 0; i < 8; i++) holes.push([0.27 * Math.cos(i * Math.PI / 4), 0.27 * Math.sin(i * Math.PI / 4)]);
  for (let i = 0; i < 4; i++) holes.push([0.14 * Math.cos(i * Math.PI / 2 + Math.PI / 4), 0.14 * Math.sin(i * Math.PI / 2 + Math.PI / 4)]);
  for (const [x, z] of holes) add(head, new THREE.SphereGeometry(0.028, 8, 6), grip, x, -0.105, z);
  // 扇形半透明水线 + 水珠，朝镜头前方洒开
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.12, len = 0.42 + (3 - Math.abs(i)) * 0.08;
    add(head, new THREE.CapsuleGeometry(0.016, len, 4, 8), water, x, -0.14 - len / 2, 0.02 * (3 - Math.abs(i)), 0, 0, i * 0.06);
    add(head, new THREE.SphereGeometry(0.036, 8, 6), foam, x + i * 0.03, -0.2 - len, 0.06);
  }
  return g;
};
const ball = () => {
  const g = new THREE.Group();
  add(g, new THREE.SphereGeometry(0.56, 18, 14), mat(0xf6c15a), 0, 0, 0);
  add(g, new THREE.TorusGeometry(0.56, 0.07, 8, 20), mat(0xe86b5a), 0, 0, 0, Math.PI / 2.4);
  add(g, new THREE.TorusGeometry(0.56, 0.07, 8, 20), mat(0x7fbf67), 0, 0, 0, -Math.PI / 3);
  return g;
};

const RIGS = {
  feed_cat: () => bag(0xf0a64b, mat(0xd96b5a)),
  feed_dog: () => bag(0xd07b52, mat(0x8b5a3c)),
  feed_bird: () => bag(0x7fc2d8, mat(0xf6c15a)),
  feed_grass: () => {
    const g = new THREE.Group();
    const hay = mat(0xdcc066), twine = mat(0x9b6b3b);
    add(g, new THREE.CylinderGeometry(0.52, 0.52, 1.25, 14), hay, 0, 0, 0, 0, 0, Math.PI / 2);
    add(g, new THREE.TorusGeometry(0.53, 0.05, 8, 16), twine, -0.3, 0, 0, 0, Math.PI / 2);
    add(g, new THREE.TorusGeometry(0.53, 0.05, 8, 16), twine, 0.3, 0, 0, 0, Math.PI / 2);
    return g;
  },
  catfood: () => bag(0xf0a64b, mat(0xd96b5a)),
  dogfood: () => bag(0xd07b52, mat(0x8b5a3c)),
  birdseed: () => bag(0x7fc2d8, mat(0xf6c15a)),
  grass: () => RIGS.feed_grass(),
  litter: scoop,
  scoop: scoop,
  wash: bubbleBottle,
  sponge,
  shower,
  scrub_bubbles: bubbleBottle,
  stroke: heartBrush,
  pet: heartBrush,
  play: ball,
  dry: towel,
  milk: milkBottle,
  squeeze: milkBottle,
  shear: shears,
  drag_shears: shears,
  harvest: () => {
    const g = new THREE.Group();
    add(g, new THREE.CylinderGeometry(0.62, 0.46, 0.55, 14, 1, true), mat(0xc98f56), 0, -0.1, 0);
    add(g, new THREE.TorusGeometry(0.52, 0.07, 8, 16), mat(0xa8703f), 0, 0.18, 0, Math.PI / 2);
    add(g, new THREE.TorusGeometry(0.62, 0.04, 8, 16), mat(0xa8703f), 0, -0.36, 0, Math.PI / 2);
    add(g, new THREE.SphereGeometry(0.2, 10, 8), mat(0xf6c15a), -0.12, 0.05, 0.05);
    return g;
  },
};

const cache = new Map();
export function farmToolPhotos(renderer, photoScene) {
  const out = {};
  for (const [kind, make] of Object.entries(RIGS)) {
    if (cache.has(kind)) { out[kind] = cache.get(kind); continue; }
    const g = make();
    g.rotation.set(0.04, -0.24, 0);
    photoScene.add(g);
    const box = new THREE.Box3().setFromObject(g);
    const c = box.getCenter(new THREE.Vector3());
    const s = box.getSize(new THREE.Vector3());
    const r = Math.max(s.x, s.y, s.z, 1);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    cam.position.copy(c).add(new THREE.Vector3(r * 0.42, r * 0.34, r * 1.85));
    cam.lookAt(c);
    try { out[kind] = snapshot(renderer, photoScene, cam, 160, 160); }
    catch { out[kind] = ''; }
    photoScene.remove(g);
    if (out[kind]) cache.set(kind, out[kind]);
  }
  return out;
}
