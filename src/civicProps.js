// 8 栋小镇设施：警察局、超市、银行、消防站、诊所、邮局、图书馆、咖啡馆
// 参照绘本贴纸参考图，按墙 / 门面 / 细节 / 屋顶四块拼装，沿用盖房子的工程车接力流程
import * as THREE from 'three';
import { model } from './road.js';
import { canvasTex, textTex, prof, PAL } from './kit.js';

const INK = '#17161d';
const GLASS = 0x9fd0e6;
const CREAM = 0xfff6e0;
const badgeCache = new Map();

// 圆形徽章画片：警徽、购物车、金币、火焰、红十字、信封、书本、咖啡杯
function badgeTex(kind, bg) {
  const ck = `${kind}|${bg}`;
  if (badgeCache.has(ck)) return badgeCache.get(ck);
  const fill = '#' + new THREE.Color(bg).getHexString();
  const tex = canvasTex(256, 256, (c) => {
    c.beginPath(); c.arc(128, 128, 112, 0, 7);
    c.fillStyle = fill; c.fill();
    c.lineWidth = 13; c.strokeStyle = INK; c.stroke();
    c.save(); c.translate(128, 128);
    c.lineWidth = 10; c.strokeStyle = INK; c.fillStyle = CREAM;
    c.lineCap = 'round'; c.lineJoin = 'round';
    if (kind === 'shield') {
      c.beginPath(); c.moveTo(0, -74); c.lineTo(62, -48); c.lineTo(52, 28);
      c.quadraticCurveTo(0, 86, 0, 86); c.quadraticCurveTo(0, 86, -52, 28);
      c.lineTo(-62, -48); c.closePath(); c.fillStyle = '#ffd24c'; c.fill(); c.stroke();
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 12 : 27;
        c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r - 6);
      }
      c.closePath(); c.fillStyle = '#3d7fd0'; c.fill(); c.lineWidth = 5; c.stroke();
    } else if (kind === 'cart') {
      c.beginPath(); c.moveTo(-68, -46); c.lineTo(-46, -46); c.lineTo(-28, 26); c.lineTo(58, 26); c.lineTo(74, -22); c.lineTo(-36, -22); c.stroke();
      c.fillStyle = '#e4695f'; c.beginPath(); c.arc(-22, 54, 13, 0, 7); c.arc(48, 54, 13, 0, 7); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(-4, -6); c.lineTo(14, -6); c.moveTo(5, -15); c.lineTo(5, 3); c.stroke();
    } else if (kind === 'coin') {
      c.beginPath(); c.arc(0, 0, 62, 0, 7); c.fillStyle = '#ffd24c'; c.fill(); c.stroke();
      c.font = '900 94px "Arial Black", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#c8861e'; c.fillText('$', 0, 6);
    } else if (kind === 'flame') {
      c.beginPath(); c.moveTo(0, -78); c.quadraticCurveTo(52, -30, 46, 18);
      c.quadraticCurveTo(62, 62, 0, 74); c.quadraticCurveTo(-62, 62, -46, 18);
      c.quadraticCurveTo(-52, -20, -12, -48); c.quadraticCurveTo(-10, -16, 12, -12);
      c.quadraticCurveTo(18, -50, 0, -78); c.closePath(); c.fillStyle = '#ffd24c'; c.fill(); c.stroke();
      c.beginPath(); c.moveTo(0, -10); c.quadraticCurveTo(24, 22, 0, 54); c.quadraticCurveTo(-24, 22, 0, -10); c.closePath();
      c.fillStyle = '#ef5a4a'; c.fill(); c.stroke();
    } else if (kind === 'cross') {
      c.fillStyle = '#ef5a4a'; c.fillRect(-22, -64, 44, 128); c.fillRect(-64, -22, 128, 44);
      c.strokeRect(-22, -64, 44, 128); c.strokeRect(-64, -22, 128, 44);
    } else if (kind === 'mail') {
      c.fillStyle = CREAM; c.fillRect(-66, -44, 132, 88); c.strokeRect(-66, -44, 132, 88);
      c.beginPath(); c.moveTo(-60, -38); c.lineTo(0, 14); c.lineTo(60, -38); c.stroke();
    } else if (kind === 'book') {
      c.beginPath(); c.moveTo(0, -38); c.quadraticCurveTo(-34, -58, -68, -44); c.lineTo(-68, 48);
      c.quadraticCurveTo(-34, 34, 0, 56); c.quadraticCurveTo(34, 34, 68, 48); c.lineTo(68, -44);
      c.quadraticCurveTo(34, -58, 0, -38); c.closePath(); c.fillStyle = CREAM; c.fill(); c.stroke();
      c.beginPath(); c.moveTo(0, -38); c.lineTo(0, 56); c.stroke();
      c.lineWidth = 6;
      [-46, -26].forEach((y) => { c.beginPath(); c.moveTo(-54, y); c.lineTo(-12, y + 6); c.moveTo(12, y + 6); c.lineTo(54, y); c.stroke(); });
    } else if (kind === 'cup') {
      c.beginPath(); c.moveTo(-52, -12); c.lineTo(42, -12); c.lineTo(32, 52); c.lineTo(-42, 52); c.closePath();
      c.fillStyle = CREAM; c.fill(); c.stroke();
      c.beginPath(); c.arc(46, 10, 22, -Math.PI / 2, Math.PI / 2); c.stroke();
      c.beginPath(); c.moveTo(-24, -36); c.quadraticCurveTo(-12, -52, -24, -66); c.moveTo(6, -36); c.quadraticCurveTo(18, -52, 6, -66); c.stroke();
    }
    c.restore();
  });
  badgeCache.set(ck, tex);
  return tex;
}
const badge = (kind, bg, r = 0.72) => new THREE.Mesh(
  new THREE.PlaneGeometry(r * 2, r * 2),
  new THREE.MeshBasicMaterial({ map: badgeTex(kind, bg), transparent: true }),
);

// 条纹雨棚：一块一块斜着排开，像参考图里的红白/蓝白波浪边
const awning = (w, c1, c2, y, z, n = 8) => model((b) => {
  const sw = w / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (i + 0.5) * sw;
    b.box(sw + 0.02, 0.16, 1.18, i % 2 ? c1 : c2, x, y, z, { r: 0.05, rot: [0.4, 0, 0], ink: 0.02 });
  }
  b.box(w + 0.12, 0.18, 0.16, 0x8d6240, 0, y + 0.32, z - 0.48, { r: 0.05, ink: 0.03 });
});

// 通用方窗 / 拱窗（正面朝 +z）
function windowAt(x, y, z, trim, { w = 1.18, h = 1.32, arch = false } = {}) {
  return model((b) => {
    b.box(w + 0.22, h + 0.22, 0.16, trim, x, y, z, { r: 0.05, ink: 0.04 });
    b.box(w, h, 0.13, GLASS, x, y, z + 0.06, { r: 0.03, ink: 0.02, shade: 0 });
    if (arch) {
      b.add(new THREE.CylinderGeometry(w / 2 + 0.11, w / 2 + 0.11, 0.18, 20, 1, false, -Math.PI / 2, Math.PI), trim, { at: [x, y + h / 2, z], rot: [-Math.PI / 2, 0, 0], ink: 0.04 });
      b.add(new THREE.CylinderGeometry(w / 2, w / 2, 0.14, 20, 1, false, -Math.PI / 2, Math.PI), GLASS, { at: [x, y + h / 2, z + 0.06], rot: [-Math.PI / 2, 0, 0], ink: 0.02, shade: 0 });
    }
    b.box(0.08, h, 0.05, trim, x, y, z + 0.15, { r: 0.01, ink: 0 });
    b.box(w, 0.08, 0.05, trim, x, y, z + 0.15, { r: 0.01, ink: 0 });
    b.box(w + 0.36, 0.16, 0.36, trim, x, y - h / 2 - 0.16, z + 0.1, { r: 0.04, ink: 0.03 });
  });
}
// 通用门
function doorAt(x, y, z, color, trim, w = 1.42, h = 2.15, arch = false) {
  return model((b) => {
    b.box(w + 0.28, h + 0.18, 0.18, trim, x, y, z, { r: 0.06, ink: 0.04 });
    b.box(w, h, 0.15, color, x, y - 0.04, z + 0.06, { r: 0.05, ink: 0.03 });
    if (arch) b.add(new THREE.CylinderGeometry(w / 2 + 0.14, w / 2 + 0.14, 0.18, 20, 1, false, -Math.PI / 2, Math.PI), trim, { at: [x, y + h / 2, z], rot: [-Math.PI / 2, 0, 0], ink: 0.04 });
    b.box(0.06, h - 0.3, 0.05, trim, x, y - 0.08, z + 0.15, { r: 0.01, ink: 0 });
    b.ball(0.09, PAL.yellow, x + w * 0.28, y - 0.08, z + 0.18, { ink: 0.02, shade: 0 });
  });
}
const steps = (w, z, n = 3) => model((b) => {
  for (let i = 0; i < n; i++) b.box(w + i * 0.5, 0.2, 0.42, 0xd8d4c8, 0, 0.1 + i * 0.18, z + i * 0.38, { r: 0.04, ink: 0.03 });
});
const pillar = (x, y, z, h, color = CREAM) => model((b) => {
  b.box(0.62, 0.22, 0.62, 0xe4d7bd, x, y + 0.11, z, { r: 0.04, ink: 0.03 });
  b.cyl('y', 0.24, h - 0.44, color, x, y + h / 2, z, { seg: 18, ink: 0.03 });
  b.box(0.68, 0.22, 0.68, 0xe4d7bd, x, y + h - 0.11, z, { r: 0.04, ink: 0.03 });
});
const lamp = (x, y, z) => model((b) => {
  b.box(0.26, 0.24, 0.26, 0x8d6240, x, y + 0.12, z, { r: 0.04, ink: 0.03 });
  b.cyl('y', 0.07, 1.2, 0x8d6240, x, y + 0.72, z, { ink: 0.03 });
  b.ball(0.24, 0xffe38a, x, y + 1.42, z, { ink: 0.03, shade: 0 });
});

// 每栋楼：主体墙、门面、细节、屋顶、门前小道具
// 部件内部坐标以房子中心为原点，y=0 是地面；piecesOf/roofPiece 统一把它们放在 [0, SLAB, 0]
export const CIVIC = {
  police: {
    name: '警察局', w: 7.6, h: 3.4, d: 4.4, wallColor: 0xfdfaf2, trim: 0x4a90d9, door: 0x2f6fb8, roofColor: 'blue', animal: 'deer', badge: 'shield', badgeBg: 0x4a90d9,
    wall: (wc) => model((b) => {
      b.box(7.6, 3.4, 4.4, wc, 0, 1.7, 0, { r: 0.08, ink: 0.05 });
      b.box(7.8, 0.55, 4.6, 0x4a90d9, 0, 0.28, 0, { r: 0.04, ink: 0.03 });
      b.box(7.8, 0.2, 4.6, CREAM, 0, 3.25, 0, { r: 0.04, ink: 0.03 });
      b.box(2.8, 1.2, 0.24, CREAM, 0, 3.65, 2.12, { r: 0.06, ink: 0.04 });
    }),
    front: (wc) => {
      const g = new THREE.Group();
      g.add(doorAt(0, 1.12, 2.26, 0x2f6fb8, 0x4a90d9, 1.42, 2.15));
      g.add(awning(3.0, 0x4a90d9, CREAM, 2.42, 2.7, 6));
      const e = badge('shield', 0x4a90d9, 0.62); e.position.set(0, 3.72, 2.62); g.add(e);
      return g;
    },
    detail: (wc) => {
      const g = new THREE.Group();
      g.add(windowAt(-2.55, 2.02, 2.26, 0x4a90d9, { arch: true, w: 1.14, h: 1.35 }));
      g.add(windowAt(2.55, 2.02, 2.26, 0x4a90d9, { arch: true, w: 1.14, h: 1.35 }));
      g.add(steps(2.4, 2.3, 3));
      g.add(lamp(-3.35, 0.2, 2.5), lamp(3.35, 0.2, 2.5));
      return g;
    },
    roof: (wc, rc) => {
      const g = model((b) => {
        const x = 4.25;
        b.add(prof([[-x, 0, 0.12], [0, 1.45, 0.2], [x, 0, 0.12]], 4.9), rc, { ink: 0.05 });
        b.box(2.35, 1.25, 0.22, CREAM, 0, 0.85, 2.32, { r: 0.08, ink: 0.04 });
        b.add(prof([[-1.5, 0.4, 0.08], [0, 1.85, 0.12], [1.5, 0.4, 0.08]], 0.3), 0x4a90d9, { at: [0, 0, 2.4], ink: 0.04 });
        [-3.3, 3.3].forEach((x0) => b.ball(0.22, 0x4a90d9, x0, 0.65, 2.3, { ink: 0.03 }));
      });
      return g;
    },
    props: () => model((b) => {
      // 门口的小警车
      b.box(2.1, 0.68, 1.15, 0xfdfaf2, -4.6, 0.55, 3.2, { r: 0.16, ink: 0.04 });
      b.box(1.1, 0.62, 1.02, 0x4a90d9, -4.8, 1.12, 3.2, { r: 0.14, ink: 0.04 });
      b.box(0.9, 0.34, 0.96, GLASS, -4.78, 1.16, 3.2, { r: 0.08, ink: 0.02, shade: 0 });
      [-5.2, -4.0].forEach((x) => [-0.55, 0.55].forEach((dz) => b.cyl('z', 0.28, 0.16, 0x3c3c44, x, 0.28, 3.2 + dz, { ink: 0.03 })));
      b.box(0.36, 0.18, 0.24, 0xef5a4a, -4.8, 1.53, 3.2, { r: 0.06, ink: 0.02 });
    }),
  },

  market: {
    name: '超市', w: 7.6, h: 3.2, d: 4.4, wallColor: 0xf7e3bd, trim: 0xd59a5b, door: 0x8fc1d6, roofColor: 'red', animal: 'pony', badge: 'cart', badgeBg: 0xfff0cf,
    wall: (wc) => model((b) => {
      b.box(7.6, 3.2, 4.4, wc, 0, 1.6, 0, { r: 0.08, ink: 0.05 });
      b.box(7.8, 0.28, 4.6, 0xfff0cf, 0, 3.15, 0, { r: 0.04, ink: 0.03 });
      b.box(7.8, 0.22, 4.6, 0xd59a5b, 0, 0.12, 0, { r: 0.04, ink: 0.03 });
    }),
    front: () => {
      const g = new THREE.Group();
      g.add(doorAt(0, 1.05, 2.26, GLASS, 0xd59a5b, 1.65, 2.1));
      const e = badge('cart', 0xfff0cf, 0.64); e.position.set(0, 3.62, 2.48); g.add(e);
      return g;
    },
    detail: () => {
      const g = new THREE.Group();
      g.add(awning(7.4, 0xe4695f, CREAM, 2.72, 2.78, 10));
      g.add(windowAt(-2.35, 1.45, 2.26, 0xd59a5b, { w: 1.6, h: 1.5 }));
      g.add(windowAt(2.35, 1.45, 2.26, 0xd59a5b, { w: 1.6, h: 1.5 }));
      return g;
    },
    roof: (wc, rc) => {
      const g = model((b) => {
        const x = 4.1;
        b.add(prof([[-x, 0, 0.12], [0, 1.35, 0.2], [x, 0, 0.12]], 4.8), rc, { ink: 0.05 });
      });
      return g;
    },
    props: () => model((b) => {
      // 门口的水果箱和购物车
      b.box(1.25, 0.85, 0.9, 0xc69463, -3.7, 0.42, 3.35, { r: 0.06, ink: 0.04 });
      [[-4.0, 0.95, 0xf28b82], [-3.6, 1.0, 0xffb52b], [-3.2, 0.96, 0x7bc8a4]].forEach(([x, y, c]) => b.ball(0.28, c, x, y, 3.35, { ink: 0.03 }));
      b.box(1.1, 0.15, 0.75, 0x7f8c96, 3.7, 0.95, 3.45, { r: 0.04, ink: 0.03 });
      b.box(1.05, 0.62, 0.08, 0x9aa7b0, 3.7, 1.28, 3.1, { r: 0.03, ink: 0.03 });
      b.cyl('y', 0.05, 1.0, 0x7f8c96, 3.2, 0.5, 3.8, { ink: 0.02 });
      b.cyl('y', 0.05, 1.0, 0x7f8c96, 4.2, 0.5, 3.8, { ink: 0.02 });
      [-0.4, 0.4].forEach((o) => b.cyl('z', 0.16, 0.1, 0x3c3c44, 3.7 + o, 0.16, 3.8, { ink: 0.03 }));
    }),
  },

  bank: {
    name: '银行', w: 7.8, h: 3.4, d: 4.6, wallColor: 0xf3e4c8, trim: 0xe4d7bd, door: 0x9c6b40, roofColor: 'yellow', animal: 'cow', badge: 'coin', badgeBg: 0xfff0cf,
    wall: (wc) => model((b) => {
      b.box(7.8, 3.4, 4.6, wc, 0, 1.7, 0, { r: 0.08, ink: 0.05 });
      b.box(8.1, 0.42, 4.9, 0xd8d4c8, 0, 0.21, 0, { r: 0.04, ink: 0.03 });
      // 三角山花
      b.add(prof([[-3.6, 0, 0.1], [0, 1.65, 0.12], [3.6, 0, 0.1]], 0.5), wc, { at: [0, 3.4, 2.05], ink: 0.05 });
    }),
    front: () => {
      const g = new THREE.Group();
      g.add(doorAt(0, 1.2, 2.38, 0x9c6b40, 0xe4d7bd, 1.5, 2.25, true));
      const e = badge('coin', 0xfff0cf, 0.66); e.position.set(0, 4.05, 2.48); g.add(e);
      return g;
    },
    detail: () => {
      const g = new THREE.Group();
      [-2.9, -1.65, 1.65, 2.9].forEach((x) => g.add(pillar(x, 0.42, 2.42, 2.9)));
      g.add(windowAt(-2.25, 1.95, 2.36, 0xe4d7bd, { arch: true, w: 0.82, h: 1.25 }));
      g.add(windowAt(2.25, 1.95, 2.36, 0xe4d7bd, { arch: true, w: 0.82, h: 1.25 }));
      g.add(steps(3.0, 2.42, 4));
      g.add(lamp(-3.55, 0.4, 2.6), lamp(3.55, 0.4, 2.6));
      return g;
    },
    roof: (wc, rc) => {
      const g = new THREE.Group();
      g.add(model((b) => {
        b.add(prof([[-4.2, 0, 0.12], [0, 1.35, 0.2], [4.2, 0, 0.12]], 4.9), rc, { ink: 0.05 });
      }));
      const dome = model((b) => {
        b.cyl('y', 1.62, 0.95, 0xe4d7bd, 0, 0.45, 0, { seg: 28, ink: 0.03 });
        b.add(new THREE.SphereGeometry(1.82, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), rc, { ink: 0.05 });
        b.cyl('y', 1.9, 0.22, 0xe4d7bd, 0, -0.02, 0, { seg: 32, ink: 0.03 });
        b.cyl('y', 0.12, 0.5, 0xffd24c, 0, 2.04, 0, { ink: 0.03 });
        b.ball(0.24, 0xffd24c, 0, 2.42, 0, { ink: 0.03, shade: 0 });
      });
      dome.position.set(0, 1.15, -0.45);
      g.add(dome);
      return g;
    },
    props: () => new THREE.Group(),
  },

  firehouse: {
    name: '消防站', w: 7.6, h: 3.4, d: 4.6, wallColor: 0xd9534f, trim: 0xf2c9a0, door: 0xe8e4dc, roofColor: 'red', animal: 'pony', badge: 'flame', badgeBg: 0xe4573d,
    wall: (wc) => model((b) => {
      b.box(7.6, 3.4, 4.6, wc, 0, 1.7, 0, { r: 0.08, ink: 0.05 });
      // 红砖横纹
      for (let y = 0.55; y < 3.2; y += 0.58) b.box(7.66, 0.06, 4.66, 0xc24845, 0, y, 0, { r: 0.01, ink: 0 });
      b.box(7.85, 0.28, 4.85, 0xf2c9a0, 0, 0.14, 0, { r: 0.04, ink: 0.03 });
      b.cyl('y', 0.34, 2.1, 0xb94a45, -3.1, 4.7, -1.1, { ink: 0.04 });
      b.cyl('y', 0.42, 0.22, 0xf2c9a0, -3.1, 5.82, -1.1, { ink: 0.03 });
    }),
    front: () => {
      const g = new THREE.Group();
      [-1.65, 1.65].forEach((x) => {
        g.add(model((b) => {
          b.box(2.65, 2.15, 0.18, 0xf2c9a0, x, 1.18, 2.36, { r: 0.06, ink: 0.04 });
          b.box(2.42, 1.95, 0.15, 0xe8e4dc, x, 1.1, 2.42, { r: 0.05, ink: 0.03 });
          b.box(2.42, 0.1, 0.05, 0xc9c3b8, x, 0.75, 2.52, { ink: 0 });
          [-0.55, 0.55].forEach((o) => b.box(0.72, 0.55, 0.1, GLASS, x + o, 1.78, 2.52, { r: 0.04, ink: 0.02, shade: 0 }));
        }));
      });
      const e = badge('flame', 0xe4573d, 0.70); e.position.set(0, 3.08, 2.62); g.add(e);
      return g;
    },
    detail: () => {
      const g = new THREE.Group();
      g.add(awning(2.6, 0xe4695f, CREAM, 2.38, 2.72, 6));
      return g;
    },
    roof: (wc, rc) => {
      const g = model((b) => {
        const x = 4.25;
        b.add(prof([[-x, 0, 0.12], [0, 1.55, 0.2], [x, 0, 0.12]], 5.0), rc, { ink: 0.05 });
        b.box(0.55, 0.55, 0.3, 0xffd24c, 0, 1.78, 2.4, { r: 0.08, ink: 0.03 });
      });
      return g;
    },
    props: () => model((b) => {
      // 路锥和一杯小盆栽
      [[-3.5, 3.5], [3.5, 3.5]].forEach(([x, z]) => {
        b.box(0.7, 0.1, 0.7, 0xef8f6b, x, 0.05, z, { r: 0.02, ink: 0.02 });
        b.cyl('y', 0.24, 0.8, 0xef8f6b, x, 0.5, z, { r1: 0.06, ink: 0.03 });
        b.cyl('y', 0.17, 0.18, CREAM, x, 0.65, z, { r1: 0.14, ink: 0.01 });
      });
      b.cyl('y', 0.34, 0.6, 0xc69463, 3.6, 0.3, 2.9, { ink: 0.03 });
      [-0.15, 0.15].forEach((o, i) => b.ball(0.3, i ? 0x7bc8a4 : 0x62b06c, 3.6 + o, 0.85, 2.9, { ink: 0.03 }));
    }),
  },

  clinic: {
    name: '诊所', w: 7.0, h: 3.2, d: 4.2, wallColor: 0xfdfaf2, trim: 0xf5bd3d, door: 0x8fc1d6, roofColor: 'yellow', animal: 'deer', badge: 'cross', badgeBg: 0xfdfaf2,
    wall: (wc) => model((b) => {
      b.box(7.0, 3.2, 4.2, wc, 0, 1.6, 0, { r: 0.08, ink: 0.05 });
      b.box(7.2, 0.4, 4.4, 0xf5bd3d, 0, 0.2, 0, { r: 0.04, ink: 0.03 });
      b.box(2.6, 1.25, 0.22, CREAM, 0, 3.6, 2.05, { r: 0.06, ink: 0.04 });
    }),
    front: () => {
      const g = new THREE.Group();
      g.add(doorAt(0, 1.08, 2.16, GLASS, 0x8fc1d6, 1.45, 2.1));
      g.add(awning(2.5, 0x8fc1d6, CREAM, 2.35, 2.62, 6));
      const e = badge('cross', 0xfdfaf2, 0.62); e.position.set(0, 3.62, 2.36); g.add(e);
      return g;
    },
    detail: () => {
      const g = new THREE.Group();
      g.add(windowAt(-2.35, 1.95, 2.16, 0x8fc1d6, { w: 1.05, h: 1.25, arch: true }));
      g.add(windowAt(2.35, 1.95, 2.16, 0x8fc1d6, { w: 1.05, h: 1.25, arch: true }));
      g.add(steps(2.2, 2.18, 3));
      return g;
    },
    roof: (wc, rc) => {
      const g = model((b) => {
        const x = 3.9;
        b.add(prof([[-x, 0, 0.12], [0, 1.45, 0.2], [x, 0, 0.12]], 4.6), rc, { ink: 0.05 });
        b.add(prof([[-1.7, 0.5, 0.08], [0, 1.98, 0.12], [1.7, 0.5, 0.08]], 0.28), 0xf5bd3d, { at: [0, 0, 2.15], ink: 0.04 });
      });
      return g;
    },
    props: () => model((b) => {
      // 门口的小救护车
      b.box(1.9, 0.95, 1.0, CREAM, 4.3, 0.72, 3.15, { r: 0.12, ink: 0.04 });
      b.box(0.7, 0.7, 0.96, 0xef5a4a, 3.7, 0.72, 3.15, { r: 0.1, ink: 0.03 });
      b.box(0.6, 0.35, 0.9, GLASS, 3.55, 1.08, 3.15, { r: 0.06, ink: 0.02, shade: 0 });
      b.box(0.46, 0.12, 0.12, 0xef5a4a, 4.3, 1.28, 3.15, { r: 0.02, ink: 0 });
      b.box(0.12, 0.46, 0.12, 0xef5a4a, 4.3, 1.28, 3.15, { r: 0.02, ink: 0 });
      [-0.48, 0.48].forEach((dz) => [3.75, 4.8].forEach((x) => b.cyl('z', 0.25, 0.14, 0x3c3c44, x, 0.25, 3.15 + dz, { ink: 0.03 })));
    }),
  },

  post: {
    name: '邮局', w: 6.6, h: 3.4, d: 4.2, wallColor: 0x86c5a0, trim: 0xfff0cf, door: 0x4f9d6c, roofColor: 'blue', animal: 'deer', badge: 'mail', badgeBg: 0xfff0cf,
    wall: (wc) => model((b) => {
      b.box(6.6, 3.4, 4.2, wc, 0, 1.7, 0, { r: 0.08, ink: 0.05 });
      b.box(6.8, 0.55, 4.4, CREAM, 0, 0.28, 0, { r: 0.04, ink: 0.03 });
      b.box(6.8, 0.22, 4.4, CREAM, 0, 2.55, 0, { r: 0.04, ink: 0.03 });
    }),
    front: () => {
      const g = new THREE.Group();
      g.add(doorAt(0, 1.15, 2.16, 0x4f9d6c, CREAM, 1.32, 2.05, true));
      const e = badge('mail', 0xfff0cf, 0.60); e.position.set(0, 3.05, 2.36); g.add(e);
      return g;
    },
    detail: () => {
      const g = new THREE.Group();
      g.add(windowAt(-2.15, 1.75, 2.16, CREAM, { arch: true, w: 1.0, h: 1.2 }));
      g.add(windowAt(2.15, 1.75, 2.16, CREAM, { arch: true, w: 1.0, h: 1.2 }));
      g.add(steps(2.2, 2.18, 3));
      return g;
    },
    roof: (wc, rc) => {
      const g = model((b) => {
        const x = 3.7;
        b.add(prof([[-x, 0, 0.12], [0, 1.35, 0.2], [x, 0, 0.12]], 4.6), rc, { ink: 0.05 });
        b.cyl('y', 0.05, 1.35, PAL.steel, 0, 1.75, -1.2, { ink: 0.02 });
        b.prof([[0, 2.35, -1.2], [1.1, 2.05, -1.2], [0, 1.75, -1.2]], 0.08, 0xef5a4a, -1.2, { ink: 0.025 });
      });
      return g;
    },
    props: () => model((b) => {
      // 红邮筒 + 小自行车
      b.cyl('y', 0.34, 1.55, 0xe4573d, -3.6, 0.78, 3.15, { seg: 20, ink: 0.04 });
      b.ball(0.34, 0xe4573d, -3.6, 1.55, 3.15, { ink: 0.04 });
      b.box(0.48, 0.12, 0.12, 0x17161d, -3.6, 1.24, 3.46, { r: 0.02, ink: 0 });
      [3.3, 4.5].forEach((x) => b.cyl('z', 0.34, 0.1, 0x3c3c44, x, 0.34, 3.4, { ink: 0.03 }));
      b.box(1.3, 0.1, 0.1, 0x7f8c96, 3.9, 0.68, 3.4, { r: 0.02, ink: 0.02 });
      b.box(0.42, 0.36, 0.35, 0xe8b86a, 4.45, 0.95, 3.4, { r: 0.04, ink: 0.03 });
    }),
  },

  library: {
    name: '图书馆', w: 7.4, h: 3.2, d: 4.4, wallColor: 0xf7e3bd, trim: 0xb57c4c, door: 0x8d6240, roofColor: 'red', animal: 'cow', badge: 'book', badgeBg: 0xfff0cf,
    wall: (wc) => model((b) => {
      b.box(7.4, 3.2, 4.4, wc, 0, 1.6, 0, { r: 0.08, ink: 0.05 });
      b.box(7.6, 0.34, 4.6, 0xb57c4c, 0, 0.17, 0, { r: 0.04, ink: 0.03 });
      [-3.55, 3.55].forEach((x) => b.box(0.32, 3.2, 0.32, 0xb57c4c, x, 1.6, 2.12, { r: 0.04, ink: 0.03 }));
    }),
    front: () => {
      const g = new THREE.Group();
      g.add(doorAt(0, 1.1, 2.26, 0x8d6240, 0xb57c4c, 1.42, 2.1, true));
      const e = badge('book', 0xfff0cf, 0.62); e.position.set(0, 3.85, 2.46); g.add(e);
      return g;
    },
    detail: () => {
      const g = new THREE.Group();
      g.add(windowAt(-2.35, 1.7, 2.26, 0xb57c4c, { arch: true, w: 1.05, h: 1.25 }));
      g.add(windowAt(2.35, 1.7, 2.26, 0xb57c4c, { arch: true, w: 1.05, h: 1.25 }));
      g.add(steps(2.2, 2.28, 3));
      return g;
    },
    roof: (wc, rc) => {
      const g = model((b) => {
        const x = 4.2;
        b.add(prof([[-x, 0, 0.12], [0, 1.55, 0.2], [x, 0, 0.12]], 4.8), rc, { ink: 0.05 });
        b.cyl('z', 0.44, 0.16, 0xfff0cf, 0, 0.78, 2.42, { ink: 0.03 });
        b.cyl('z', 0.32, 0.12, GLASS, 0, 0.78, 2.52, { ink: 0.02, shade: 0 });
        b.cyl('y', 0.28, 1.1, 0xd8d4c8, 2.4, 1.4, -0.9, { ink: 0.03 });
      });
      return g;
    },
    props: () => model((b) => {
      [[-3.4, 3.0], [3.4, 3.0]].forEach(([x, z]) => {
        b.cyl('y', 0.34, 0.7, 0xc69463, x, 0.35, z, { ink: 0.03 });
        [-0.18, 0.18].forEach((o, i) => b.ball(0.32, i ? 0x7bc8a4 : 0x62b06c, x + o, 1.0, z, { ink: 0.03 }));
      });
    }),
  },

  cafe: {
    name: '咖啡馆', w: 7.0, h: 3.0, d: 4.2, wallColor: 0xf7e3bd, trim: 0xd59a5b, door: 0x8d6240, roofColor: 'red', animal: 'pony', badge: 'cup', badgeBg: 0xfff0cf,
    wall: (wc) => model((b) => {
      b.box(7.0, 3.0, 4.2, wc, 0, 1.5, 0, { r: 0.08, ink: 0.05 });
      b.box(7.2, 0.28, 4.4, CREAM, 0, 2.93, 0, { r: 0.04, ink: 0.03 });
      b.box(2.4, 1.1, 0.2, CREAM, 0, 3.45, 2.0, { r: 0.18, ink: 0.04 });
    }),
    front: () => {
      const g = new THREE.Group();
      g.add(doorAt(0, 1.02, 2.16, 0x8d6240, 0xd59a5b, 1.26, 2.0));
      g.add(awning(6.8, 0xe4695f, CREAM, 2.48, 2.68, 10));
      const e = badge('cup', 0xfff0cf, 0.62); e.position.set(0, 3.48, 2.38); g.add(e);
      return g;
    },
    detail: () => {
      const g = new THREE.Group();
      g.add(windowAt(-2.25, 1.42, 2.16, 0xd59a5b, { w: 1.25, h: 1.1, arch: true }));
      g.add(windowAt(2.25, 1.42, 2.16, 0xd59a5b, { w: 1.25, h: 1.1, arch: true }));
      return g;
    },
    roof: (wc, rc) => {
      const g = model((b) => {
        const x = 3.9;
        b.add(prof([[-x, 0, 0.12], [0, 1.3, 0.2], [x, 0, 0.12]], 4.6), rc, { ink: 0.05 });
      });
      return g;
    },
    props: () => model((b) => {
      // 户外小圆桌和两把椅子
      [[-2.6, 3.4], [2.6, 3.4]].forEach(([x, z]) => {
        b.cyl('y', 0.06, 0.72, 0x8d6240, x, 0.36, z, { ink: 0.02 });
        b.cyl('y', 0.58, 0.12, CREAM, x, 0.78, z, { ink: 0.03 });
        b.cyl('y', 0.3, 0.08, 0xd59a5b, x - 0.95, 0.46, z + 0.2, { ink: 0.02 });
        b.box(0.52, 0.08, 0.52, 0xd59a5b, x - 0.95, 0.5, z + 0.2, { r: 0.02, ink: 0.02 });
        b.box(0.08, 0.62, 0.52, 0xd59a5b, x - 1.2, 0.8, z + 0.2, { r: 0.02, ink: 0.02 });
        b.cyl('y', 0.3, 0.08, 0xd59a5b, x + 0.95, 0.46, z + 0.2, { ink: 0.02 });
        b.box(0.52, 0.08, 0.52, 0xd59a5b, x + 0.95, 0.5, z + 0.2, { r: 0.02, ink: 0.02 });
        b.box(0.08, 0.62, 0.52, 0xd59a5b, x + 1.2, 0.8, z + 0.2, { r: 0.02, ink: 0.02 });
      });
    }),
  },
};
export const CIVIC_ORDER = Object.keys(CIVIC);

// 屋顶件内部从 y=0 起算，拼装时抬到墙顶
const ROOF_Y = { police: 3.45, market: 3.3, bank: 3.45, firehouse: 3.45, clinic: 3.25, post: 3.45, library: 3.25, cafe: 3.05 };

export function civicPiece(t, part, wc, rc) {
  const c = CIVIC[t];
  if (!c) return new THREE.Group();
  const g = part === 'wall' ? c.wall(wc)
    : part === 'front' ? c.front(wc)
      : part === 'detail' ? c.detail(wc)
        : part === 'roof' ? c.roof(wc, rc) : new THREE.Group();
  if (part === 'roof') {
    const out = new THREE.Group();
    g.position.y = ROOF_Y[t] || 3.3;
    out.add(g);
    return out;
  }
  return g;
}

// 门前小道具（完工以后冒出来）
export function civicProps(t) {
  const c = CIVIC[t];
  return c?.props ? c.props() : new THREE.Group();
}

// 参考 ref-decor.jpg 的 5 种小装饰，点一下装到房子门口，1 星一件
export function decorPiece(id) {
  const g = new THREE.Group();
  if (id === 'flowers') {
    g.add(model((b) => {
      [[-2.1, 2.9], [2.1, 2.9]].forEach(([x, z], i) => {
        b.box(1.5, 0.55, 0.65, 0xc69463, x, 0.28, z, { r: 0.06, ink: 0.04 });
        [-0.42, 0, 0.42].forEach((o, k) => {
          const c = [0xf28b82, 0xffd24c, 0xf5a9c8][(i + k) % 3];
          b.cyl('y', 0.04, 0.42, 0x62b06c, x + o, 0.72, z, { ink: 0.02 });
          b.ball(0.22, c, x + o, 0.96, z, { ink: 0.03, shade: 0 });
        });
      });
    }));
  } else if (id === 'fence') {
    g.add(model((b) => {
      for (let x = -3.4; x <= 3.5; x += 0.85) {
        b.box(0.26, 1.05, 0.2, CREAM, x, 0.52, 3.85, { r: 0.09, ink: 0.03 });
        b.ball(0.16, CREAM, x, 1.1, 3.85, { ink: 0.03 });
      }
      b.box(7.5, 0.14, 0.14, CREAM, 0, 0.34, 3.85, { r: 0.03, ink: 0.02 });
      b.box(7.5, 0.14, 0.14, CREAM, 0, 0.78, 3.85, { r: 0.03, ink: 0.02 });
    }));
  } else if (id === 'lamp') {
    g.add(model((b) => {
      b.cyl('y', 0.12, 2.6, 0x5b6b78, 3.6, 1.3, 3.7, { ink: 0.04 });
      b.box(0.7, 0.16, 0.7, 0x5b6b78, 3.6, 2.65, 3.7, { r: 0.04, ink: 0.03 });
      b.ball(0.35, 0xffe38a, 3.6, 2.42, 3.7, { ink: 0.03, shade: 0 });
    }));
  } else if (id === 'tree') {
    g.add(model((b) => {
      b.cyl('y', 0.2, 1.2, 0x9c6b40, -3.65, 0.6, 3.5, { ink: 0.04 });
      b.ball(0.92, 0x62b06c, -3.65, 1.9, 3.5, { ink: 0.04 });
      b.ball(0.62, 0x7bc8a4, -3.2, 2.35, 3.7, { ink: 0.03 });
      b.ball(0.55, 0x7bc8a4, -4.1, 1.65, 3.6, { ink: 0.03 });
    }));
  } else if (id === 'sign') {
    g.add(model((b) => {
      b.cyl('y', 0.08, 1.9, 0x8d6240, 3.5, 0.95, 3.6, { ink: 0.03 });
      b.cyl('y', 0.45, 0.12, 0xffd24c, 3.5, 1.95, 3.6, { seg: 24, ink: 0.04 });
      b.ball(0.14, 0xf28b82, 3.5, 2.15, 3.6, { ink: 0.02, shade: 0 });
      b.box(0.7, 0.12, 0.1, 0xfff0cf, 3.5, 1.55, 3.66, { r: 0.04, ink: 0.02 });
    }));
  }
  return g;
}
