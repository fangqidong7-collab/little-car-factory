// 小镇里固定的三处供货点：水果店、面包店、镇上货站。都独立于孩子自己盖的房子，随时可以接委托。
import * as THREE from 'three';
import { canvasTex } from './kit.js';
import { SHOPS } from './orders.js';

function mat(color) { return new THREE.MeshToonMaterial({ color }); }
function box(w, h, d, color, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}
function signTex(title, sub, bg) {
  return canvasTex(512, 170, (c, w, h) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#3a2c20';
    c.lineWidth = 12;
    c.strokeRect(6, 6, w - 12, h - 12);
    c.fillStyle = '#3a2c20';
    c.textAlign = 'center';
    c.font = 'bold 64px sans-serif';
    c.fillText(title, w / 2, 84);
    c.font = 'bold 34px sans-serif';
    c.fillText(sub, w / 2, 138);
  });
}

const STYLE = {
  fruit: { wall: 0xffe3d6, roof: 0xef6f6c, sign: '#ffe1d4', title: '水果店', sub: 'Fruit Shop', crate: 0xf3a44b },
  bakery: { wall: 0xfff0d4, roof: 0xf0a03a, sign: '#fff0d4', title: '面包店', sub: 'Bakery', crate: 0xc98c52 },
  depot: { wall: 0xdcecf7, roof: 0x5c9bd6, sign: '#dcecf7', title: '镇上货站', sub: 'Supply Depot', crate: 0x9ab8d0 },
};

function crate(color, x, y, z) {
  const g = new THREE.Group();
  g.add(box(1.35, 1.15, 1.35, color, 0, 0.58, 0));
  g.add(box(1.42, 0.16, 1.42, 0x8a5a33, 0, 1.15, 0));
  g.position.set(x, y, z);
  return g;
}

export function buildOrderShop(id) {
  const st = STYLE[id];
  const root = new THREE.Group();
  root.name = `orderShop_${id}`;
  const [x, z] = SHOPS[id].pos;
  root.position.set(x, 0, z);
  root.add(box(8.6, 0.35, 8.2, 0xd9c5a3, 0, 0.17, 0));
  root.add(box(6.6, 4.2, 5.4, st.wall, 0, 2.45, -0.5));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.5, 2.5, 4), mat(st.roof));
  roof.rotation.y = Math.PI / 4;
  roof.position.set(0, 6.65, -0.5);
  roof.castShadow = true;
  root.add(roof);
  // 门与橱窗
  root.add(box(1.7, 2.4, 0.16, 0x8a5a33, 0, 1.55, 2.26));
  root.add(box(1.9, 1.2, 0.16, 0x9bdcf7, -2.1, 2.8, 2.26));
  root.add(box(1.9, 1.2, 0.16, 0x9bdcf7, 2.1, 2.8, 2.26));
  // 招牌（背靠屋顶前檐）
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 1.78), new THREE.MeshBasicMaterial({ map: signTex(st.title, st.sub, st.sign), transparent: true }));
  sign.position.set(0, 4.7, 2.32);
  root.add(sign);
  // 门口货筐/货箱：交付后一排排摆出来，货架慢慢变满
  const stock = [];
  for (let i = 0; i < 6; i++) {
    const c = crate(st.crate, -2.6 + (i % 3) * 2.2, Math.floor(i / 3) * 1.16, 3.55);
    c.visible = false;
    root.add(c);
    stock.push(c);
  }
  // 营业灯与送货光圈
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffe58a }));
  lamp.position.set(0, 5.45, 2.6);
  root.add(lamp);
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.1, 2.75, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd23c, transparent: true, opacity: 0.8, depthTest: false }));
  ring.position.set(0, 0.12, 3.9);
  ring.visible = false;
  root.add(ring);
  // 点击命中体
  const hit = new THREE.Mesh(new THREE.BoxGeometry(9, 7.8, 9), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.set(0, 3.6, 0.4);
  root.add(hit);

  root.userData = {
    id, hit, ring, lamp,
    setStock(n) { stock.forEach((c, i) => { c.visible = i < Math.max(0, Math.min(6, n)); }); },
    setGlow(on) { lamp.material.color.setHex(on ? 0xfff0a0 : 0xc9c2a8); },
    setRing(on) { ring.visible = !!on; },
    frame(t) { if (ring.visible) ring.scale.setScalar(1 + Math.sin(t * 5) * 0.12); },
  };
  return root;
}

export function buildOrderShops() {
  return {
    fruit: buildOrderShop('fruit'),
    bakery: buildOrderShop('bakery'),
    depot: buildOrderShop('depot'),
  };
}

// 送货时沿着小镇街道开过去的小货车
export function buildDeliveryTruck() {
  const g = new THREE.Group();
  g.add(box(3.2, 1.5, 1.9, 0xfff2d8, -0.5, 1.2, 0)); // 货厢
  g.add(box(1.5, 1.25, 1.8, 0xf07862, 1.65, 1.1, 0)); // 车头
  g.add(box(0.2, 0.55, 1.5, 0x9bdcf7, 2.38, 1.4, 0)); // 玻璃
  for (const wx of [-1.3, 1.5]) for (const wz of [-0.98, 0.98]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.26, 16), mat(0x3a3a3a));
    w.rotation.x = Math.PI / 2;
    w.position.set(wx, 0.48, wz);
    g.add(w);
  }
  return g;
}
