// 救援中心的场景和道具：小动物、火苗、担架、医院、修车店、弯弯的马路
import * as THREE from 'three';
import { PAL, lathe, canvasTex, textTex } from './kit.js';
import { model, storyCard } from './road.js';
import { ART_SKY } from './art.js';

const GRASS = 0xdfe2b4;
const TAR = 0x9ea3a8;
const LINE = 0xfff6e0;

/* ---------- 场景底子：灯光、草地、绕一圈的水彩天空，都跟着镜头走 ---------- */
export function place() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xcfe6ee);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xdfe6ff, 1.7));
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 24, bottom: -24, near: 1, far: 70 });
  scene.add(sun, sun.target);

  const tex = new THREE.TextureLoader().load(ART_SKY.hills);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.MirroredRepeatWrapping;
  tex.repeat.set(4, 1);
  const sky = new THREE.Mesh(new THREE.CylinderGeometry(130, 130, 82, 48, 1, true), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, depthWrite: false, fog: false }));
  sky.position.y = 22;
  sky.renderOrder = -3;
  const ground = new THREE.Mesh(new THREE.CircleGeometry(128, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: GRASS }));
  ground.position.y = -0.06;
  ground.renderOrder = -2;
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(64, 56).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: 0x3a2c1c, opacity: 0.28, depthWrite: false }));
  shade.position.y = 0.02;
  shade.renderOrder = 1;
  shade.receiveShadow = true;
  scene.add(sky, ground, shade);
  scene.userData.follow = (x, z) => {
    for (const m of [sky, ground, shade]) { m.position.x = x; m.position.z = z; }
    sun.position.set(x - 9, 26, z + 14);
    sun.target.position.set(x, 0, z);
  };
  scene.userData.follow(0, 0);
  return scene;
}

export const flat = (w, d, color, x, y, z) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color }));
  m.position.set(x, y, z);
  return m;
};
// 路边的水彩画片：和天气大冒险用同一套 billboard 卡片，每帧跟着镜头转（见 faceScene）
export const tree = (key, h, x, z) => { const c = storyCard(key, h, { billboard: true }); c.position.set(x, 0, z); return c; };

// 笔直的马路（沿 x 方向）
export function road(x0, x1, z, w) {
  const g = new THREE.Group();
  const [cx, L] = [(x0 + x1) / 2, x1 - x0];
  g.add(flat(L, w + 1.3, 0xeadfc4, cx, -0.045, z), flat(L, w, TAR, cx, -0.03, z));
  for (let x = x0 + 2; x < x1; x += 4) g.add(flat(1.9, 0.2, LINE, x, -0.015, z));
  return g;
}
export function zebra(x, z, w, d) {
  const g = new THREE.Group();
  for (let i = 0; i < 6; i++) g.add(flat(w, d / 11, 0xffffff, x, -0.005, z - d / 2 + (d / 11) * (i * 2 + 0.5)));
  return g;
}

// 弯弯的马路：沿着一串点铺过去
export function ribbon(pts, w, color, y) {
  const pos = [];
  const idx = [];
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const L = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const nx = (-(b.z - a.z) / L) * (w / 2);
    const nz = ((b.x - a.x) / L) * (w / 2);
    pos.push(p.x + nx, y, p.z + nz, p.x - nx, y, p.z - nz);
    if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
}
export function curveRoad(pts, w = 6) {
  const g = new THREE.Group();
  g.add(ribbon(pts, w + 1.3, 0xeadfc4, -0.045), ribbon(pts, w, TAR, -0.03));
  return g;
}
// 岔路口的几条路叠在一起，虚线最后单独画
export function curveDashes(pts) {
  const g = new THREE.Group();
  let run = 0;
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]];
    run += a.distanceTo(b);
    if (run < 3.6) continue;
    run = 0;
    const m = flat(1.6, 0.2, LINE, b.x, -0.015, b.z);
    m.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
    g.add(m);
  }
  return g;
}

/* ---------- 小动物：都朝着 +z（镜头），大约 2 米高 ---------- */
const LOOKS = {
  bunny: { fur: 0xfff4ee, belly: 0xffffff, ear: 'long', in: 0xf6b3bf },
  bear: { fur: 0xb07a4e, belly: 0xe3bd8f, ear: 'round', in: 0xe3bd8f },
  cat: { fur: 0xf2a35a, belly: 0xfff0d8, ear: 'point', in: 0xf6b3bf },
  deer: { fur: 0xc98a55, belly: 0xffeed6, ear: 'side', in: 0xf3c9a8, top: 'antler' }, // 小镇里的三种居民
  pony: { fur: 0xc79a6b, belly: 0xf6e2c4, ear: 'point', in: 0xf3c9a8, top: 'mane' },
  cow: { fur: 0xfffaf2, belly: 0xffffff, ear: 'side', in: 0xf6b3bf, top: 'horn' },
  dog: { fur: 0xd9b083, belly: 0xfff0d8, ear: 'flop', in: 0x9a6a43 },
  pig: { fur: 0xf6b5bd, belly: 0xfbd3d6, ear: 'point', in: 0xe88f9c },
  duck: { fur: 0xfffdf2, belly: 0xffffff, ear: null, beak: true },
  duckling: { fur: 0xffd95e, belly: 0xffe58c, ear: null, beak: true },
  sheep: { fur: 0xfff6e8, belly: 0xffffff, ear: 'side', in: 0xf6b3bf }, // 救援里的小羊
};
export function animal(kind, wear = null) {
  const L = LOOKS[kind];
  const m = model((b) => {
    const o = { ink: 0.035 };
    [-1, 1].forEach((s) => {
      b.ball(0.24, L.beak ? PAL.orange : L.fur, s * 0.26, 0.16, 0.14, o); // 脚
      b.add(new THREE.SphereGeometry(0.17, 14, 10).scale(1, 1.7, 1), L.fur, { at: [s * 0.6, 0.86, 0.12], rot: [0, 0, s * 0.45], ...o }); // 手
      if (L.ear === 'long') { b.add(new THREE.SphereGeometry(0.17, 14, 12).scale(1, 3.1, 0.7), L.fur, { at: [s * 0.25, 2.42, 0], rot: [0, 0, -s * 0.14], ...o }); b.add(new THREE.SphereGeometry(0.09, 12, 10).scale(1, 3.4, 0.5), L.in, { at: [s * 0.25, 2.42, 0.1], rot: [0, 0, -s * 0.14], ink: 0 }); }
      if (L.ear === 'round') { b.ball(0.23, L.fur, s * 0.42, 2.12, 0, o); b.ball(0.13, L.in, s * 0.42, 2.12, 0.14, { ink: 0 }); }
      if (L.ear === 'point') { b.cyl('y', 0.24, 0.42, L.fur, s * 0.36, 2.2, 0, { r1: 0.02, rot: [0, 0, -s * 0.3], seg: 14, ...o }); b.cyl('y', 0.13, 0.26, L.in, s * 0.36, 2.16, 0.13, { r1: 0.02, rot: [0, 0, -s * 0.3], seg: 10, ink: 0 }); }
      if (L.ear === 'flop') b.add(new THREE.SphereGeometry(0.17, 14, 10).scale(1, 2, 0.8), L.in, { at: [s * 0.62, 1.72, 0], rot: [0, 0, s * 0.25], ...o });
      if (L.ear === 'side') { b.add(new THREE.SphereGeometry(0.15, 14, 10).scale(1.9, 0.9, 0.7), L.fur, { at: [s * 0.74, 1.98, 0], rot: [0, 0, s * 0.35], ...o }); b.add(new THREE.SphereGeometry(0.08, 12, 8).scale(2, 0.9, 0.5), L.in, { at: [s * 0.76, 1.98, 0.09], rot: [0, 0, s * 0.35], ink: 0 }); }
      if (L.top === 'antler') { b.tube([[s * 0.2, 2.2, 0], [s * 0.3, 2.5, 0], [s * 0.46, 2.78, 0]], 0.05, 0x8d6240, { ink: 0.02, seg: 8 }); b.tube([[s * 0.29, 2.48, 0], [s * 0.18, 2.7, 0]], 0.045, 0x8d6240, { ink: 0.02, seg: 6 }); }
      if (L.top === 'horn') b.cyl('y', 0.11, 0.34, 0xe8d3a6, s * 0.3, 2.3, 0, { r1: 0.02, rot: [0, 0, -s * 0.3], seg: 12, ink: 0.025 });
      b.ball(0.085, 0x26232b, s * 0.22, 1.72, 0.54, { ink: 0, shade: 0 });
      b.ball(0.03, 0xffffff, s * 0.22 - 0.02, 1.76, 0.62, { ink: 0, shade: 0 });
      b.ball(0.1, 0xf7a7a7, s * 0.4, 1.52, 0.44, { ink: 0, shade: 0 });
    });
    b.add(new THREE.SphereGeometry(0.56, 20, 14).scale(1, 1.12, 0.9), L.fur, { at: [0, 0.72, 0], ink: 0.04 });
    if (kind === 'sheep') [[0, 1.12, 0.08, 0.4], [-0.36, 0.86, 0.26, 0.3], [0.36, 0.86, 0.26, 0.3], [0, 0.62, 0.38, 0.32], [-0.36, 0.5, 0, 0.28], [0.36, 0.5, 0, 0.28], [0, 1.16, -0.22, 0.36]].forEach(([x, y, z, r]) => b.ball(r, 0xffffff, x, y, z, { ink: 0.022 })); // 蓬蓬的羊毛
    b.add(new THREE.SphereGeometry(0.4, 18, 12).scale(1, 1.1, 0.5), L.belly, { at: [0, 0.68, 0.34], ink: 0 });
    b.ball(0.62, L.fur, 0, 1.66, 0, { ink: 0.04 });
    if (L.top === 'mane') [[2.26, 0.12, 0.2], [2.2, -0.2, 0.24], [1.95, -0.46, 0.25], [2.1, 0.36, 0.15]].forEach(([y, z, r]) => b.ball(r, 0x7a4f30, 0, y, z, { ink: 0.025 }));
    if (L.top === 'horn') b.add(new THREE.SphereGeometry(0.3, 14, 10).scale(1, 0.9, 0.5), 0x4a3f3c, { at: [0.3, 1.92, 0.34], ink: 0, shade: 0 });
    if (L.beak) b.add(new THREE.SphereGeometry(0.2, 14, 10).scale(1.2, 0.5, 1), PAL.orange, { at: [0, 1.52, 0.66], ink: 0.025 });
    else {
      b.add(new THREE.SphereGeometry(0.24, 14, 10).scale(1.1, 0.75, 0.6), ['pig', 'cow'].includes(kind) ? L.in : L.belly, { at: [0, 1.5, 0.52], ink: 0 });
      b.ball(0.07, kind === 'pig' ? 0xb85f6f : 0x4a3030, 0, 1.58, 0.68, { ink: 0, shade: 0 });
      b.tube([[-0.1, 1.44, 0.67], [0, 1.4, 0.69], [0.1, 1.44, 0.67]], 0.02, 0x4a3030, { ink: 0, seg: 6 });
    }
    if (wear === 'police') { b.cyl('y', 0.5, 0.2, PAL.navy, 0, 2.2, 0, { ink: 0.03 }); b.cyl('y', 0.56, 0.16, PAL.navy, 0, 2.36, 0, { r1: 0.44, ink: 0.03 }); b.box(0.66, 0.06, 0.4, 0x26232b, 0, 2.13, 0.44, { r: 0.03, ink: 0.02 }); b.ball(0.09, PAL.yellow, 0, 2.27, 0.5, { ink: 0.015, shade: 0 }); }
    if (wear === 'doctor') {
      b.cyl('y', 0.44, 0.3, 0xffffff, 0, 2.28, 0, { r1: 0.52, ink: 0.03 });
      b.box(0.24, 0.08, 0.04, PAL.red, 0, 2.3, 0.5, { r: 0.01, ink: 0 }); b.box(0.08, 0.24, 0.04, PAL.red, 0, 2.3, 0.5, { r: 0.01, ink: 0 });
      b.add(new THREE.SphereGeometry(0.6, 20, 14, 0, Math.PI * 2, Math.PI * 0.3, Math.PI * 0.6).scale(1, 1.12, 0.92), 0xffffff, { at: [0, 0.7, -0.03], ink: 0.03 });
    }
  });
  if (kind === 'duckling') m.scale.setScalar(0.72);
  return m;
}

/* ---------- 火苗：圆圆的、笑眯眯的，不吓人 ---------- */
export function flame() {
  const g = new THREE.Group();
  const drop = (k) => lathe([[0.001, 0], [0.46, 0.06], [0.74, 0.42], [0.66, 0.9], [0.36, 1.42], [0.12, 1.86], [0.001, 2.1]].map(([r, y]) => [r * k, y * k]), 22);
  g.add(model((b) => {
    b.add(drop(1), 0xff7a2e, { ink: 0.05, shade: 0 });
    [-1, 1].forEach((s) => b.add(drop(0.55), 0xff7a2e, { at: [s * 0.55, 0.02, -0.05], rot: [0, 0, -s * 0.25], ink: 0.04, shade: 0 }));
    b.add(drop(0.68).scale(1, 1, 0.5), 0xffd23c, { at: [0, 0.04, 0.5], ink: 0, shade: 0 });
    [-1, 1].forEach((s) => { b.ball(0.085, 0x3a1d14, s * 0.2, 0.68, 0.8, { ink: 0, shade: 0 }); b.ball(0.07, 0xff9d6b, s * 0.36, 0.5, 0.74, { ink: 0, shade: 0 }); });
    b.tube([[-0.13, 0.5, 0.84], [0, 0.42, 0.86], [0.13, 0.5, 0.84]], 0.028, 0x3a1d14, { ink: 0, seg: 8 });
  }));
  return g;
}

/* ---------- 救护用品 ---------- */
export const bandageRoll = () => model((b) => {
  b.cyl('z', 0.55, 0.6, 0xffffff, 0, 0.55, 0, { ink: 0.04 });
  b.cyl('z', 0.2, 0.64, 0xe9dfcf, 0, 0.55, 0, { ink: 0.02 });
  b.box(0.9, 0.08, 0.56, 0xffffff, 0.6, 0.05, 0, { r: 0.03, ink: 0.03 });
  b.box(0.36, 0.11, 0.04, PAL.red, 0, 0.9, 0.31, { r: 0.01, ink: 0 }); b.box(0.11, 0.36, 0.04, PAL.red, 0, 0.9, 0.31, { r: 0.01, ink: 0 });
});
// 包在脚上的绷带
export const bandageWrap = () => model((b) => {
  b.add(new THREE.SphereGeometry(0.3, 16, 12), 0xffffff, { at: [0.26, 0.2, 0.14], ink: 0.035 });
  [-0.4, 0.4].forEach((r) => b.box(0.62, 0.05, 0.06, 0xd8cfc0, 0.26, 0.22, 0.42, { rot: [0, 0, r], r: 0.02, ink: 0 }));
});
export const stretcher = () => model((b) => {
  b.box(3, 0.16, 1.3, 0xffffff, 0, 0.95, 0, { r: 0.06, ink: 0.04 });
  b.box(2.8, 0.2, 1.15, 0x8fd0c4, 0, 1.1, 0, { r: 0.09, ink: 0.03 });
  b.box(0.7, 0.24, 1, 0xffffff, -1, 1.26, 0, { r: 0.1, ink: 0.03 });
  [-1, 1].forEach((s) => {
    b.cyl('x', 0.05, 3.5, PAL.steel, 0, 1.0, s * 0.68, { ink: 0.02 });
    [-1.1, 1.1].forEach((x) => { b.cyl('y', 0.05, 0.7, PAL.steel, x, 0.6, s * 0.5, { ink: 0.02 }); b.cyl('z', 0.2, 0.12, PAL.dark, x, 0.2, s * 0.5, { ink: 0.025 }); });
  });
});
// 救护车的两扇后门，装在车尾；open(k) 从关到开
export function rearDoors() {
  const g = new THREE.Group();
  const hole = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.2).rotateY(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: canvasTex(128, 128, (x) => {
    x.fillStyle = '#6f8f97'; x.fillRect(0, 0, 128, 128);
    x.fillStyle = '#a9c8cc'; x.fillRect(16, 14, 96, 92);
    x.fillStyle = '#d6e8e8'; x.fillRect(16, 14, 96, 12);
    x.fillStyle = '#5c777e'; x.fillRect(0, 106, 128, 22);
  }) }));
  hole.position.set(-3.13, 2.05, 0);
  g.add(hole);
  const leaves = [-1, 1].map((s) => {
    const p = new THREE.Group();
    p.position.set(-3.16, 0, s * 1.12);
    p.add(model((b) => {
      b.box(0.12, 2.3, 1.1, 0xffffff, 0, 2.05, -s * 0.55, { r: 0.05, ink: 0.035 });
      b.box(0.14, 0.7, 0.72, 0x8fc1d6, 0, 2.6, -s * 0.55, { r: 0.05, ink: 0.02, shade: 0 });
      b.box(0.14, 0.24, 1.08, PAL.red, 0, 1.72, -s * 0.55, { r: 0.02, ink: 0.012 });
      b.box(0.16, 0.12, 0.3, PAL.dark, -0.04, 1.4, -s * 0.9, { r: 0.03, ink: 0.015 });
    }));
    g.add(p);
    return { p, s };
  });
  g.userData.open = (k) => leaves.forEach(({ p, s }) => { p.rotation.y = -s * k * 1.9; });
  return g;
}

/* ---------- 图案牌子 ---------- */
const ICON = {
  cross(x) { x.fillStyle = '#e0404c'; x.fillRect(104, 52, 48, 152); x.fillRect(52, 104, 152, 48); },
  tree(x) { x.fillStyle = '#9a6a43'; x.fillRect(114, 140, 28, 70); x.fillStyle = '#6fb552'; [[128, 92, 46], [92, 124, 36], [164, 124, 36]].forEach(([a, b, r]) => { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); }); },
  fish(x) { x.fillStyle = '#4d9de0'; x.beginPath(); x.ellipse(116, 128, 62, 40, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(164, 128); x.lineTo(214, 88); x.lineTo(214, 168); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(84, 116, 10, 0, 7); x.fill(); },
  ice(x) { x.fillStyle = '#e0a860'; x.beginPath(); x.moveTo(84, 122); x.lineTo(172, 122); x.lineTo(128, 216); x.fill(); x.fillStyle = '#f6a5b8'; x.beginPath(); x.arc(128, 98, 48, 0, 7); x.fill(); },
  wrench(x) { x.strokeStyle = '#3d404d'; x.lineWidth = 30; x.beginPath(); x.moveTo(96, 170); x.lineTo(160, 96); x.stroke(); x.lineWidth = 20; x.beginPath(); x.arc(176, 78, 30, -0.4, 4.2); x.stroke(); },
};
export const iconTex = (icon) => canvasTex(256, 256, (x) => {
  x.beginPath(); x.roundRect(12, 12, 232, 232, 44); x.fillStyle = '#ffffff'; x.fill();
  x.lineWidth = 14; x.strokeStyle = '#17161d'; x.stroke();
  ICON[icon](x);
});
export function roadSign(icon) {
  const g = new THREE.Group();
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTex(icon) }));
  s.scale.setScalar(4.2);
  s.position.y = 5;
  g.add(model((b) => b.cyl('y', 0.16, 3.4, PAL.steel, 0, 1.7, 0, { ink: 0.035 })), s);
  g.userData.face = s;
  return g;
}

/* ---------- 房子：都朝 +z ---------- */
const board = (tex, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true })); m.position.set(x, y, z); return m; };
const glass = (b, x, y, z, w = 1.5, h = 1.2) => { b.box(w + 0.24, h + 0.24, 0.14, 0xffffff, x, y, z, { r: 0.05, ink: 0.035 }); b.box(w, h, 0.14, 0x9fd3e6, x, y, z + 0.05, { r: 0.04, ink: 0.015, shade: 0 }); };
export function hospital() {
  const g = model((b) => {
    b.box(13, 6, 5, 0xf7fbfb, 0, 3, 0, { r: 0.15, ink: 0.06 });
    b.box(13.4, 0.5, 5.4, 0x8fd0c4, 0, 6.1, 0, { r: 0.12, ink: 0.05 });
    b.box(4.6, 1.6, 4.4, 0xf7fbfb, 0, 7, 0, { r: 0.12, ink: 0.05 });
    b.box(3.6, 0.3, 2, 0xe0404c, 0, 3.3, 3.1, { r: 0.1, ink: 0.04 });
    b.box(2.6, 2.9, 0.2, 0x7fc4c9, 0, 1.45, 2.5, { r: 0.06, ink: 0.04, shade: 0 });
    b.box(0.1, 2.8, 0.24, 0xffffff, 0, 1.45, 2.52, { r: 0.02, ink: 0.012 });
    [-4.6, -2.7, 2.7, 4.6].forEach((x) => [1.7, 4.4].forEach((y) => glass(b, x, y, 2.5, 1.1, 1.1)));
  });
  g.add(board(iconTex('cross'), 2.6, 2.6, 0, 7.1, 2.75), board(textTex('医院', { color: '#e0404c', ink: false, size: 170 }), 2.4, 1.05, 0, 4.5, 2.53));
  return g;
}
export function garage() {
  const g = model((b) => {
    b.box(11, 5.4, 5, 0xf6d9a8, 0, 2.7, 0, { r: 0.12, ink: 0.06 });
    b.prof([[-6, 5.3, 0.1], [-6, 6, 0.2], [6, 6, 0.2], [6, 5.3, 0.1]], 5.8, 0x4d8fc4, 0, { ink: 0.05 });
    b.box(5.2, 3.7, 0.2, 0x59636e, -1.6, 1.85, 2.5, { r: 0.05, ink: 0.045 });
    for (let i = 0; i < 3; i++) b.box(5, 0.22, 0.26, 0xdfe5ea, -1.6, 3.5 - i * 0.3, 2.54, { r: 0.04, ink: 0.02 });
    glass(b, 3.3, 2.5, 2.5, 1.9, 1.4);
    [0, 1, 2].forEach((i) => b.add(new THREE.TorusGeometry(0.46, 0.2, 10, 24), PAL.tire, { at: [4.9, 0.2 + i * 0.4, 3.4], rot: [Math.PI / 2, 0, 0], ink: 0.03 }));
  });
  g.add(board(iconTex('wrench'), 2, 2, 3.3, 4.9, 3.05), board(textTex('修车店', { size: 130 }), 3.6, 1.5, -1.6, 5.1, 3.0));
  return g;
}
export function station() {
  const colors = [0xd8434f, 0x3f86d0, 0xf7fbfb, 0xf47b2c];
  const g = model((b) => {
    b.box(21, 5.4, 6, 0xfff0d6, 0, 2.7, 0, { r: 0.12, ink: 0.06 });
    b.box(21.6, 0.6, 6.6, 0xd8434f, 0, 5.6, 0, { r: 0.12, ink: 0.05 });
    b.box(9, 2.3, 4.6, 0xfff0d6, 0, 6.9, 0, { r: 0.12, ink: 0.05 });
    b.box(9.5, 0.4, 5, 0xd8434f, 0, 8.1, 0, { r: 0.1, ink: 0.05 });
    colors.forEach((c, i) => {
      const x = -7.5 + i * 5;
      b.box(4, 3.7, 0.24, c, x, 1.85, 3, { r: 0.06, ink: 0.045 });
      for (let k = 0; k < 3; k++) b.box(3.7, 0.1, 0.1, 0x5a5048, x, 0.9 + k * 0.95, 3.12, { r: 0.02, ink: 0 });
    });
    b.cyl('y', 0.07, 2.4, PAL.steel, 3.6, 9.4, 0, { ink: 0.025 });
    b.ball(0.26, PAL.red, 3.6, 10.7, 0, { ink: 0.03, shade: 0 });
  });
  g.add(board(textTex('救援中心', { size: 112 }), 6.6, 2.84, 0, 6.95, 2.4));
  return g;
}

/* ---------- 事发地点的小道具 ---------- */
// 小池塘：荷叶、芦苇，鸭子救护用
export function pond() {
  const g = new THREE.Group();
  g.add(flat(9.2, 6.2, 0x9fd1a6, 0, 0.005, 0));
  const water = new THREE.Mesh(new THREE.CircleGeometry(1, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6fc3e6 }));
  water.scale.set(4.2, 1, 2.6);
  water.position.y = 0.012;
  g.add(water);
  const shine = new THREE.Mesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xc4ecf8, transparent: true, opacity: 0.75 }));
  shine.scale.set(2.3, 1, 1.0);
  shine.position.set(-0.9, 0.022, -0.5);
  g.add(shine);
  [[2.2, 0.6, 0.55], [-2.6, -0.7, 0.45], [0.6, -1.2, 0.4]].forEach(([x, z, r]) => {
    const p = new THREE.Mesh(new THREE.CircleGeometry(r, 18, 0.4, 5.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x5fb35f }));
    p.position.set(x, 0.032, z);
    g.add(p);
  });
  [[-4.1, -1.5], [-3.7, 1.4], [3.9, -1.2]].forEach(([x, z]) => g.add(model((b) => {
    b.cyl('y', 0.07, 1.9, 0x6d9c52, x, 0.95, z, { ink: 0.03 });
    b.cyl('y', 0.1, 0.5, 0x8d6240, x, 1.95, z, { r1: 0.05, ink: 0.03 });
  })));
  return g;
}
export const slide = () => model((b) => {
  b.prof([[0, 3, 0.1], [0.4, 3.2, 0.1], [4.6, 0.35, 0.2], [5.4, 0.35, 0.05], [5.4, 0.15, 0.05], [4.5, 0.15, 0.2]], 1.3, 0xf9b52b, 0, { ink: 0.05 });
  [-1, 1].forEach((s) => { b.cyl('y', 0.09, 3.9, PAL.red, -0.1, 1.95, s * 0.6, { ink: 0.03 }); b.cyl('y', 0.09, 3.2, PAL.red, -1.1, 1.6, s * 0.6, { rot: [0, 0, -0.28], ink: 0.03 }); });
  [0.7, 1.4, 2.1].forEach((y) => b.cyl('z', 0.07, 1.3, PAL.blue, -1.05 + y * 0.26, y, 0, { ink: 0.025 }));
});
export const bike = () => model((b) => {
  [-0.8, 0.8].forEach((x) => b.add(new THREE.TorusGeometry(0.55, 0.09, 8, 26), PAL.tire, { at: [x, 0.62, 0], ink: 0.025 }));
  [[[-0.8, 0.62, 0], [-0.3, 1.3, 0]], [[-0.3, 1.3, 0], [0.6, 1.3, 0]], [[0.8, 0.62, 0], [0.55, 1.6, 0]], [[-0.8, 0.62, 0], [0.1, 0.6, 0]], [[0.1, 0.6, 0], [0.6, 1.3, 0]]].forEach((p) => b.tube(p, 0.07, PAL.red, { seg: 3, ink: 0.025 }));
  b.box(0.5, 0.12, 0.3, PAL.dark, -0.35, 1.42, 0, { r: 0.05, ink: 0.025 });
  b.cyl('z', 0.06, 0.9, PAL.dark, 0.55, 1.62, 0, { ink: 0.02 });
});
export const paddle = () => { // 指挥用的牌子：一面红手掌，一面绿箭头
  const face = (bg, draw) => canvasTex(128, 128, (x) => { x.beginPath(); x.arc(64, 64, 58, 0, 7); x.fillStyle = bg; x.fill(); x.lineWidth = 8; x.strokeStyle = '#17161d'; x.stroke(); x.fillStyle = '#fff'; x.strokeStyle = '#fff'; draw(x); });
  const g = new THREE.Group();
  const mats = [face('#e0404c', (x) => x.fillRect(28, 52, 72, 24)), face('#3fae6b', (x) => { x.beginPath(); x.moveTo(34, 50); x.lineTo(66, 50); x.lineTo(66, 30); x.lineTo(102, 64); x.lineTo(66, 98); x.lineTo(66, 78); x.lineTo(34, 78); x.fill(); })].map((map) => new THREE.SpriteMaterial({ map }));
  const s = new THREE.Sprite(mats[1]);
  s.scale.setScalar(1.5);
  s.position.set(0, 1, 0);
  g.add(model((b) => b.cyl('y', 0.06, 1, 0xffffff, 0, 0.1, 0, { ink: 0.02 })), s);
  g.userData.stop = (on) => { s.material = mats[on ? 0 : 1]; };
  return g;
};
