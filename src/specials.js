// 每种车的专属场景：路上会遇到只有它最拿手的事
import * as THREE from 'three';
import { PAL, cyl, prof } from './kit.js';
import { model, flat, storyCard } from './road.js';

// kind: stop = 停下来点大按钮；river = 下水游过去；slalom = 花门弯道
// ahead: 道具离车头多远；turn: 掉头用车尾干活
export const SPECIALS = {
  dump: { kind: 'stop', prop: 'pit', ahead: 5, turn: true, label: '倒石头', prompt: '路上有个大坑！倒石头填平它！' },
  mixer: { kind: 'stop', prop: 'pit', ahead: 6, turn: true, label: '倒水泥', prompt: '路面破了个洞！倒水泥补好它！' },
  excavator: { kind: 'stop', prop: 'dirt', ahead: 2, label: '挖一挖', prompt: '土堆挡住路啦！快来挖一挖！' },
  loader: { kind: 'stop', prop: 'sandpile', ahead: 2, label: '铲起来', prompt: '好大一堆沙子！快把它铲走！' },
  dozer: { kind: 'stop', prop: 'rocks', ahead: 2.6, label: '用力推', prompt: '石头滚到路上啦！用力推开！' },
  crane: { kind: 'stop', prop: 'log', ahead: 4, label: '吊起来', prompt: '大木头倒在路上！把它吊起来！' },
  fire: { kind: 'stop', prop: 'cat', ahead: -0.4, label: '升云梯', prompt: '小猫下不来啦！升云梯救它！' },
  lowboy: { kind: 'stop', prop: 'cars', ahead: 7, label: '按喇叭', prompt: '大火箭来啦！请小车让一让！' },
  spmt: { kind: 'stop', prop: 'boulder', ahead: 5, label: '横着走', prompt: '大石头搬不动！我们横着走！' },
  amphibus: { kind: 'river', length: 150, prompt: '前面是大河！扑通，下水啦！' },
  car: { kind: 'slalom', length: 150, prompt: '花门弯弯路！左左右右钻过去！' },
};

const catModel = () => model((b) => {
  b.ball(0.55, PAL.orange, 0, 0.5, 0, { ink: 0.05 });
  b.ball(0.45, PAL.orange, -0.25, 1.2, 0, { ink: 0.05 });
  [-1, 1].forEach((s) => {
    b.add(cyl('y', 0.16, 0.02, 0.34, 8), PAL.orange, { at: [-0.25, 1.64, s * 0.26], ink: 0.035 });
    b.ball(0.08, PAL.black, -0.65, 1.28, s * 0.17, { ink: 0 });
  });
  b.ball(0.07, PAL.pink, -0.71, 1.12, 0, { ink: 0 });
  b.tube([[0.4, 0.4, 0], [0.9, 0.7, 0.1], [0.85, 1.3, 0.1]], 0.1, PAL.orange, { ink: 0.035 });
});

const heap = (color, n = 9) => model((b) => {
  b.ball(1.9, color, 0, 0.35, 0, { ink: 0.07 });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    b.ball(0.8 + (i % 3) * 0.2, color, Math.cos(a) * 1.3, 0.35, Math.sin(a) * 3.2, { ink: 0.06 });
  }
});

export function makeSpecialProp(type) {
  const g = new THREE.Group();
  const parts = [];
  const part = (m) => { parts.push(m); g.add(m); return m; };
  if (type === 'pit') {
    const hole = model((b) => {
      b.cyl('y', 2.5, 0.04, 0x3a2f2a, 0, 0.03, 0, { ink: 0.09, shade: 0 });
      b.cyl('y', 1.9, 0.04, 0x241d1a, 0, 0.05, 0, { ink: 0, shade: 0 });
    });
    g.add(hole);
    [[-0.9, -0.8], [0.7, 0.9], [0.4, -1.0]].forEach(([x, z], k) => {
      const m = part(model((b) => {
        for (let i = 0; i < 5; i++) b.add(new THREE.IcosahedronGeometry(0.55 + (i % 2) * 0.15, 0), i % 2 ? PAL.steel : 0xb98a5b, { at: [x + Math.cos(i * 1.9 + k) * 0.7, 0.12, z + Math.sin(i * 1.9 + k) * 0.7], rot: [i, k, 0] });
      }));
      m.visible = false;
    });
  } else if (type === 'dirt') g.add(heap(PAL.brown));
  else if (type === 'sandpile') g.add(heap(0xe6be6c));
  else if (type === 'rocks') {
    g.add(model((b) => {
      for (let i = 0; i < 12; i++) b.add(new THREE.IcosahedronGeometry(0.75 + (i % 3) * 0.25, 0), i % 2 ? PAL.steel : 0xb0a08c, { at: [Math.cos(i * 2.4) * 1.0, 0.55 + (i % 4 === 0 ? 0.9 : 0), (i - 5.5) * 0.65], rot: [i, i * 2, 0], ink: 0.05 });
    }));
  } else if (type === 'log') {
    part(model((b) => {
      b.cyl('z', 0.75, 9, PAL.brown, 0, 0.8, 0, { ink: 0.07 });
      [-1, 1].forEach((s) => b.cyl('z', 0.55, 0.1, 0xe2bd8a, 0, 0.8, s * 4.5, { ink: 0.03 }));
      b.cyl('z', 0.79, 0.35, PAL.red, 0, 0.8, 0, { ink: 0.03 });
    }));
  } else if (type === 'cat') {
    g.add(model((b) => {
      b.box(0.6, 8, 0.6, PAL.steel, 0, 4, -8, { ink: 0.07 });
      b.box(0.5, 0.6, 10, PAL.steel, 0, 8, -3.2, { ink: 0.07 });
      b.box(0.3, 1.5, 4, PAL.blue, 0, 7.9, -4.6, { ink: 0.06 });
    }));
    const c = part(catModel());
    c.position.y = 8.3;
  } else if (type === 'cars') {
    [[-1, PAL.teal], [0, PAL.yellow], [1, PAL.pink]].forEach(([l, color], i) => {
      const m = part(model((b) => {
        b.prof([[-1.7, 0.4], [-1.7, 1.1, 0.3], [1.7, 1.1, 0.3], [1.7, 0.4]], 1.9, color, 0, { bevel: 0.14 });
        b.prof([[-1.1, 1.0], [-0.8, 1.85, 0.3], [0.6, 1.85, 0.3], [1.0, 1.0]], 1.6, PAL.white, 0, { bevel: 0.12 });
        [-1, 1].forEach((s) => {
          [-1.05, 1.05].forEach((x) => b.cyl('z', 0.42, 0.3, PAL.tire, x, 0.42, s * 0.9, { ink: 0.03 }));
          b.box(0.08, 0.2, 0.4, PAL.red, -1.76, 0.85, s * 0.6, { ink: 0.02 });
        });
      }));
      m.position.set(i % 2 ? 2.5 : 0, 0, l * 4.2);
    });
  } else if (type === 'boulder') {
    g.add(model((b) => {
      b.add(new THREE.IcosahedronGeometry(2.0, 1), 0x9aa1ad, { at: [0, 1.4, 0], ink: 0.09 });
      b.add(new THREE.IcosahedronGeometry(1.0, 0), 0x868e9c, { at: [-0.6, 0.6, 1.5], ink: 0.06 });
    }));
  } else if (type === 'gate') {
    g.add(model((b) => {
      const pts = Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI; return [0, 0.4 + Math.sin(a) * 4.2, Math.cos(a) * 2.2]; });
      b.tube(pts, 0.14, PAL.green, { ink: 0.05 });
      pts.forEach((p, i) => b.ball(0.34, [PAL.pink, PAL.yellow, PAL.white, PAL.orange][i % 4], ...p, { ink: 0.04, shade: 0 }));
    }));
  }
  g.userData.parts = parts;
  return g;
}

export const WATER_Y = 0.2;
export function makeRiver(length) {
  const g = new THREE.Group();
  const strip = (w, color, x, y) => { const m = flat(w, 420, color, y); m.position.x = x; g.add(m); return m; };
  strip(9, 0xe8d19a, -3, 0.012);
  strip(9, 0xe8d19a, length + 3, 0.012);
  const water = strip(length, 0x4fb3e0, length / 2, WATER_Y);
  // 水面要写深度，车身下半截才会真的泡在水里
  water.material = new THREE.MeshBasicMaterial({ color: 0x4fb3e0 });
  water.renderOrder = 0;
  strip(1.2, 0xffffff, 0.4, WATER_Y + 0.02);
  strip(1.2, 0xffffff, length - 0.4, WATER_Y + 0.02);
  // 波纹
  const waves = new THREE.Group();
  const geo = new THREE.PlaneGeometry(0.22, 2.6).rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ color: 0xc4ebfb });
  for (let i = 0; i < 90; i++) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(3 + ((i * 37) % (length - 6)), WATER_Y + 0.015, ((i * 53) % 70) - 35);
    waves.add(m);
  }
  g.add(waves);
  // 小鸭子、荷叶和芦苇都在航道两边，不挡路
  const duck = model((b) => {
    b.ball(0.7, PAL.yellow, 0, 0.45, 0, { ink: 0.05 });
    b.ball(0.45, PAL.yellow, 0.5, 1.2, 0, { ink: 0.05 });
    b.box(0.35, 0.14, 0.3, PAL.orange, 1.0, 1.15, 0, { r: 0.05, ink: 0.03 });
    [-1, 1].forEach((s) => b.ball(0.07, PAL.black, 0.82, 1.35, s * 0.2, { ink: 0 }));
  });
  const lily = model((b) => {
    b.cyl('y', 1.1, 0.08, PAL.green, 0, 0.05, 0, { ink: 0.05 });
    b.ball(0.32, PAL.pink, 0.2, 0.3, 0.1, { ink: 0.04 });
  });
  const reed = model((b) => {
    for (let i = 0; i < 5; i++) { b.cyl('y', 0.06, 2.4, PAL.green, (i % 3) * 0.35, 1.2, i * 0.3, { ink: 0.025 }); b.cyl('y', 0.14, 0.6, PAL.brown, (i % 3) * 0.35, 2.4, i * 0.3, { ink: 0.03 }); }
  });
  const ducks = [];
  for (let i = 0; i < 14; i++) {
    const s = i % 2 ? 1 : -1;
    const m = [duck, lily, reed][i % 3].clone();
    m.position.set(8 + (i / 14) * (length - 14), WATER_Y, s * (9 + (i % 4) * 2.2));
    if (i % 3 === 0) ducks.push(m);
    g.add(m);
  }
  g.userData = { waves, ducks };
  return g;
}

/* ---------- 沿途地标和小动物，让每一段路都有新东西看 ---------- */
const animal = (body, head, spots) => model((b) => {
  b.box(1.9, 1.05, 0.95, body, 0, 1.25, 0, { r: 0.4, ink: 0.06 });
  b.ball(0.5, head, 1.15, 1.85, 0, { ink: 0.05 });
  [-1, 1].forEach((s) => {
    [-0.6, 0.6].forEach((x) => b.cyl('y', 0.13, 0.9, PAL.dark, x, 0.45, s * 0.28, { ink: 0.035 }));
    b.ball(0.07, PAL.black, 1.55, 1.98, s * 0.2, { ink: 0 });
    b.ball(0.17, head, 1.0, 2.35, s * 0.35, { ink: 0.035 });
    if (spots) b.ball(0.3, spots, -0.3, 1.45, s * 0.36, { ink: 0 });
  });
});
const LAND = {
  south: () => [
    model((b) => { // 小蛮腰一样的高塔
      b.add(cyl('y', 2.4, 1.1, 11), 0xf08aa0, { at: [0, 5.5, 0], ink: 0.12 });
      b.add(cyl('y', 1.1, 1.9, 9), 0x9560b5, { at: [0, 15.5, 0], ink: 0.12 });
      b.cyl('y', 0.2, 6, PAL.white, 0, 23, 0, { ink: 0.07 });
    }),
    model((b) => { // 骑楼
      for (let i = 0; i < 3; i++) {
        b.box(4, 7 + (i % 2), 4.2, [PAL.cream, 0xf6c9a8, 0xbfe0d8][i], 0, 4 + (i % 2) / 2, (i - 1) * 4.3, { ink: 0.1 });
        for (let j = 0; j < 2; j++) b.box(4.2, 1.3, 1.3, 0x7fc4dc, 0, 4.2 + j * 2.1, (i - 1) * 4.3, { ink: 0.05 });
      }
    }),
    animal(PAL.white, PAL.white, PAL.dark),
  ],
  north: () => [
    model((b) => { // 宝塔
      for (let i = 0; i < 5; i++) {
        const k = 1 - i * 0.14;
        b.box(4 * k, 2.1, 4 * k, PAL.cream, 0, 1.2 + i * 2.7, 0, { ink: 0.08 });
        b.add(cyl('y', 3.6 * k, 2.0 * k, 0.8, 8), PAL.red, { at: [0, 2.6 + i * 2.7, 0], ink: 0.09 });
      }
      b.ball(0.5, PAL.yellow, 0, 14.4, 0, { ink: 0.06 });
    }),
    model((b) => { // 向日葵
      for (let i = 0; i < 8; i++) {
        const [x, z] = [(i % 4) * 1.7 - 2.5, (i >> 2) * 2 - 1];
        b.cyl('y', 0.12, 2.8, PAL.green, x, 1.4, z, { ink: 0.04 });
        b.cyl('x', 0.85, 0.2, PAL.yellow, x, 3, z, { ink: 0.05 });
        b.cyl('x', 0.42, 0.28, PAL.brown, x, 3, z, { ink: 0.03 });
      }
    }),
    animal(PAL.brown, 0xb98a5b, null),
  ],
  snow: () => [
    model((b) => { // 冰雪城堡
      b.box(5, 5, 6, 0xbfe6f7, 0, 2.5, 0, { ink: 0.1 });
      [-1, 1].forEach((s) => { b.cyl('y', 1.4, 8, 0xd8f1fb, 0, 4, s * 3.6, { ink: 0.1 }); b.add(cyl('y', 1.8, 0.05, 3), 0x7fb8e6, { at: [0, 9.5, s * 3.6], ink: 0.09 }); });
    }),
    model((b) => { // 小木屋
      b.box(5, 3, 6, PAL.brown, 0, 1.5, 0, { ink: 0.1 });
      b.add(prof([[-3.4, 2.8], [0, 5.6], [3.4, 2.8]], 7), PAL.white, { ink: 0.1 });
      b.box(0.9, 2.4, 0.9, PAL.red, 1.2, 5.2, 1.8, { ink: 0.07 });
      [-1.6, 1.6].forEach((z) => b.box(5.2, 1, 1, 0xffd75e, 0, 1.7, z, { ink: 0.05, shade: 0 }));
    }),
    animal(0xb98a5b, 0xc99a68, PAL.white),
  ],
};

export function addLandmarks(scene, type, goal, edge, avoid, storybook = false) {
  // 冒险模式：三套沿途地标与小动物全部统一为手绘水彩卡片，按真实宽高比排版不变形
  const kinds = storybook ? {
    south: [storyCard('landmark', 26), storyCard('arcade', 9.5), storyCard('cow', 2.5)],
    north: [storyCard('pagoda', 15), storyCard('sunflower', 3.6), storyCard('pony', 2.6)],
    snow: [storyCard('castle', 12.5), storyCard('snowHouse', 7.2), storyCard('deer', 2.7)],
  }[type] : LAND[type]();
  const out = [];
  for (let i = 0, x = 50; x < goal; i++, x += 52) {
    if (avoid(x)) continue;
    const kind = i % 3;
    const s = i % 2 ? 1 : -1;
    const n = kind === 2 ? 3 : 1;
    for (let k = 0; k < n; k++) {
      const m = kinds[kind].clone();
      m.position.set(x + k * 3.4, 0, s * (edge + (kind === 0 ? 27 : kind === 1 ? 11 : 4.5 + k * 1.4)));
      if (kind === 2) m.rotation.y = storybook ? (k % 2 ? Math.PI : 0) : s * (0.6 + k * 0.5);
      scene.add(m);
      out.push(m);
    }
  }
  return out;
}
