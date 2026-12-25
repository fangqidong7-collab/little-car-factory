// 卡通造型工具箱：粗墨线 + 赛璐璐上色 + 会动的表情
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const PAL = {
  red: 0xd8434f, yellow: 0xf9b52b, purple: 0x9560b5, teal: 0x35aaa2, blue: 0x3f86d0,
  orange: 0xf47b2c, green: 0x74b04c, cream: 0xfff0cf, steel: 0x8f9cab, dark: 0x3d404d,
  tire: 0x3a3c46, lug: 0x2b2d36, black: 0x1d1e26, lamp: 0xfff3b0, amber: 0xff9d2e,
  brown: 0x9a6a43, white: 0xffffff, pink: 0xf08aa0, mint: 0x9ad9c0, navy: 0x35507d,
};
export const CHROME = 'chrome';
const INK = 0x17161d;

/* ---------- 材质 ---------- */
const ramp = new THREE.DataTexture(new Uint8Array([120, 190, 255, 255]), 4, 1, THREE.RedFormat);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
ramp.needsUpdate = true;
const toon = () => new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, side: THREE.DoubleSide });
const inkMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });

/* ---------- 几何 ---------- */
export const rbox = (w, h, d, r = 0.08) =>
  new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01));

export const arc = (cx, cy, R, a0, a1, n = 12) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n;
    return [cx + Math.cos(a) * R, cy + Math.sin(a) * R, 0];
  });

// 侧面轮廓挤出成立体，每个角都可以倒圆：点为 [x, y, 圆角半径]
export function prof(pts, width, { r = 0.12, bevel = 0.07 } = {}) {
  const s = new THREE.Shape();
  const n = pts.length;
  pts.forEach((p, i) => {
    const a = pts[(i + n - 1) % n];
    const b = pts[(i + 1) % n];
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]);
    const lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const rad = Math.min(p[2] ?? r, la * 0.48, lb * 0.48);
    const go = i === 0 ? 'moveTo' : 'lineTo';
    if (rad < 0.001) return s[go](p[0], p[1]);
    s[go](p[0] + ((a[0] - p[0]) / la) * rad, p[1] + ((a[1] - p[1]) / la) * rad);
    s.quadraticCurveTo(p[0], p[1], p[0] + ((b[0] - p[0]) / lb) * rad, p[1] + ((b[1] - p[1]) / lb) * rad);
  });
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, {
    depth: width - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: 6,
  });
  g.translate(0, 0, -(width / 2 - bevel));
  return toCreasedNormals(g, 0.7);
}

export function deform(geo, fn) {
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    fn(v);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  return toCreasedNormals(geo, 0.7);
}

export function cyl(axis, r0, r1, len, seg = 24) {
  const g = new THREE.CylinderGeometry(r1, r0, len, seg);
  if (axis === 'x') g.rotateZ(-Math.PI / 2);
  if (axis === 'z') g.rotateX(Math.PI / 2);
  return g;
}

export const lathe = (pts, seg = 32) =>
  toCreasedNormals(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), 0.6);

export const tube = (pts, r, seg = 24) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, 10);

function signedVolume(p) {
  let v = 0;
  for (let i = 0; i < p.count; i += 3) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = [
      p.getX(i), p.getY(i), p.getZ(i), p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1), p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2)];
    v += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
  }
  return v;
}

// 沿平滑法线外扩一圈，反面渲染成墨线
function hull(geo, t) {
  const p = geo.attributes.position;
  const nor = geo.attributes.normal;
  const map = new Map();
  const keys = [];
  for (let i = 0; i < p.count; i++) {
    const k = `${Math.round(p.getX(i) * 500)},${Math.round(p.getY(i) * 500)},${Math.round(p.getZ(i) * 500)}`;
    keys.push(k);
    let list = map.get(k);
    if (!list) map.set(k, (list = []));
    const n = new THREE.Vector3().fromBufferAttribute(nor, i);
    if (!list.some((m) => m.dot(n) > 0.98)) list.push(n);
  }
  for (const [k, list] of map) map.set(k, list.reduce((a, b) => a.add(b), new THREE.Vector3()).normalize());
  const out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const n = map.get(keys[i]);
    out[i * 3] = p.getX(i) + n.x * t;
    out[i * 3 + 1] = p.getY(i) + n.y * t;
    out[i * 3 + 2] = p.getZ(i) + n.z * t;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(out, 3));
  return g;
}

/* ---------- Builder：把很多小形状合并成一个上色网格 + 一个墨线网格 ---------- */
export class Builder {
  constructor(id, group, origin = [0, 0, 0]) {
    this.id = id;
    this.group = group;
    this.origin = origin;
    this.geos = [];
    this.inks = [];
    this.meshes = [];
    this.fits = [];
  }

  // color 可以是颜色，或 CHROME（按法线画出卡通镀铬的明暗带）
  add(geo, color, { at = [0, 0, 0], rot, ink = 0.036, shade = 0.12 } = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)));
    g.translate(at[0] - this.origin[0], at[1] - this.origin[1], at[2] - this.origin[2]);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const p = g.attributes.position;
    const n = g.attributes.normal;
    if (signedVolume(p) < 0) {
      for (const a of [p, n]) {
        for (let i = 0; i < a.count; i += 3) {
          const t = [a.getX(i), a.getY(i), a.getZ(i)];
          a.setXYZ(i, a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1));
          a.setXYZ(i + 1, ...t);
        }
      }
    }
    g.computeBoundingBox();
    const { min, max } = g.boundingBox;
    const c = new THREE.Color();
    const base = new THREE.Color(color === CHROME ? 0xffffff : color);
    const arr = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      if (color === CHROME) {
        const y = n.getY(i);
        c.set(y > 0.45 ? 0xf6fbff : y > 0.05 ? 0xc3d0dc : y > -0.4 ? 0xa9b6c4 : 0x6d7888);
      } else {
        const h = (p.getY(i) - min.y) / Math.max(0.001, max.y - min.y);
        c.copy(base).multiplyScalar(1 - shade * 1.6 * (1 - h) * (1 - h));
      }
      c.toArray(arr, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    this.geos.push(g);
    if (ink) this.inks.push(hull(g, ink));
    return this;
  }

  box(w, h, d, color, x, y, z, o = {}) {
    return this.add(rbox(w, h, d, o.r), color, { at: [x, y, z], ...o });
  }
  cyl(axis, r, len, color, x, y, z, o = {}) {
    return this.add(cyl(axis, r, o.r1 ?? r, len, o.seg), color, { at: [x, y, z], ...o });
  }
  ball(r, color, x, y, z, o = {}) {
    return this.add(new THREE.SphereGeometry(r, 18, 12), color, { at: [x, y, z], ...o });
  }
  prof(pts, width, color, z = 0, o = {}) {
    return this.add(prof(pts, width, o), color, { at: [0, 0, z], ...o });
  }
  tube(pts, r, color, o = {}) {
    return this.add(tube(pts, r, o.seg), color, o);
  }

  // 贴图：side = front | left(+z) | right(-z)
  decal(tex, w, h, [x, y, z], side = 'front', tilt = 0) {
    const g = new THREE.PlaneGeometry(w, h);
    if (side === 'front') g.rotateY(Math.PI / 2).rotateZ(tilt);
    if (side === 'right') g.rotateY(Math.PI);
    g.translate(x - this.origin[0], y - this.origin[1], z - this.origin[2]);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
      map: tex, transparent: true, alphaTest: 0.02, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    m.userData.partId = this.id;
    this.group.add(m);
    return m;
  }

  // 会贴合表面的正面贴图：不管表面是平的还是弯的，都紧紧贴住
  fitDecal(tex, w, h, at) {
    const m = this.decal(tex, w, h, at);
    m.geometry = new THREE.PlaneGeometry(w, h, 24, 10).rotateY(Math.PI / 2)
      .translate(at[0] - this.origin[0], at[1] - this.origin[1], at[2] - this.origin[2]);
    this.fits.push(m);
    return m;
  }

  finish() {
    if (!this.geos.length) return;
    const body = mergeGeometries(this.geos);
    if (this.fits.length) {
      const probe = new THREE.Mesh(body, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      const ray = new THREE.Raycaster();
      const back = new THREE.Vector3(-1, 0, 0);
      for (const m of this.fits) {
        const p = m.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) {
          ray.set(new THREE.Vector3(p.getX(i) + 2, p.getY(i), p.getZ(i)), back);
          const hit = ray.intersectObject(probe)[0];
          if (hit) p.setX(i, hit.point.x + 0.008);
        }
        m.geometry.computeBoundingSphere();
      }
      this.fits = [];
    }
    this.attach(body, this.inks.length ? mergeGeometries(this.inks) : null);
    this.geos = this.inks = [];
  }

  attach(geo, inkGeo) {
    const m = new THREE.Mesh(geo, toon());
    m.castShadow = true;
    m.userData.partId = this.id;
    this.group.add(m);
    this.meshes.push(m);
    if (inkGeo) {
      const o = new THREE.Mesh(inkGeo, inkMat);
      o.raycast = () => {};
      this.group.add(o);
    }
  }
}

/* ---------- 履带：一圈小齿沿着履带循环跑 ---------- */
// fill 画一颗齿（以原点为中心）；move(s) 让整圈前进 s
export function makeBelt(fill, n, x0, x1, R) {
  const tmp = new Builder('tracks', new THREE.Group());
  fill(tmp);
  tmp.finish();
  const g = new THREE.Group();
  const L = x1 - x0;
  const per = 2 * L + 2 * Math.PI * R;
  const parts = tmp.group.children.map((m) => {
    const i = new THREE.InstancedMesh(m.geometry, m.material.clone(), n);
    i.castShadow = m.castShadow;
    i.userData = { ...m.userData };
    if (!m.userData.partId) i.raycast = () => {};
    g.add(i);
    return i;
  });
  const o = new THREE.Object3D();
  let at = 0;
  const move = (s) => {
    at = (at + s) % per;
    for (let i = 0; i < n; i++) {
      let d = ((i / n) * per + at + per) % per;
      let p;
      if (d < L) p = [x0 + d, 2 * R, 0];
      else if ((d -= L) < Math.PI * R) p = [x1 + Math.sin(d / R) * R, R + Math.cos(d / R) * R, -d / R];
      else if ((d -= Math.PI * R) < L) p = [x1 - d, 0.02, 0];
      else { d -= L; p = [x0 - Math.sin(d / R) * R, R - Math.cos(d / R) * R, -d / R]; }
      o.position.set(p[0], p[1], 0);
      o.rotation.z = p[2];
      o.updateMatrix();
      parts.forEach((m) => m.setMatrixAt(i, o.matrix));
    }
    parts.forEach((m) => { m.instanceMatrix.needsUpdate = true; });
  };
  move(0);
  g.userData.move = move;
  return { g, mesh: parts[0], move };
}

/* ---------- 轮胎（几何缓存，几十个轮胎也不卡） ---------- */
const wheelCache = new Map();
export function wheelGeo(R, w, rim) {
  const key = `${R}|${w}|${rim}`;
  if (wheelCache.has(key)) return wheelCache.get(key);
  const b = new Builder('wheel', new THREE.Group());
  const toZ = (g) => g.rotateX(Math.PI / 2);
  b.add(toZ(lathe([
    [0.56 * R, -w * 0.42], [0.66 * R, -w * 0.5], [0.86 * R, -w * 0.5], [0.95 * R, -w * 0.42],
    [0.95 * R, w * 0.42], [0.86 * R, w * 0.5], [0.66 * R, w * 0.5], [0.56 * R, w * 0.42], [0.56 * R, -w * 0.42],
  ], 36)), PAL.tire, { shade: 0 });
  // 胎纹块
  const N = R > 0.6 ? 20 : 14;
  for (let i = 0; i < N; i++) {
    for (const s of [-1, 1]) {
      const a = ((i + (s > 0 ? 0.5 : 0)) / N) * Math.PI * 2;
      const g = new THREE.BoxGeometry(0.1 * R, (3.6 / N) * R, w * 0.44);
      g.rotateZ(a);
      b.add(g, PAL.lug, { at: [Math.cos(a) * R * 0.95, Math.sin(a) * R * 0.95, s * w * 0.25], ink: 0.012, shade: 0 });
    }
  }
  // 轮毂
  b.add(toZ(lathe([[0.001, -w * 0.4], [0.57 * R, -w * 0.4], [0.57 * R, w * 0.2], [0.001, w * 0.2]])), rim, { ink: 0, shade: 0 });
  b.add(new THREE.TorusGeometry(0.53 * R, 0.055 * R, 8, 32), rim, { at: [0, 0, w * 0.45], ink: 0.022, shade: 0 });
  b.add(cyl('z', 0.24 * R, 0.17 * R, w * 0.3), rim, { at: [0, 0, w * 0.3], ink: 0.022, shade: 0 });
  b.add(cyl('z', 0.1 * R, 0.08 * R, w * 0.12), CHROME, { at: [0, 0, w * 0.48], ink: 0.014 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    b.add(cyl('z', 0.045 * R, 0.045 * R, 0.08, 8), CHROME, { at: [Math.cos(a) * 0.36 * R, Math.sin(a) * 0.36 * R, w * 0.23], ink: 0.012 });
  }
  const res = { geo: mergeGeometries(b.geos), ink: mergeGeometries(b.inks) };
  wheelCache.set(key, res);
  return res;
}

/* ---------- 画布贴图 ---------- */
export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.lineJoin = ctx.lineCap = 'round';
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
export const css = (hex) => '#' + new THREE.Color(hex).getHexString();
const inkCss = css(INK);

let sidewall = null;
export function sidewallTex() {
  return (sidewall ||= canvasTex(512, 512, (x) => {
    x.translate(256, 256);
    x.fillStyle = '#f3f1e6';
    x.font = '900 46px "Arial Black", Arial, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    for (const [word, off] of [['BIG WHEEL', 0], ['CHE CHE', Math.PI]]) {
      [...word].forEach((ch, i) => {
        x.save();
        x.rotate(off + (i - (word.length - 1) / 2) * 0.19);
        x.fillText(ch, 0, -194);
        x.restore();
      });
    }
  }));
}

export const textTex = (text, { color = '#fff6dd', ink = true, size = 150, w = 512, h = 220 } = {}) =>
  canvasTex(w, h, (x) => {
    x.translate(w / 2, h / 2);
    x.rotate(-0.05);
    x.font = `900 ${size}px "Yuanti SC", "PingFang SC", "Microsoft YaHei", sans-serif`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.lineWidth = 18;
    x.strokeStyle = inkCss;
    if (ink) x.strokeText(text, 0, 0);
    x.fillStyle = color;
    x.fillText(text, 0, 0);
  });

export const windowTex = (lid) => canvasTex(300, 300, (x) => {
  x.lineWidth = 16;
  x.strokeStyle = inkCss;
  x.beginPath();
  x.roundRect(12, 12, 276, 276, 44);
  x.fillStyle = '#59768d';
  x.fill();
  x.save();
  x.clip();
  x.fillStyle = 'rgba(255,255,255,.35)';
  x.beginPath();
  x.moveTo(60, 300); x.lineTo(190, 0); x.lineTo(250, 0); x.lineTo(120, 300);
  x.fill();
  x.fillStyle = lid;
  x.fillRect(0, 0, 300, 60);
  x.restore();
  x.stroke();
});

export const plateTex = (text) => canvasTex(256, 128, (x) => {
  x.fillStyle = '#ffd34d';
  x.strokeStyle = inkCss;
  x.lineWidth = 12;
  x.beginPath();
  x.roundRect(8, 8, 240, 112, 18);
  x.fill();
  x.stroke();
  x.fillStyle = '#2c4a7c';
  x.font = '900 62px "Arial Black", "PingFang SC", sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(text, 128, 68);
});

let blobT = null;
const blobTex = () => (blobT ||= canvasTex(128, 128, (x) => {
  const d = x.createImageData(128, 128);
  for (let i = 0; i < 128 * 128; i++) {
    const u = Math.abs((i % 128) / 63.5 - 1);
    const v = Math.abs(Math.floor(i / 128) / 63.5 - 1);
    const r = Math.min(1, (u ** 3.2 + v ** 3.2) ** (1 / 3.2));
    const k = Math.min(1, (1 - r) / 0.42);
    d.data.set([14, 20, 32, 205 * k * k * (3 - 2 * k)], i * 4);
  }
  x.putImageData(d, 0, 0);
}));

/* ---------- 表情：眼睛画在挡风玻璃上，嘴巴画在保险杠上 ---------- */
export class Face {
  constructor({ lid, iris = '#1f9fb0', sass = 0.35 }) {
    Object.assign(this, { lid: css(lid), iris, sass });
    this.last = '';
    this.eyes = canvasTex(640, 330, () => {});
    this.lips = canvasTex(640, 170, () => {});
    this.update({});
  }

  update({ blink = 0, lx = 0.15, ly = 0.1, mood = 'cool', open = 0 }) {
    const key = [blink.toFixed(1), lx.toFixed(1), ly.toFixed(1), mood, open.toFixed(1)].join();
    if (key === this.last) return;
    this.last = key;
    this.drawEyes(this.eyes.image.getContext('2d'), blink, lx, ly, mood);
    this.drawLips(this.lips.image.getContext('2d'), mood, open);
    this.eyes.needsUpdate = this.lips.needsUpdate = true;
  }

  drawEyes(x, blink, lx, ly, mood) {
    x.clearRect(0, 0, 640, 330);
    [0, 1].forEach((i) => {
      const L = i ? 330 : 14;
      const cx = L + 148;
      x.save();
      x.beginPath();
      x.roundRect(L, 14, 296, 302, i ? [26, 70, 44, 26] : [70, 26, 26, 44]);
      x.fillStyle = '#fffdf6';
      x.fill();
      x.save();
      x.clip();
      x.fillStyle = 'rgba(120,150,190,.28)';
      x.fillRect(L, 14, 296, 90);
      // 虹膜（两眼略微内聚，更可爱）
      const ix = cx + lx * 60 + (i ? -26 : 26);
      const iy = 192 + ly * 46;
      const R = mood === 'wow' ? 76 : 88;
      const disc = (r, c, dx = 0, dy = 0) => {
        x.beginPath();
        x.arc(ix + dx, iy + dy, r, 0, 7);
        x.fillStyle = c;
        x.fill();
      };
      disc(R, inkCss);
      disc(R - 10, this.iris);
      x.save();
      x.beginPath();
      x.arc(ix, iy, R - 10, 0, 7);
      x.clip();
      x.fillStyle = 'rgba(255,255,255,.38)';
      x.beginPath();
      x.ellipse(ix, iy + R * 0.75, R * 0.8, R * 0.55, 0, 0, 7);
      x.fill();
      x.restore();
      disc(R * 0.5, inkCss);
      disc(R * 0.24, '#fff', -R * 0.3, -R * 0.36);
      disc(R * 0.1, '#fff', R * 0.28, R * 0.26);
      // 眼皮
      const rest = mood === 'wow' ? 20 : mood === 'happy' ? 46 : 96 + (i ? 0 : 34 * this.sass);
      const slope = mood === 'cool' ? 30 * this.sass : -14;
      const y0 = rest + (330 - rest) * blink;
      const yo = y0 - slope;
      const yi = y0 + slope;
      const [yl, yr] = i ? [yi, yo] : [yo, yi];
      x.beginPath();
      x.moveTo(L - 10, 0);
      x.lineTo(L - 10, yl);
      x.quadraticCurveTo(cx, (yl + yr) / 2 - 18 * (1 - blink), L + 306, yr);
      x.lineTo(L + 306, 0);
      x.closePath();
      x.fillStyle = this.lid;
      x.fill();
      x.lineWidth = 13;
      x.strokeStyle = inkCss;
      x.stroke();
      if (mood === 'happy') {
        x.beginPath();
        x.ellipse(cx, 356, 190, 84, 0, 0, 7);
        x.fillStyle = this.lid;
        x.fill();
        x.stroke();
      }
      x.restore();
      x.lineWidth = 17;
      x.strokeStyle = inkCss;
      x.stroke();
      x.restore();
    });
  }

  drawLips(x, mood, open) {
    x.clearRect(0, 0, 640, 170);
    x.strokeStyle = inkCss;
    x.lineWidth = 13;
    const o = Math.max(open, mood === 'happy' ? 0.55 : mood === 'wow' ? 0.4 : 0);
    const mouth = () => {
      x.beginPath();
      x.moveTo(130, 44);
      x.quadraticCurveTo(320, 98 - o * 24, 510, 34);
      x.quadraticCurveTo(330, 98 + o * 130, 130, 44);
    };
    if (o > 0.05) {
      mouth();
      x.fillStyle = '#7b2233';
      x.fill();
      x.save();
      x.clip();
      x.fillStyle = '#ff8a92';
      x.beginPath();
      x.ellipse(330, 100 + o * 62, 92, 34, 0, 0, 7);
      x.fill();
      x.fillStyle = '#fff';
      x.beginPath();
      x.moveTo(130, 20); x.lineTo(510, 10); x.lineTo(510, 48);
      x.quadraticCurveTo(320, 112 - o * 18, 130, 58);
      x.fill();
      x.restore();
      mouth();
      x.stroke();
    } else {
      x.beginPath();
      x.moveTo(130, 44);
      x.quadraticCurveTo(330, 134, 510, 34);
      x.stroke();
    }
    // 嘴角
    x.beginPath();
    x.moveTo(112, 54); x.quadraticCurveTo(126, 48, 138, 30);
    x.moveTo(496, 20); x.quadraticCurveTo(510, 38, 528, 42);
    x.stroke();
  }
}

/* ---------- Rig：一辆车 ---------- */
export class Rig {
  constructor() {
    this.root = new THREE.Group();
    this.nodes = [];     // 会飞散的零件
    this.builders = [];  // 可点击的零件
    this.wheels = [];
    this.belts = [];     // 履带齿
    this.rollers = [];   // 履带里的大轮
    this.face = null;
    this.act = null;
    this.view = [1, 0.3, 0.8];
  }

  // dir：拆开时移动的距离；pivot：转动的支点；parent：挂在哪个零件上
  part(id, dir = [0, 0, 0], pivot = [0, 0, 0], parent = null) {
    const g = new THREE.Group();
    const po = parent ? parent.origin : [0, 0, 0];
    g.position.set(pivot[0] - po[0], pivot[1] - po[1], pivot[2] - po[2]);
    g.userData = { home: g.position.clone(), dir: new THREE.Vector3(...dir), k: 0, target: 0, startAt: 0, id };
    (parent ? parent.group : this.root).add(g);
    this.nodes.push(g);
    const b = new Builder(id, g, pivot);
    this.builders.push(b);
    return b;
  }

  // 零件里面能独立运动的一小块（例如吊臂的伸缩节）
  sub(parent, pivot = parent.origin, id = parent.id) {
    const g = new THREE.Group();
    g.position.set(pivot[0] - parent.origin[0], pivot[1] - parent.origin[1], pivot[2] - parent.origin[2]);
    parent.group.add(g);
    const b = new Builder(id, g, pivot);
    this.builders.push(b);
    return b;
  }

  wheel(x, z, R, w, rim, { text = true, out = 1.7, y = R } = {}) {
    const s = Math.sign(z);
    const b = this.part('wheel', [0, 0, s * out], [x, y, z]);
    const spin = new THREE.Group();
    const flip = new THREE.Group();
    if (s < 0) flip.rotation.y = Math.PI;
    spin.add(flip);
    b.group.add(spin);
    const outer = b.group;
    b.group = flip;
    const { geo, ink } = wheelGeo(R, w, rim);
    b.attach(geo, ink);
    if (text) b.decal(sidewallTex(), R * 1.94, R * 1.94, [x, y, z + w * 0.505], 'left').userData.shared = true;
    b.group = outer;
    this.wheels.push({ spin, R, w, side: s, steer: outer, x, z: Math.abs(z) });
    return b;
  }

  // 往前走 s：轮子、履带、装在履带上的配件一起转
  roll(s) {
    if (!s) return;
    for (const w of this.wheels) w.spin.rotation.z -= s / w.R;
    for (const w of this.rollers) w.g.rotation.z -= s / w.R;
    for (const b of this.belts) b.move(s);
    for (const g of this._advGear || []) g.userData.move?.(s);
  }

  // 左右轮之间真的有车轴，轴和车架之间有弹簧座
  axles() {
    const f = this.builders.find((b) => b.id === 'frame');
    if (!f) return;
    const xs = new Map();
    for (const w of this.wheels) xs.set(w.x, { R: w.R, z: Math.max(xs.get(w.x)?.z ?? 0, w.z) });
    for (const [x, { R, z }] of xs) {
      if (this.rail && (x < this.rail[0] || x > this.rail[1])) continue;
      f.cyl('z', R * 0.13, z * 2, PAL.steel, x, R, 0, { ink: 0.02 });
      f.ball(R * 0.3, PAL.dark, x, R, 0, { ink: 0.022 });
      if (this.rail) for (const s of [-1, 1]) {
        f.box(R * 1.3, 0.09, 0.16, PAL.steel, x, R + 0.1, s * 0.45, { r: 0.03, ink: 0.018 });
        f.box(0.2, Math.max(0.06, this.rail[2] - R), 0.18, PAL.dark, x, (this.rail[2] + R) / 2, s * 0.45, { r: 0.03, ink: 0.018 });
      }
    }
  }

  // 接触阴影：车底一片柔影，每个轮胎/履带着地处再压一块深影
  ground() {
    const g = new THREE.Group();
    const blob = (w, d, o) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({
        map: blobTex(), transparent: true, opacity: o, depthWrite: false, fog: false }));
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = 2;
      m.raycast = () => {};
      m.userData.o = o;
      g.add(m);
      return m;
    };
    const feet = this.nodes.filter((n) => n.userData.id === 'wheel' || n.userData.id === 'tracks');
    const box = new THREE.Box3();
    this.pads = feet.map((n) => {
      const b = new THREE.Box3().setFromObject(n);
      box.union(b);
      const s = b.getSize(new THREE.Vector3());
      const long = n.userData.id === 'tracks';
      const m = blob(long ? s.x * 1.08 : s.x * 0.95, s.z * 1.7, 0.95);
      m.position.y = 0.012;
      return { m, n, x: (b.min.x + b.max.x) / 2 - n.userData.home.x };
    });
    const s = box.getSize(new THREE.Vector3());
    const c = box.getCenter(new THREE.Vector3());
    this.under = blob(s.x * 1.25 + 0.6, s.z * 1.4, 0.72);
    this.under.position.set(c.x, 0.006, c.z);
    this.shadow = g;
    this.root.add(g);
  }
  updateGround(open = 0) {
    this.shadow.position.y = -this.root.position.y / this.root.scale.y;
    const rx = this.root.rotation.x;
    const rz = this.root.rotation.z;
    if (rx || rz) {
      this._qRoot ||= new THREE.Quaternion();
      this._qYaw ||= new THREE.Quaternion();
      this._qRoot.setFromEuler(this.root.rotation).invert();
      this._qYaw.setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.root.rotation.y);
      this.shadow.quaternion.copy(this._qRoot).multiply(this._qYaw);
    } else {
      this.shadow.quaternion.identity();
    }
    this.under.material.opacity = this.under.userData.o * (1 - open * 0.75);
    for (const p of this.pads) { p.m.position.x = p.n.position.x + p.x; p.m.position.z = p.n.position.z; p.m.visible = p.n.visible; }
  }

  finish() {
    this.axles();
    this.builders.forEach((b) => b.finish());
    this.partIds = [...new Set(this.builders.filter((b) => b.meshes.length).map((b) => b.id))];
    return this;
  }
}

/* ---------- 大冒险专属：绘本水彩融合材质（进大冒险开启，回工厂还原） ---------- */
let storyToon = null;
let storySiren;
let storyInk = null;
function makePaperTex() {
  return canvasTex(128, 128, (c) => {
    c.fillStyle = '#f6f1e8';
    c.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 900; i++) {
      const v = 228 + ((i * 37) % 24);
      c.fillStyle = `rgba(${v},${v - 4},${v - 10},0.35)`;
      c.fillRect((i * 53) % 128, (i * 97) % 128, 3, 2);
    }
  });
}
export function setStorybookStyle(rig, on) {
  if (!rig) return;
  if (!storyToon) {
    const tex = makePaperTex();
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    storyToon = new THREE.MeshToonMaterial({
      vertexColors: true,
      color: new THREE.Color(0xe3ded7), // 柔和降饱和，融入水彩世界
      map: tex,
      gradientMap: toon().gradientMap,
    });
    storySiren = storyToon.clone();
    storyInk = new THREE.MeshBasicMaterial({ color: 0x4a3f38, side: THREE.BackSide }); // 暖深棕细钢笔线
  }
  rig.root.traverse((o) => {
    if (!o.isMesh) return;
    if (on) {
      if (o.material === inkMat) {
        o.userData._origMat = o.material;
        o.material = storyInk;
      } else if (o.material !== storyToon && o.material !== storySiren && o.material?.isMeshToonMaterial && o.material.vertexColors) { // 已换过的不能再存一次，否则全车会共用一份材质
        o.userData._origMat = o.material;
        o.material = o.userData.partId === 'siren' ? storySiren : storyToon; // 警灯会发光，单独一份，不然一闪整车都变色
      }
    } else if (o.userData._origMat) {
      o.material = o.userData._origMat;
      delete o.userData._origMat;
    }
  });
}
