// 水果大收集的场地和道具：草地、护栏、小拖斗、小货车
import * as THREE from 'three';
import { Builder, PAL, cyl, canvasTex } from './kit.js';
import { model } from './road.js';
import { FRUIT_COLOR, makeFruit } from './fruit3d.js';

export const FIELD = { wide: [17, 10.5], tall: [8.5, 14.5] }; // 场地半长、半宽：横屏、竖屏

// 摆一个水果：微微后仰，俯视时也能看清正面；size 是高度
export function placeFruit(id, size) {
  const g = new THREE.Group();
  const m = makeFruit(id);
  m.rotation.x = -LEAN;
  m.scale.setScalar(size / 2);
  m.position.set(0, Math.sin(LEAN) * size * 0.3, Math.sin(LEAN) * size * 0.3);
  g.add(m);
  return g;
}
const LEAN = 0.45;

const wheels = (b, xs, r, z) => xs.forEach((x) => [-1, 1].forEach((s) => {
  b.cyl('z', r, 0.28, PAL.tire, x, r, s * z, { ink: 0.05, seg: 18 });
  b.cyl('z', r * 0.5, 0.32, PAL.cream, x, r, s * z, { ink: 0.02, seg: 14 });
}));

// 小拖斗：车头方向是 +x，原点在车身中间
export function makeTrailer(id) {
  const c = FRUIT_COLOR[id];
  return model((b) => {
    wheels(b, [0], 0.4, 0.85);
    b.box(1.8, 0.2, 1.5, PAL.cream, 0, 0.5, 0, { ink: 0.05 });
    [-1, 1].forEach((s) => b.box(1.95, 0.6, 0.18, c, 0, 0.85, s * 0.76, { r: 0.09, ink: 0.06 }));
    [-1, 1].forEach((s) => b.box(0.18, 0.6, 1.5, c, s * 0.9, 0.85, 0, { r: 0.09, ink: 0.06 }));
    b.box(0.9, 0.12, 0.14, PAL.dark, 1.35, 0.5, 0, { r: 0.05, ink: 0.04 });
    b.ball(0.16, PAL.yellow, 1.8, 0.5, 0, { ink: 0.04 });
  });
}

const BED = 1.04; // 车斗里每个水果占多长
export const truckSpot = (i) => [0.28 - i * BED, 0.92, i % 2 ? 0.34 : -0.34];
// 小货车：三个水果的颜色就是车斗的三道条纹，同色就是纯色
export function makeMiniTruck(ids) {
  const cs = ids.map((id) => FRUIT_COLOR[id]);
  return model((b) => {
    wheels(b, [-1.45, 1.35], 0.5, 1.05);
    b.box(4.7, 0.26, 1.7, PAL.dark, -0.2, 0.62, 0, { ink: 0.05 });
    // 圆圆的车头
    b.box(1.25, 1.15, 1.95, cs[0], 1.5, 1.3, 0, { r: 0.3, ink: 0.07 });
    b.box(0.95, 0.5, 1.7, 0xbfe9f7, 1.5, 1.95, 0, { r: 0.2, ink: 0.06, shade: 0 });
    b.box(0.72, 0.2, 1.4, cs[0], 1.5, 2.25, 0, { r: 0.1, ink: 0.06 });
    [-1, 1].forEach((s) => b.ball(0.2, PAL.lamp, 2.13, 1.15, s * 0.6, { ink: 0.04, shade: 0 }));
    // 条纹车斗
    cs.forEach((c, i) => {
      const x = 0.28 - i * BED;
      b.box(BED, 0.16, 1.9, PAL.cream, x, 0.84, 0, { r: 0.02, ink: 0 });
      [-1, 1].forEach((s) => b.box(BED + 0.01, 0.85, 0.2, c, x, 1.2, s * 1.02, { r: 0.04, ink: 0.06 }));
    });
    b.box(0.2, 0.85, 2.2, cs[2], -2.33, 1.2, 0, { r: 0.08, ink: 0.06 });
    b.box(0.2, 0.85, 2.2, cs[0], 0.8, 1.2, 0, { r: 0.08, ink: 0.06 });
    b.box(0.7, 0.12, 0.14, PAL.dark, 2.45, 0.6, 0, { r: 0.05, ink: 0.04 });
  });
}

export function buildField([X, Z] = FIELD.wide) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9fd873);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xdfe6ff, 1.7));
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.3);
  sun.position.set(-9, 26, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 18, bottom: -18, near: 1, far: 60 });
  scene.add(sun);

  // 深浅相间的软草地
  const tex = canvasTex(1024, 640, (c, w, h) => {
    const n = Math.round(X / 1.7);
    const m = Math.round(Z / 1.7);
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      c.fillStyle = (i + j) % 2 ? '#c6ec92' : '#b8e383';
      c.fillRect((i * w) / n, (j * h) / m, w / n + 1, h / m + 1);
    }
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(X * 2, Z * 2), new THREE.MeshBasicMaterial({ map: tex }));
  ground.rotation.x = -Math.PI / 2;
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(70, 50), new THREE.ShadowMaterial({ color: 0x24421a, opacity: 0.28, depthWrite: false }));
  shade.rotation.x = -Math.PI / 2;
  shade.position.y = 0.01;
  shade.receiveShadow = true;
  scene.add(ground, shade);

  // 圆头木护栏：白色和彩色相间
  const colors = [PAL.white, 0xff8f8f, PAL.white, 0xffd45c, PAL.white, 0x7cc8f2];
  scene.add(model((b) => {
    let k = 0;
    const nx = Math.round(X * 1.42);
    const nz = Math.round(Z * 1.42);
    const post = (x, z) => {
      b.cyl('y', 0.32, 1.1, colors[k++ % 6], x, 0.55, z, { ink: 0.06, seg: 14 });
      b.ball(0.34, colors[(k - 1) % 6], x, 1.15, z, { ink: 0.06 });
    };
    [-1, 1].forEach((s) => {
      b.box(X * 2 + 0.8, 0.26, 0.2, PAL.cream, 0, 0.72, s * (Z + 0.4), { ink: 0.05 });
      b.box(0.2, 0.26, Z * 2 + 0.8, PAL.cream, s * (X + 0.4), 0.72, 0, { ink: 0.05 });
      for (let i = 0; i <= nx; i++) post(-X - 0.4 + (i * (X * 2 + 0.8)) / nx, s * (Z + 0.4));
      for (let i = 1; i < nz; i++) post(s * (X + 0.4), -Z - 0.4 + (i * (Z * 2 + 0.8)) / nz);
    });
  }));
  // 护栏外的圆树、灌木和小花
  scene.add(model((b) => {
    const tree = (x, z, r) => {
      b.cyl('y', 0.28, 1.6, PAL.brown, x, 0.8, z, { ink: 0.05 });
      b.ball(r, 0x5cb85a, x, 1.6 + r * 0.7, z, { ink: 0.07 });
      b.ball(r * 0.65, 0x7fd06b, x + r * 0.35, 1.9 + r * 1.25, z + 0.2, { ink: 0.05 });
    };
    const bush = (x, z) => { b.ball(0.9, 0x6cc463, x, 0.45, z, { ink: 0.06 }); b.ball(0.65, 0x86d973, x + 0.9, 0.35, z + 0.2, { ink: 0.06 }); };
    const flower = (x, z, c) => { b.ball(0.24, c, x, 0.3, z, { ink: 0.04, shade: 0 }); b.ball(0.11, PAL.white, x, 0.52, z, { ink: 0, shade: 0 }); };
    [-19, -13.5, -7, 6.5, 13, 19.5].forEach((x, i) => tree(x, -Z - 3.2 - (i % 2) * 0.8, 1.5 + (i % 3) * 0.2));
    [-10, -2, 2.5, 10, 16].forEach((x) => bush(x, -Z - 2.3));
    [-1, 1].forEach((s) => { tree(s * (X + 3.2), -4, 1.5); bush(s * (X + 2.4), 1.5); tree(s * (X + 3), 7, 1.3); });
    [-15, -9, -3, 4, 10, 15].forEach((x, i) => { flower(x, Z + 1.7, [0xff8fa8, 0xffd45c, 0xffffff][i % 3]); flower(x + 0.8, Z + 2.1, [0xb58be0, 0xff8fa8, 0xffd45c][i % 3]); });
  }));
  return { scene, sun };
}
