// 建筑工地的场景和道具：地基坑、石堆、小路、三种房子的部件
import * as THREE from 'three';
import { PAL, prof, canvasTex, textTex } from './kit.js';
import { model, storyCard } from './road.js';
import { ART_SKY } from './art.js';
import { CELL } from './account.js';
import { CIVIC, CIVIC_ORDER, civicPiece, civicProps, decorPiece } from './civicProps.js';
import { animalDef, animalArt, animalStateArt, animalStateOf } from '../farm/config.js';

// 5 种外墙颜色和 5 种小装饰（1 颗星换一次 / 加一件）
export const WALLS = {
  cream: { color: 0xf7e3bd, zh: '奶油色' },
  mint: { color: 0xbfe3d0, zh: '薄荷绿' },
  pink: { color: 0xf5c6d0, zh: '樱花粉' },
  sky: { color: 0xc5e2f5, zh: '晴空蓝' },
  peach: { color: 0xf3c3a0, zh: '蜜桃橙' },
};
export const DECORS = {
  flowers: '🌸 花坛', fence: '🏡 小栅栏', lamp: '💡 路灯', tree: '🌳 小树', sign: '⭐ 星星路牌',
};
const wallHex = (t, w) => (w && WALLS[w] ? WALLS[w].color : HOUSES[t].wall);

export const PIT = { w: 9, d: 6, deep: 1.1 }; // 地基坑：长、宽、深
export const PATH = { x0: -7, x1: 7, z: 0, n: 14 }; // 坑洼的地面，压路机沿着它压

export const ROOFS = {
  red: { color: 0xd9534f, word: 'Red', zh: '红色' },
  blue: { color: 0x4a90d9, word: 'Blue', zh: '蓝色' },
  yellow: { color: 0xf5bd3d, word: 'Yellow', zh: '黄色' },
};

export const HOUSES = {
  cabin: { name: '小木屋', w: 6, h: 3.2, d: 4.4, wall: 0xc69463, trim: 0x8d6240, door: 0x7a4f30, animal: 'deer', flip: false },
  bakery: { name: '面包店', w: 6.8, h: 3.2, d: 4.4, wall: 0xf7e3bd, trim: 0xd59a5b, door: 0xb5703f, animal: 'pony', flip: true },
  school: { name: '幼儿园', w: 7.4, h: 3.4, d: 4.4, wall: 0xbfe3d0, trim: 0xfff6e0, door: 0xef8f6b, animal: 'cow', flip: false },
  tower: { name: '小高楼', w: 5.2, h: 5.2, d: 4.2, wall: 0xf3c3a0, trim: 0xfff6e0, door: 0x5b9bd5, animal: 'pony', flip: true },
  castle: { name: '圆塔房', w: 5, h: 4.2, d: 5, wall: 0xe6d6f0, trim: 0xb79ccf, door: 0x8d6240, animal: 'deer', flip: false },
  ...Object.fromEntries(CIVIC_ORDER.map((t) => [t, {
    name: CIVIC[t].name, w: CIVIC[t].w, h: CIVIC[t].h, d: CIVIC[t].d,
    wall: CIVIC[t].wallColor, trim: CIVIC[t].trim, door: CIVIC[t].door,
    animal: CIVIC[t].animal, flip: false,
  }])),
};
export const HOUSE_ORDER = ['cabin', 'bakery', 'school', 'tower', 'castle'];
export const CIVIC_HOUSE_ORDER = CIVIC_ORDER;
export const defaultRoof = (t) => CIVIC[t]?.roofColor || 'red';

/* ---------- 房子的每一块 ---------- */
const wall = (t, w) => model((b) => {
  const { w, h, d } = HOUSES[t];
  if (t === 'castle') {
    b.cyl('y', w / 2, h, wallHex(t, w), 0, 0, 0, { seg: 40, ink: 0.05 });
    b.cyl('y', w / 2 + 0.08, 0.34, HOUSES[t].trim, 0, -h / 2 + 0.17, 0, { seg: 40, ink: 0.03 });
    b.cyl('y', w / 2 + 0.1, 0.26, HOUSES[t].trim, 0, h / 2 - 0.17, 0, { seg: 40, ink: 0.03 });
    return;
  }
  if (t === 'tower') b.box(w + 0.14, 0.2, d + 0.14, HOUSES[t].trim, 0, 0.05, 0, { r: 0.04, ink: 0.03 });
  b.box(w, h, d, wallHex(t, w), 0, 0, 0, { r: 0.08, ink: 0.05 });
  b.box(w + 0.12, 0.3, d + 0.12, HOUSES[t].trim, 0, -h / 2 + 0.15, 0, { r: 0.04, ink: 0.03 });
  if (t === 'cabin') for (let y = -1; y < 1.5; y += 0.55) b.box(w + 0.05, 0.05, d + 0.05, HOUSES[t].trim, 0, y, 0, { r: 0.01, ink: 0 });
  else [-1, 1].forEach((s) => b.box(0.3, h, d + 0.1, HOUSES[t].trim, s * (w / 2 - 0.12), 0, 0, { r: 0.04, ink: 0.03 }));
});
const door = (t) => model((b) => {
  b.box(1.35, 2.2, 0.16, HOUSES[t].trim, 0, 0, 0, { r: 0.05, ink: 0.04 });
  b.box(1.05, 1.95, 0.16, HOUSES[t].door, 0, -0.08, 0.06, { r: 0.05, ink: 0.02 });
  b.ball(0.09, PAL.yellow, 0.34, -0.1, 0.2, { ink: 0.02, shade: 0 });
});
function windowPiece(t) {
  const g = model((b) => {
    b.box(1.5, 1.35, 0.16, HOUSES[t].trim, 0, 0, 0, { r: 0.05, ink: 0.04 });
    b.box(1.2, 1.05, 0.12, 0x8fc1d6, 0, 0, 0.05, { r: 0.03, ink: 0.02, shade: 0 });
    b.box(1.7, 0.16, 0.36, HOUSES[t].trim, 0, -0.72, 0.1, { r: 0.04, ink: 0.03 });
  });
  const lamp = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 1.0), new THREE.MeshBasicMaterial({ color: 0xffe38a }));
  lamp.position.z = 0.125;
  lamp.visible = false;
  g.add(lamp);
  // 窗格画在灯光前面，亮灯以后也看得见
  g.add(model((b) => { b.box(0.08, 1.05, 0.04, HOUSES[t].trim, 0, 0, 0.14, { r: 0.01, ink: 0 }); b.box(1.2, 0.08, 0.04, HOUSES[t].trim, 0, 0, 0.14, { r: 0.01, ink: 0 }); }));
  g.userData.lamp = lamp;
  return g;
}
const roof = (t, color, w) => model((b) => {
  const { w, d } = HOUSES[t];
  const x = w / 2 + 0.6;
  if (t === 'castle') {
    b.cyl('y', w / 2 + 0.6, 2.7, ROOFS[color].color, 0, 0, 0, { r1: 0.05, seg: 40, ink: 0.05 });
    b.cyl('y', w / 2 + 0.62, 0.16, 0xfff6e0, 0, -1.3, 0, { seg: 40, ink: 0.03 });
    return;
  }
  if (t === 'tower') {
    b.box(w + 0.7, 0.4, d + 0.7, ROOFS[color].color, 0, -0.35, 0, { r: 0.1, ink: 0.05 });
    b.box(w - 0.5, 0.8, d - 0.5, ROOFS[color].color, 0, 0.2, 0, { r: 0.16, ink: 0.05 });
    return;
  }
  b.add(prof([[-x, -1.1, 0.12], [0, 1.2, 0.2], [x, -1.1, 0.12]], d + 0.9), ROOFS[color].color, { ink: 0.05 });
  b.add(prof([[-x * 0.62, -0.85, 0.05], [0, 0.62, 0.1], [x * 0.62, -0.85, 0.05]], 0.1), wallHex(t, w), { at: [0, 0, d / 2 + 0.46], ink: 0.02 });
  b.cyl('z', 0.32, 0.12, 0xfff6e0, 0, -0.35, d / 2 + 0.55, { ink: 0.03, shade: 0 });
});

const box = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
export const SLAB = 0.12; // 水泥地基高出地面一点

// 每一块：怎么做、放到哪、虚线框是什么形状
const boxAt = (w, h) => [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]];
export function piecesOf(t, wallId) {
  const wc = wallHex(t, wallId);
  if (CIVIC[t]) {
    const c = CIVIC[t];
    return [
      { id: 'wall', make: () => civicPiece(t, 'wall', wc, 0), at: [0, SLAB, 0], shape: boxAt(c.w, c.h), frameY: c.h / 2, rest: 0.42 },
      { id: 'door', make: () => civicPiece(t, 'front', wc, 0), at: [0, SLAB, 0], shape: boxAt(c.w * 0.55, c.h * 0.75), rest: 0.85 },
      { id: 'window', make: () => civicPiece(t, 'detail', wc, 0), at: [0, SLAB, 0], shape: boxAt(c.w, c.h * 0.8), rest: 0.95 },
    ];
  }
  const { w, h, d } = HOUSES[t];
  const front = d / 2 + 0.08;
  const W = (x, y) => ({ id: 'window', make: () => windowPiece(t), at: [x, SLAB + y, front], shape: box(1.5, 1.35), rest: 0.95 });
  const list = [
    { id: 'wall', make: () => wall(t, wallId), at: [0, SLAB + h / 2, 0], shape: box(w, h), rest: t === 'tower' ? 0.34 : 0.42 },
    { id: 'door', make: () => door(t), at: [{ school: 0, castle: 0, tower: -1.2 }[t] ?? -w * 0.22, SLAB + 1.12, front], shape: box(1.35, 2.2), rest: 0.85 },
    ...{ cabin: [W(1.2, 1.9)], bakery: [W(1.36, 1.9)], school: [W(-2.37, 1.9), W(2.37, 1.9)], tower: [W(-1.2, 3.9), W(1.2, 3.9)], castle: [W(0, 3.2)] }[t],
  ];
  return list;
}
export function roofPiece(t, color, wallId) {
  const wc = wallHex(t, wallId);
  if (CIVIC[t]) {
    const c = CIVIC[t];
    return { id: 'roof', make: () => civicPiece(t, 'roof', wc, ROOFS[color].color), at: [0, SLAB, 0], shape: boxAt(c.w + 0.6, 1.8), frameY: c.h + 0.2, rest: 0.45 };
  }
  const { w, h } = HOUSES[t];
  const x = w / 2 + 0.6;
  const at = { tower: 0.55, castle: 1.35 }[t] ?? 1.08;
  const shape = t === 'tower' ? box(w + 0.7, 1.15) : [[-x, -1.2], [x, -1.2], [0, 1.3]];
  return { id: 'roof', make: () => roof(t, color, wallId), at: [0, SLAB + h + at, 0], shape, rest: 0.45 };
}

// 完工以后才冒出来的小装饰
export function extras(t, wallId, decors) {
  const { w, h, d } = HOUSES[t];
  const g = new THREE.Group();
  if (t === 'cabin') {
    g.add(model((b) => { b.box(0.7, 1.7, 0.7, 0xb5654a, w * 0.27, SLAB + h + 1.6, -0.6, { r: 0.05, ink: 0.04 }); b.box(0.9, 0.22, 0.9, PAL.cream, w * 0.27, SLAB + h + 2.45, -0.6, { r: 0.05, ink: 0.03 }); }));
  } else if (t === 'castle') {
    g.add(model((b) => { b.cyl('y', 0.06, 1.2, PAL.steel, 0, SLAB + h + 3.1, 0, { ink: 0.026 }); b.prof([[0, SLAB + h + 3.7, 0], [1.1, SLAB + h + 3.4, 0], [0, SLAB + h + 3.05, 0]], 0.08, PAL.pink, 0, { bevel: 0.02, ink: 0.026 }); }));
  } else if (t === 'tower') {
    g.add(model((b) => { b.cyl('y', 0.55, 0.9, PAL.steel, 1.1, SLAB + h + 1.6, -0.4, { ink: 0.04 }); b.cyl('y', 0.62, 0.3, PAL.teal, 1.1, SLAB + h + 2.15, -0.4, { r1: 0.1, ink: 0.03 }); [-1.7, -0.9].forEach((x, i) => b.ball(0.42 - i * 0.06, PAL.green, x, SLAB + h + 1.25, 0.6, { ink: 0.03 })); }));
  } else if (!CIVIC[t]) {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 1.0), new THREE.MeshBasicMaterial({ map: textTex(HOUSES[t].name, { size: 120, w: 512, h: 176 }), transparent: true }));
    const sx = t === 'bakery' ? -1.35 : 0; // 面包店的招牌让开雨棚
    sign.position.set(sx, SLAB + h - 0.35, d / 2 + 0.36);
    g.add(model((b) => b.box(3.1, 0.8, 0.14, t === 'bakery' ? 0xc9653f : 0x5b9bd5, sx, SLAB + h - 0.35, d / 2 + 0.26, { r: 0.12, ink: 0.04 })), sign);
  }
  if (t === 'bakery') {
    g.add(model((b) => { for (let i = 0; i < 6; i++) b.box(0.36, 0.12, 0.9, i % 2 ? 0xfff6e0 : 0xe4695f, w * 0.2 - 0.9 + i * 0.36, SLAB + 2.72, d / 2 + 0.45, { r: 0.03, rot: [0.5, 0, 0], ink: 0.02 }); }));
  }
  if (t === 'school') {
    g.add(model((b) => { b.cyl('y', 0.07, 1.8, PAL.steel, 0, SLAB + h + 3, 0, { ink: 0.03 }); b.prof([[0, SLAB + h + 3.8, 0], [1.3, SLAB + h + 3.4, 0], [0, SLAB + h + 3.0, 0]], 0.1, PAL.orange, 0, { bevel: 0.02, ink: 0.03 }); }));
  }
  if (CIVIC[t]) g.add(civicProps(t));
  for (const id of decors || []) g.add(decorPiece(id));
  return g;
}

// 一整座盖好的房子（放在工地后面留念）
export function fullHouse(t, color, wallId, decors) {
  const g = new THREE.Group();
  for (const p of [...piecesOf(t, wallId), roofPiece(t, color, wallId)]) {
    const m = p.make();
    m.position.set(...p.at);
    if (m.userData.lamp) m.userData.lamp.visible = true;
    g.add(m);
  }
  g.add(extras(t, wallId, decors));
  return g;
}

// 粗虚线框：小方块沿着边排开，比一像素的细线看得清
export function dashFrame(pts) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0xff8a3c, depthTest: false, transparent: true });
  const fill = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)))), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.4, depthTest: false }));
  fill.renderOrder = 5;
  g.add(fill);
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(2, Math.round(len / 0.55));
    for (let k = 0; k < n; k++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry((len / n) * 0.6, 0.13), mat);
      const f = (k + 0.5) / n;
      m.position.set(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, 0.01);
      m.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]);
      m.renderOrder = 6;
      g.add(m);
    }
  });
  g.userData.fill = fill;
  return g;
}

/* ---------- 土堆、石堆 ---------- */
export const sandHeap = (color = 0xe0bb78) => model((b) => {
  b.add(new THREE.SphereGeometry(2.2, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.85, 1), color, { ink: 0.05 });
  [[-1.4, 0.9, 1.1], [1.3, 1.0, 1.0], [0.3, -1.4, 1.2]].forEach(([x, z, r]) => b.add(new THREE.SphereGeometry(r, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), color, { at: [x, 0, z], ink: 0.04 }));
});
export const scoopHeap = () => model((b) => {
  b.add(new THREE.SphereGeometry(1, 16, 10).scale(0.7, 0.45, 1.35), 0xe0bb78, { ink: 0.03 });
});
// 坑里的石头：每一块都单独放，推土铲碰到谁，谁就往前滚、再铺平，车身不会从石头里穿过去
export function gravelHeaps() {
  const g = new THREE.Group();
  const kinds = [0xa9a49a, 0xb98a5b, 0x8f9cab].map((c, i) => model((b) => b.add(new THREE.IcosahedronGeometry(0.42 + i * 0.05, 0), c, { ink: 0.03 })));
  [[-2.5, 0], [0, 0], [2.4, 0]].forEach(([x, z], j) => {
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4;
      const r = 0.36 * Math.sqrt(i);
      const m = kinds[i % 3].clone();
      m.rotation.set(i, i * 2, j);
      m.position.set(x + Math.cos(a) * r, 0.95 - r * 0.62, z + Math.sin(a) * r * 1.25);
      m.userData = { j, r: 0.42 + (i % 3) * 0.05, push: 0, limit: 0.4 + ((i * 7) % 13) * 0.22, flat: 0, armed: false, y: m.position.y, z: m.position.z };
      g.add(m);
    }
  });
  return g;
}

/* ---------- 固定场景 ---------- */
const holed = (w, d, cz, y, mat) => {
  const s = new THREE.Shape([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([x, z]) => new THREE.Vector2(x, z - cz)));
  s.holes.push(new THREE.Path([[-PIT.w / 2, -PIT.d / 2], [-PIT.w / 2, PIT.d / 2], [PIT.w / 2, PIT.d / 2], [PIT.w / 2, -PIT.d / 2]].map(([x, z]) => new THREE.Vector2(x, z))));
  const m = new THREE.Mesh(new THREE.ShapeGeometry(s), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  return m;
};

export function buildYard() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf3ead6);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xdfe6ff, 1.7));
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.3);
  sun.position.set(-9, 26, 14);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); // 柔影 1024 足够，省 4 倍阴影填充
  Object.assign(sun.shadow.camera, { left: -30, right: 26, top: 22, bottom: -22, near: 1, far: 70 });
  scene.add(sun);

  const tex = new THREE.TextureLoader().load(ART_SKY.hills);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(170, 170 / (520 / 210)), new THREE.MeshBasicMaterial({ map: tex, depthWrite: false }));
  sky.position.set(0, 18, -62);
  sky.renderOrder = -2;
  scene.add(sky);

  scene.add(holed(260, 150, 0, -0.03, new THREE.MeshBasicMaterial({ color: 0xdfe2b4 })));
  scene.add(holed(56, 24, 1, -0.015, new THREE.MeshBasicMaterial({ color: 0xe3cda2 })));
  const shade = holed(70, 50, 0, 0, new THREE.ShadowMaterial({ color: 0x3a2c1c, opacity: 0.3, depthWrite: false }));
  shade.receiveShadow = true;
  shade.renderOrder = 1;
  scene.add(shade);

  // 坑壁
  const side = new THREE.MeshBasicMaterial({ color: 0x9c7650, side: THREE.DoubleSide });
  const dark = new THREE.MeshBasicMaterial({ color: 0x86623f, side: THREE.DoubleSide });
  [-1, 1].forEach((s) => {
    const a = new THREE.Mesh(new THREE.PlaneGeometry(PIT.w, PIT.deep), side);
    a.position.set(0, -PIT.deep / 2, (s * PIT.d) / 2);
    const b = new THREE.Mesh(new THREE.PlaneGeometry(PIT.d, PIT.deep), dark);
    b.rotation.y = Math.PI / 2;
    b.position.set((s * PIT.w) / 2, -PIT.deep / 2, 0);
    scene.add(a, b);
  });

  // 水彩树和小景站在工地外圈，彼此留空，不挡住干活的地方
  const put = (key, h, x, z) => {
    const c = storyCard(key, h);
    c.rotation.y = Math.PI / 2;
    c.position.set(x, 0, z);
    scene.add(c);
  };
  [['tree', 7.5, -27, -15], ['tree', 8, 27, -16], ['pine', 8, -21.5, -21], ['pine', 7.6, 21, -21], ['willow', 7.5, -12, -25], ['tree', 7, 11.5, -26], ['poplar', 8.5, -4.5, -27], ['poplar', 8, 3.5, -28]].forEach((a) => put(...a));

  // 工地路锥和警示栏
  const cone = model((b) => {
    b.box(0.9, 0.12, 0.9, PAL.orange, 0, 0.06, 0, { ink: 0.03 });
    b.cyl('y', 0.34, 1.05, PAL.orange, 0, 0.6, 0, { r1: 0.08, ink: 0.03 });
    b.cyl('y', 0.26, 0.26, PAL.white, 0, 0.62, 0, { r1: 0.2, ink: 0.01 });
  });
  [[-26, -10.2], [14, -10.2], [-13, 11.6], [13, 11.6]].forEach(([x, z]) => { const c = cone.clone(); c.position.set(x, 0, z); scene.add(c); });
  return scene;
}

// 门前小路：一格一格，压过的变平
export function makePath() {
  const g = new THREE.Group();
  const L = (PATH.x1 - PATH.x0) / PATH.n;
  const rough = canvasTex(64, 128, (c) => {
    c.fillStyle = '#b99667'; c.fillRect(0, 0, 64, 128);
    for (let i = 0; i < 26; i++) { c.fillStyle = i % 2 ? '#a37f52' : '#cfae7e'; c.beginPath(); c.arc((i * 37) % 64, (i * 53) % 128, 4 + (i % 4) * 2, 0, 7); c.fill(); }
  });
  const roughMat = new THREE.MeshBasicMaterial({ map: rough });
  const flatMat = new THREE.MeshBasicMaterial({ color: 0xcfc6b8 });
  const cells = [];
  for (let i = 0; i < PATH.n; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(L + 0.01, 2.7), roughMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(PATH.x0 + (i + 0.5) * L, 0.012, PATH.z);
    const lumps = model((b) => {
      [[-0.2, -0.85], [0.22, 0.05], [-0.1, 0.9]].forEach(([x, z], k) => b.add(new THREE.SphereGeometry(0.3 + ((i + k) % 3) * 0.07, 12, 8).scale(1, 0.6, 1), (i + k) % 2 ? 0xb08a5a : 0xc7a572, { at: [x, 0.03, z], ink: 0.025 }));
    });
    lumps.position.copy(m.position);
    g.add(m, lumps);
    cells.push({ m, lumps, x: m.position.x, k: 1, done: false });
  }
  g.userData = { cells, flatMat };
  return g;
}

/* ---------- 小镇：10 米一格的网格，路和地都在格子里；盖好的房子一直留在自己的格子上 ---------- */
// 修路用的九宫格贴图：mask 位 上(N)=1 右(E)=2 下(S)=4 左(W)=8（地图上方是 -z）
const roadTexCache = new Map();
// quad 位：1=右上(北+东) 2=右下(东+南) 4=左下(南+西) 8=左上(西+北)；四面都是路时把内角补成沥青，拼起来不留缝
function roadTex(mask, quad = 0) {
  const ck = `${mask}|${quad}`;
  if (roadTexCache.has(ck)) return roadTexCache.get(ck);
  const S = 256;
  const U = S / CELL; // 每米像素
  const c = S / 2;
  const arms = [1, 2, 4, 8].filter((b) => mask & b).length;
  const corner = mask === 3 || mask === 6 || mask === 12 || mask === 9;
  const tex = canvasTex(S, S, (x) => {
    const union = (half, color) => {
      const w = half * 2 * U;
      x.fillStyle = color;
      x.fillRect(c - half * U, c - half * U, w, w);
      if (mask & 1) x.fillRect(c - half * U, 0, w, c);
      if (mask & 2) x.fillRect(c, c - half * U, c, w);
      if (mask & 4) x.fillRect(c - half * U, c, w, c);
      if (mask & 8) x.fillRect(0, c - half * U, c, w);
    };
    union(3.7, '#eadfc4'); // 路肩
    union(2.6, '#a9adb0'); // 车行道
    if (quad) { // 十字相邻的四块路拼在一起：把内角补满（多铺 1 像素，和车行道无缝）
      const e = 2.6 * U, w = c - e;
      x.fillStyle = '#a9adb0';
      if (quad & 1) x.fillRect(c + e - 1, 0, S, w + 1);
      if (quad & 2) x.fillRect(c + e - 1, c + e - 1, S, S);
      if (quad & 4) x.fillRect(0, c + e - 1, w + 1, S);
      if (quad & 8) x.fillRect(0, 0, w + 1, w + 1);
    }
    // 中线虚线：只在真的有路的方向画，断头路/拐角不会糊到路肩上
    x.fillStyle = '#fff6e0';
    const dashH = (dx) => x.fillRect(c + dx * U - 0.95 * U, c - 0.14 * U, 1.9 * U, 0.28 * U);
    const dashV = (dz) => x.fillRect(c - 0.14 * U, c + dz * U - 0.95 * U, 0.28 * U, 1.9 * U);
    if ((mask & 10) === 10) [-2.6, 0, 2.6].forEach(dashH);
    else if (mask & 2) dashH(2.6); else if (mask & 8) dashH(-2.6);
    if ((mask & 5) === 5) [-2.6, 0, 2.6].forEach(dashV);
    else if (mask & 4) dashV(2.6); else if (mask & 1) dashV(-2.6);
    // 斑马线：路口（三岔、四岔、拐角）在通着的方向各画一组；直路和断头路不画
    if (arms >= 3 || corner) {
      x.fillStyle = '#f4f2ea';
      for (let i = 0; i < 5; i++) {
        const o = (i - 2) * 0.95 * U;
        if (mask & 1) x.fillRect(c + o - 0.14 * U, c - 4.75 * U, 0.28 * U, 1.15 * U); // 北
        if (mask & 4) x.fillRect(c + o - 0.14 * U, c + 3.6 * U, 0.28 * U, 1.15 * U); // 南
        if (mask & 8) x.fillRect(c - 4.85 * U, c + o - 0.14 * U, 1.15 * U, 0.28 * U); // 西
        if (mask & 2) x.fillRect(c + 3.7 * U, c + o - 0.14 * U, 1.15 * U, 0.28 * U); // 东
      }
    }
  });
  roadTexCache.set(ck, tex);
  return tex;
}
export function roadTile(mask, quad = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(CELL, CELL), new THREE.MeshBasicMaterial({ map: roadTex(mask, quad), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = -0.012;
  m.renderOrder = 1;
  return m;
}

export function buildTown() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf3ead6);
  const hemi = new THREE.HemisphereLight(0xffffff, 0xdfe6ff, 1.7);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.3);
  sun.position.set(-14, 52, 20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); // 柔影 1024 足够，省 4 倍阴影填充
  Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 48, bottom: -48, near: 1, far: 130 });
  scene.add(sun, sun.target);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1200), new THREE.MeshBasicMaterial({ color: 0xd6dfae }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.04;
  scene.add(ground);
  // 只负责接阳光投影的透明地面：跟着镜头走，近了才清楚
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(170, 130), new THREE.ShadowMaterial({ color: 0x3a2c1c, opacity: 0.28, depthWrite: false }));
  shade.rotation.x = -Math.PI / 2;
  shade.position.y = 0.04;
  shade.receiveShadow = true;
  shade.renderOrder = 2;
  scene.add(shade);

  // 下雨时的雨丝：少量线段跟着镜头循环下落，学习机也跑得动
  const RAIN_N = 260, RAIN_TOP = 34, RAIN_LEN = 1.7;
  const rainPos = new Float32Array(RAIN_N * 6);
  for (let i = 0; i < RAIN_N; i++) {
    const x = (Math.random() - 0.5) * 88, y = Math.random() * RAIN_TOP, z = (Math.random() - 0.5) * 76;
    rainPos.set([x, y, z, x - 0.35, y - RAIN_LEN, z + 0.2], i * 6);
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({
    color: 0xd8edf8, transparent: true, opacity: 0.62, depthWrite: false,
  }));
  rain.frustumCulled = false;
  rain.visible = false;
  scene.add(rain);

  scene.userData.follow = (x, z) => {
    sun.position.set(x - 14, 52, z + 20);
    sun.target.position.set(x, 0, z);
    sun.target.updateMatrixWorld();
    shade.position.x = x;
    shade.position.z = z;
  };
  scene.userData.tickRain = (dt, x, z) => {
    if (!rain.visible) return;
    rain.position.set(x, 0, z);
    const a = rainGeo.attributes.position.array;
    for (let i = 0; i < RAIN_N; i++) {
      let y = a[i * 6 + 1] - dt * 32;
      if (y < 0) y += RAIN_TOP;
      a[i * 6 + 1] = y;
      a[i * 6 + 4] = y - RAIN_LEN;
    }
    rainGeo.attributes.position.needsUpdate = true;
  };
  scene.userData.setWeather = (w) => {
    const rainy = w === 'rain';
    scene.background.set(rainy ? 0x9fb2c0 : 0xf3ead6);
    hemi.intensity = rainy ? 1.15 : 1.7;
    hemi.color.set(rainy ? 0xd5e4f0 : 0xffffff);
    hemi.groundColor.set(rainy ? 0x8c9e8a : 0xdfe6ff);
    sun.intensity = rainy ? 0.85 : 2.3;
    sun.color.set(rainy ? 0xdbe6f2 : 0xfff4e0);
    ground.material.color.set(rainy ? 0xa9be9a : 0xd6dfae);
    shade.material.opacity = rainy ? 0.12 : 0.28;
    rain.visible = rainy;
  };
  return scene;
}

// 小动物也是画片：billboard 让它们始终正对镜头，小镇怎么转都看得到脸
export function residents(t) {
  const list = { school: [['deer', 1.5], ['cow', 1.4], ['pony', 1.5], ['deer', 1.3]], bakery: [['pony', 2.5], ['cow', 2.2], ['deer', 1.8]] }[t]
    || [2.7, 2.3, 1.5].map((h) => [HOUSES[t].animal, h]);
  return list.map(([key, h]) => storyCard(key, h, { billboard: true }));
}

// 空地：平地有加号，坑洼地堆着石头
export function lotPad(bumpy) {
  const g = new THREE.Group();
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(10.4, 7.6), new THREE.MeshBasicMaterial({ color: bumpy ? 0xc9a878 : 0xead6ab }));
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = 0.005;
  g.add(pad);
  if (bumpy) {
    g.add(model((b) => {
      for (let i = 0; i < 24; i++) {
        const x = -4.4 + (i % 8) * 1.26 + ((i * 5) % 3) * 0.14;
        const z = -2.5 + Math.floor(i / 8) * 2.4 + ((i * 7) % 4) * 0.25;
        b.add(new THREE.SphereGeometry(0.42 + (i % 3) * 0.13, 12, 8).scale(1.1, 0.6, 1), i % 2 ? 0xa9835a : 0xbf9b6c, { at: [x, 0, z], ink: 0.035 });
      }
    }));
  } else {
    g.add(model((b) => {
      [[-5, -3.6], [5, -3.6], [-5, 3.6], [5, 3.6]].forEach(([x, z]) => b.cyl('y', 0.16, 1.1, PAL.orange, x, 0.55, z, { ink: 0.035 }));
      [[-3.6, 3.6], [3.6, 3.6]].forEach(([z, n]) => { b.box(10, 0.14, 0.08, 0xfff6e0, 0, 0.85, z, { r: 0.03, ink: 0.02 }); if (n) b.box(0.08, 0.14, 7.2, 0xfff6e0, z > 0 ? 5 : -5, 0.85, 0, { r: 0.03, ink: 0.02 }); });
    }));
  }
  g.scale.setScalar(0.84); // 收进 10 米格子里，不压到马路上
  return g;
}

// 空地上方的圆牌：加号，或者“压路机 + 锁”
export function lotSign(img, lock) {
  const t = canvasTex(256, 256, () => {});
  const x = t.image.getContext('2d');
  const paint = () => {
    x.clearRect(0, 0, 256, 256);
    x.beginPath(); x.arc(128, 128, 112, 0, 7);
    x.fillStyle = img ? '#fff6df' : '#ffc53d'; x.fill();
    x.lineWidth = 14; x.strokeStyle = '#17161d'; x.stroke();
    if (!img) { x.fillStyle = '#17161d'; x.fillRect(112, 66, 32, 124); x.fillRect(66, 112, 124, 32); }
    else if (img.complete && img.naturalWidth) x.drawImage(img, 28, lock ? 34 : 62, 200, 133);
    if (lock) { x.font = '900 48px sans-serif'; x.textAlign = 'center'; x.fillStyle = '#17161d'; x.fillText(lock, 128, 206); }
    t.needsUpdate = true;
  };
  paint();
  if (img && !img.complete) img.addEventListener('load', paint);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false }));
  s.scale.setScalar(3.4);
  s.renderOrder = 8;
  return s;
}

// 小镇农场动物立牌：与农场页共用状态图，按地块与单位格摆出水彩缩略图
const animalTexCache = new Map();
function animalTex(path, onReady) {
  let tex = animalTexCache.get(path);
  if (!tex) {
    tex = new THREE.Texture();
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData = { ready: false, waiters: [] };
    animalTexCache.set(path, tex);
    new THREE.TextureLoader().load(path, (loaded) => {
      tex.image = loaded.image;
      tex.needsUpdate = true;
      tex.userData.ready = true;
      for (const fn of tex.userData.waiters) fn(tex);
      tex.userData.waiters.length = 0;
    });
  }
  if (tex.userData.ready) onReady?.(tex);
  else if (onReady) tex.userData.waiters.push(onReady);
  return tex;
}

function farmAnimals(animals = []) {
  const group = new THREE.Group();
  const bySlot = [[], [], []];
  for (const a of animals.slice(0, 48)) {
    const slot = Math.max(0, Math.min(2, Number(a.slot) || 0));
    bySlot[slot].push(a);
  }
  bySlot.forEach((list, slot) => {
    const cx = -2.9 + slot * 2.9; // 与三格土垄对齐
    const n = Math.min(list.length, 4); // 每单位格最多 4 只小型动物
    for (let i = 0; i < n; i++) {
      const a = list[i];
      const def = animalDef(a.kind);
      if (!def) continue;
      const path = animalStateArt(a.kind, a.variant, animalStateOf(a, a.wet)) || animalArt(a.kind, a.variant);
      if (!path) continue;
      const h = 2.0 * (def.scale || 0.6); // 体型差异一眼可见，且始终低于顶棚
      const col = i % 2, row = Math.floor(i / 2);
      const sx = n <= 2 ? (i - 0.5) * 0.55 : (col - 0.5) * 1.25;
      const sz = n <= 2 ? (i - 0.5) * 1.25 : (row - 0.5) * 1.25;
      const tex = animalTex(path);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
      sp.scale.set(h * 1.1, h, 1);
      // 纹理就绪后按原图宽高比修正（缓存命中时会立即回调，所以要在 sp 建好后再绑定）
      animalTex(path, (t) => {
        const r = (t.image?.width || 320) / (t.image?.height || 320);
        sp.scale.set(h * Math.max(0.7, Math.min(1.9, r)), h, 1);
      });
      sp.position.set(cx + sx, h / 2 + 0.08, sz + 0.6);
      sp.renderOrder = 6;
      sp.userData.farmAnimal = { id: a.id, kind: a.kind, variant: a.variant || '', name: a.name || def.name, art: path };
      group.add(sp);
    }
  });
  return group;
}

// 阳光农场的一块地：绿草地 + 木围栏 + 三格土垄 + 养在这里的小动物；相邻农场格之间不设栏杆，连成一大片农场
// decor：这一位买下的装饰（顶棚 / 饮水槽 / 草垛 / 小风车）；openSides：哪几边连着别的农场格；animals：这一位养的小动物
export function farmPlot(decor = [], openSides = {}, animals = []) {
  const g = new THREE.Group();
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(9.8, 9.8), new THREE.MeshBasicMaterial({ color: 0x9cd67a }));
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = 0.008;
  g.add(pad);
  const has = (id) => decor.includes(id);
  g.add(model((b) => {
    // 三个单位格：让 3 个单位格的容量一眼数得清
    for (let i = 0; i < 3; i++) b.box(2.3, 0.08, 7.2, 0x86c264, -2.9 + i * 2.9, 0.05, 0, { r: 0.03, ink: 0.02 });
    const fence = (x1, z1, x2, z2) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const n = Math.max(2, Math.round(len / 2.3));
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        b.cyl('y', 0.13, 1.2, 0xbf8852, x1 + (x2 - x1) * t, 0.6, z1 + (z2 - z1) * t, { ink: 0.035 });
      }
      const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
      const horiz = Math.abs(x2 - x1) > 0.1;
      for (const y of [0.48, 0.92]) {
        if (horiz) b.box(len, 0.12, 0.08, 0xe9c896, mx, y, mz, { r: 0.03, ink: 0.02 });
        else b.box(0.08, 0.12, len, 0xe9c896, mx, y, mz, { r: 0.03, ink: 0.02 });
      }
    };
    if (!openSides.n) fence(-4.6, -4.6, 4.6, -4.6);
    if (!openSides.s) fence(-4.6, 4.6, 4.6, 4.6);
    if (!openSides.w) fence(-4.6, -4.6, -4.6, 4.6);
    if (!openSides.e) fence(4.6, -4.6, 4.6, 4.6);
    if (has('roof')) {
      [[-4.2, -4.2], [4.2, -4.2], [-4.2, 4.2], [4.2, 4.2]].forEach(([x, z]) => b.cyl('y', 0.16, 3.3, 0xb48455, x, 1.65, z, { ink: 0.035 }));
    }
    if (has('trough')) b.box(1.4, 0.5, 2.4, 0x8fc9e8, 3.5, 0.3, -3.2, { r: 0.04, ink: 0.03 });
    if (has('hay')) {
      b.cyl('y', 0.85, 1.0, 0xf0c65f, -3.5, 0.55, -3.2, { ink: 0.035 });
      b.cyl('y', 0.65, 0.7, 0xe8b84c, -2.6, 0.4, -3.4, { ink: 0.035 });
    }
    if (has('windmill')) {
      b.cyl('y', 0.22, 4.2, 0xdcc29a, 3.6, 2.1, 3.4, { ink: 0.035 });
      b.box(0.16, 2.4, 0.5, 0xf5f0df, 3.6, 3.5, 3.65, { r: 0.03, ink: 0.025 });
      b.box(2.4, 0.16, 0.5, 0xf5f0df, 3.6, 3.5, 3.65, { r: 0.03, ink: 0.025 });
    }
  }));
  if (has('roof')) {
    // 半透明棚顶：既能看出遮雨棚，俯视镜头下也看得见棚下的小动物
    const roof = new THREE.Mesh(
      new THREE.PlaneGeometry(9.4, 9.4),
      new THREE.MeshBasicMaterial({ color: 0xa9daf0, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide })
    );
    roof.rotation.x = -Math.PI / 2;
    roof.position.y = 3.35;
    g.add(roof);
    const rimMat = new THREE.MeshBasicMaterial({ color: 0x6aa9d4, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
    for (const [w, d, x, z] of [[9.4, 0.18, 0, -4.61], [9.4, 0.18, 0, 4.61], [0.18, 9.4, -4.61, 0], [0.18, 9.4, 4.61, 0]]) {
      const rim = new THREE.Mesh(new THREE.PlaneGeometry(w, d), rimMat);
      rim.rotation.x = -Math.PI / 2;
      rim.position.set(x, 3.36, z);
      g.add(rim);
    }
  }
  if (!openSides.s) {
    const sign = new THREE.Sprite(new THREE.SpriteMaterial({
      map: canvasTex(256, 128, (c) => {
        c.fillStyle = '#fff7df'; c.fillRect(4, 4, 248, 120);
        c.lineWidth = 10; c.strokeStyle = '#17161d'; c.strokeRect(4, 4, 248, 120);
        c.fillStyle = '#3f7a3a'; c.font = '900 44px "PingFang SC", "Microsoft YaHei", sans-serif';
        c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('阳光农场', 128, 66);
      }),
      transparent: true, depthTest: false,
    }));
    sign.scale.set(3.4, 1.7, 1);
    sign.position.set(0, 1.9, 4.55);
    sign.renderOrder = 8;
    g.add(sign);
  }
  g.add(farmAnimals(animals));
  return g;
}

/* ---------- 停车楼：三层，每层都看得到车；车用小照片，不放完整模型，学习机才跑得动 ---------- */
export const TOWER_AT = [-34, -12]; // 和网格里的 FACTORY_CELLS 对齐，在十字路口西北角
const FLOOR_H = 2.5;
// 屋顶大招牌“车车工厂”：微微向后仰，正对着小镇的镜头；左边是一个会笑的齿轮
function factorySign() {
  const g = new THREE.Group();
  g.add(model((b) => {
    [-3.6, 3.6].forEach((x) => b.box(0.34, 1.5, 0.34, 0x9a6a43, x, -1.5, -0.2, { r: 0.06, ink: 0.04 }));
    b.box(11.4, 2.7, 0.36, 0xe4573d, 0.3, 0, 0, { r: 0.18, ink: 0.07 });
    b.box(10.8, 2.12, 0.2, 0xfff0cf, 0.3, 0, 0.16, { r: 0.1, ink: 0.03, shade: 0 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      b.box(0.62, 0.62, 0.4, 0xffc53d, -5 + Math.cos(a) * 1.42, Math.sin(a) * 1.42, 0.3, { r: 0.1, rot: [0, 0, a], ink: 0.05 });
    }
    b.cyl('z', 1.4, 0.44, 0xffc53d, -5, 0, 0.32, { ink: 0.05, shade: 0 });
  }));
  const put = (map, w, h, x, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true }));
    m.position.set(x, 0, z);
    g.add(m);
  };
  put(canvasTex(1024, 256, (x) => {
    x.font = '900 212px "Yuanti SC", "PingFang SC", "Microsoft YaHei", sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.lineWidth = 30;
    x.strokeStyle = '#17161d';
    ['#ef5a4a', '#ffb52b', '#4a9be0', '#6cb84c'].forEach((c, i) => {
      const at = [140 + i * 248, 134];
      x.strokeText('车车工厂'[i], ...at);
      x.fillStyle = c;
      x.fillText('车车工厂'[i], ...at);
    });
  }), 8.7, 2.175, 1.25, 0.3);
  put(canvasTex(128, 128, (x) => {
    x.fillStyle = x.strokeStyle = '#17161d';
    x.lineWidth = 9;
    [40, 88].forEach((cx) => { x.beginPath(); x.ellipse(cx, 50, 9, 13, 0, 0, 7); x.fill(); });
    x.beginPath(); x.arc(64, 66, 26, 0.35, Math.PI - 0.35); x.stroke();
    x.fillStyle = '#f58f7c';
    [22, 106].forEach((cx) => { x.beginPath(); x.arc(cx, 74, 10, 0, 7); x.fill(); });
  }), 2.2, 2.2, -5, 0.56);
  g.position.set(0, 3 * FLOOR_H + 2.35, 1.7);
  g.rotation.x = -0.3;
  return g;
}
export function parkingTower() {
  const g = new THREE.Group();
  g.add(model((b) => {
    const wallC = 0xf7e3bd;
    for (let f = 0; f <= 3; f++) {
      const y = f * FLOOR_H + 0.15;
      b.box(12.6, 0.32, 6.4, f === 3 ? 0x7fb4e6 : 0xd8d4c8, 0, y, 0, { r: 0.06, ink: 0.05 });
      if (f === 3) continue;
      b.box(12, FLOOR_H, 0.25, wallC, 0, y + FLOOR_H / 2, -2.9, { r: 0.04, ink: 0.03 });
      [-1, 1].forEach((s) => b.box(0.45, FLOOR_H, 0.45, 0xef8f6b, s * 6, y + FLOOR_H / 2, 2.9, { r: 0.08, ink: 0.04 }));
      if (f) b.box(11.6, 0.4, 0.14, 0xfff6e0, 0, y + 0.34, 3.12, { r: 0.05, ink: 0.03 });
    }
    // 屋顶围栏、停车楼小牌子，和一条从地面通到二楼的坡道
    b.box(12.4, 0.5, 0.2, 0xfff6e0, 0, 3 * FLOOR_H + 0.5, 3.05, { r: 0.05, ink: 0.03 });
    [-1, 1].forEach((s) => b.box(0.2, 0.5, 6, 0xfff6e0, s * 6.15, 3 * FLOOR_H + 0.5, 0, { r: 0.05, ink: 0.03 }));
    b.box(4.4, 1.05, 0.2, 0x4a90d9, 3.6, 3 * FLOOR_H + 0.3, 3.24, { r: 0.18, ink: 0.05 });
    b.box(1.9, 0.24, 7, 0xb9b4a8, 7.4, FLOOR_H / 2 + 0.1, 0, { r: 0.04, rot: [Math.atan2(FLOOR_H, 6.4), 0, 0], ink: 0.04 });
  }));
  const label = (text, w, h, x, y, z, opt) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: textTex(text, opt), transparent: true }));
    m.position.set(x, y, z);
    g.add(m);
  };
  label('P 停车楼', 4.2, 1.05, 3.6, 3 * FLOOR_H + 0.3, 3.36, { size: 116, w: 640, h: 160, color: '#ffffff' });
  g.add(factorySign());
  // 看不见的大方块：小手点到楼的任何地方都算
  const hit = new THREE.Mesh(new THREE.BoxGeometry(14.5, 3 * FLOOR_H + 4, 7), new THREE.MeshBasicMaterial());
  hit.position.y = (3 * FLOOR_H + 4) / 2;
  hit.visible = false;
  g.add(hit);
  g.userData = { hit, slots: new THREE.Group() };
  g.add(g.userData.slots);
  g.position.set(TOWER_AT[0], 0, TOWER_AT[1]);
  g.scale.setScalar(0.88);
  return g;
}

let wrenchTex = null;
// 把车停进楼里：cars 是 [{ i, tex, stuck }]，跑不动的车头上挂一个扳手
export function fillTower(tower, cars) {
  const { slots } = tower.userData;
  slots.children.forEach((m) => { m.geometry.dispose(); m.material.dispose(); });
  slots.clear();
  wrenchTex ||= canvasTex(128, 128, (c) => {
    c.beginPath(); c.arc(64, 64, 56, 0, 7); c.fillStyle = '#ffd6d9'; c.fill(); c.lineWidth = 9; c.strokeStyle = '#d8434f'; c.stroke();
    c.font = '68px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('🔧', 64, 68);
  });
  const plane = (w, h, map, x, y, z, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
    m.position.set(x, y, z);
    m.userData.car = i;
    slots.add(m);
  };
  const per = Math.max(4, Math.ceil(cars.length / 3)); // 平均停在三层里
  cars.forEach(({ i, tex, stuck }, n) => {
    const x = (n % per - (per - 1) / 2) * (11 / per);
    const y = Math.floor(n / per) * FLOOR_H + 1.42;
    plane(3.3, 2.2, tex, x, y, 2.6, i);
    if (stuck) plane(1.25, 1.25, wrenchTex, x + 0.5, y + 0.5, 2.8, i);
  });
}

// 房前石子小径：只铺在自家格子里，从门口延到地边，居民沿它散步，不占马路
export function yardPath() {
  const g = new THREE.Group();
  const slab = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 3.0),
    new THREE.MeshBasicMaterial({ color: 0xe9d8b4, depthWrite: false })
  );
  slab.rotation.x = -Math.PI / 2;
  slab.position.set(-0.9, 0.016, 3.1);
  g.add(slab);
  const stones = model((b) => {
    for (let i = 0; i < 6; i++) {
      const x = -1.9 + (i % 2) * 2.0 + (i % 3) * 0.12;
      const z = 1.9 + Math.floor(i / 2) * 0.95;
      b.add(new THREE.SphereGeometry(0.18 + (i % 2) * 0.06, 8, 6).scale(1.2, 0.25, 1), 0xd7c298, { at: [x, 0.02, z], ink: 0.02, shade: 0 });
    }
  });
  g.add(stones);
  return g;
}
