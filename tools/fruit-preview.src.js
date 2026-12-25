// 只用来出风格预览图，不进游戏
import '../src/compat.js';
import * as THREE from 'three';
import { VEHICLES } from '../src/vehicles.js';
import { makeBaseProps } from '../src/road.js';
import { FRUIT_IDS, makeFruit } from '../src/fruit3d.js';
import { FIELD, buildField, placeFruit, truckSpot, makeTrailer, makeMiniTruck } from '../src/fruitProps.js';

const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('#scene'), antialias: true });
renderer.setSize(innerWidth, innerHeight, false);
renderer.shadowMap.enabled = true;
const tall = innerWidth < innerHeight;
const { scene } = buildField(tall ? FIELD.tall : FIELD.wide);
const camera = new THREE.PerspectiveCamera(34, innerWidth / innerHeight, 1, 150);
if (tall) { camera.position.set(0, 57, 27); camera.lookAt(0, 0, -1.2); } else { camera.position.set(0, 33.5, 22); camera.lookAt(0, 0, -0.6); }
camera.updateMatrixWorld();

// 车头走过的弯路，后面的车按路程排在同一条线上
const V = (x, z) => new THREE.Vector3(x, 0, z);
const path = new THREE.CatmullRomCurve3(tall ? [V(-7, -5), V(-6.6, 0.5), V(-3.6, 4.6), V(0.8, 5.2), V(4.2, 2.6), V(5, -1.8), V(3.4, -6.5)] : [V(-12, -3), V(-9.5, 2), V(-5, 4.6), V(0.5, 4.6), V(4.6, 2), V(6, -2.2), V(5.6, -7)]);
path.arcLengthDivisions = 600;
const L = path.getLength();
const put = (o, s) => {
  const u = s / L;
  o.position.copy(path.getPointAt(u));
  const t = path.getTangentAt(u);
  o.rotation.y = -Math.atan2(t.z, t.x);
  scene.add(o);
};
// 车拐弯时水果正面仍朝着镜头
const load = (g, id, h, x, y, z = 0) => { const f = placeFruit(id, h); f.position.set(x, y, z); f.rotation.y = -g.rotation.y; g.add(f); };

const rig = VEHICLES.find((v) => v.id === 'dump').build();
rig.act.fn(0, 0, 0);
rig.root.updateMatrixWorld(true);
const box = new THREE.Box3().setFromObject(rig.root);
const k = 5.6 / (box.max.x - box.min.x);
rig.ground();
rig.updateGround(0);
rig.face?.update({ mood: 'happy' });
rig.root.scale.setScalar(k);
rig.root.position.x = (-(box.max.x + box.min.x) / 2) * k;
const head = new THREE.Group();
head.add(rig.root);
let s = L - 2.4;
put(head, s);

const truck = makeMiniTruck(['apple', 'banana', 'grape']);
put(truck, (s -= 6.3));
['apple', 'banana', 'grape'].forEach((id, i) => load(truck, id, 1.25, ...truckSpot(i)));
s -= 1.05;
for (const id of ['orange', 'peach']) {
  const t = makeTrailer(id);
  put(t, (s -= 3));
  load(t, id, 1.45, 0, 0.6);
}

// 地上的水果和星星
const blob = new THREE.Mesh(new THREE.CircleGeometry(0.75, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x3f6a2a, transparent: true, opacity: 0.25, depthWrite: false }));
const drop = (o, x, y, z) => { o.position.set(x, y, z); scene.add(o); const b = blob.clone(); b.position.set(x, 0.03, z); scene.add(b); };
(tall ? [['apple', -5.5, -11], ['banana', -1.5, -3], ['grape', 0.5, -8.2], ['pear', -2.4, 0.8], ['orange', 5.8, 7.8], ['peach', -5.6, 9], ['pear', 6.2, -11.5], ['banana', 1.2, 11.6]] : [['apple', -7.5, -6.5], ['banana', -2.5, -3], ['grape', 1.5, -5.5], ['pear', 13.5, 2.5], ['orange', 9.5, 5.5], ['peach', -14, 7.5], ['pear', -6, 0], ['apple', 13, 8], ['banana', 14, -8], ['orange', -14, -8]]).forEach(([id, x, z]) => {
  drop(placeFruit(id, 2.2), x, 0.1, z);
});
const star = makeBaseProps().star;
const ray = new THREE.Mesh(new THREE.OctahedronGeometry(0.2).scale(0.45, 1.7, 0.45), new THREE.MeshBasicMaterial({ color: 0xffffff }));
const halo = new THREE.Mesh(new THREE.CircleGeometry(1.5, 32), new THREE.MeshBasicMaterial({ color: 0xfff3a0, transparent: true, opacity: 0.55, depthWrite: false }));
(tall ? [[-1.5, -12], [-5, -6.5], [2, 8.2]] : [[-2.5, -8], [10.5, -6.5], [2.5, 8]]).forEach(([x, z]) => {
  const g = new THREE.Group();
  const m = star.clone();
  m.rotation.y = -Math.PI / 2;
  m.position.y = -1.5;
  g.add(m);
  const h = halo.clone();
  h.position.z = -0.7;
  g.add(h);
  [[-1.2, 0.8, 1], [1.25, 0.3, 0.75], [0.8, -1.1, 0.6]].forEach(([a, b, c]) => { const r = ray.clone(); r.position.set(a, b, 0.4); r.scale.setScalar(c); g.add(r); const q = r.clone(); q.rotation.z = Math.PI / 2; g.add(q); });
  g.quaternion.copy(camera.quaternion);
  drop(g, x, 2, z);
});
// 合照：六种水果站成两排，只看水果
if (location.hash === '#group') {
  for (const o of [...scene.children]) if (!o.isLight && !(o.isMesh && o.position.y < 0.02)) scene.remove(o);
  FRUIT_IDS.forEach((id, i) => { const f = makeFruit(id); drop(f, (i % 3 - 1) * 3, 0, i < 3 ? -2.2 : 1.6); });
  camera.position.set(0, 9.2, 9.8);
  camera.lookAt(0, 0.6, -0.2);
}
const frame = () => { renderer.render(scene, camera); requestAnimationFrame(frame); };
frame();
