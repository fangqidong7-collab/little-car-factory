// 动手修车：（星星不够先洗车）→ 拆旧零件 → 三选一找新零件 → 装上去 → 拧螺丝
import * as THREE from 'three';
import { PARTS } from './data.js';
import { account } from './account.js';
import { brokenParts, fixPart, fixPrice } from './fleet.js';
import { say, sfx } from './audio.js';

const $ = (s) => document.querySelector(s);
const TURNS = 3; // 螺丝拧几下
const MUD = 6; // 几块泥巴
const NEAR = 120; // 离目标多少像素以内都算点中，小手不用很准
const mix = (a) => a.map((v) => [Math.random(), v]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);

export class Repair {
  // env: { scene, camera, cur, id, partIcon, confetti, setMood, onDone, onExit }
  constructor(env) {
    this.env = env;
    this.todo = brokenParts(env.id).slice();
    this.free = false;
    this.group = new THREE.Group();
    this.mud = [];
    this.wait = 0;
    this.then = null;
    this.time = 0;
  }

  start() {
    this.env.scene.add(this.group);
    $('#fixUI').hidden = false;
    $('#fixExit').onclick = () => this.env.onExit();
    $('#fixBolt').onclick = () => this.turn();
    // 等镜头停稳再开始
    this.phase = 'wait';
    this.text('准备修车！');
    if (this.env.told) say('fix_need');
    this.after(this.env.told ? 3.2 : 1, () => this.begin());
  }

  after(sec, fn) { this.wait = sec; this.then = fn; }
  text(t) {
    $('#fixText').textContent = t;
    const next = this.todo[0];
    $('#fixStars').textContent = this.free ? '免费修！'
      : next ? `⭐ ${account.totalStars}（${PARTS[next].name} ${fixPrice(next)} 颗）` : `⭐ ${account.totalStars}`;
  }

  begin() {
    if (!this.free && this.todo.length && account.totalStars < fixPrice(this.todo[0])) this.wash();
    else this.take();
  }

  /* ---------- 洗车：星星不够时的免费路线 ---------- */
  wash() {
    const { camera, cur } = this.env;
    this.phase = 'wash';
    camera.updateMatrixWorld();
    // 从镜头往车上看，看得见的地方才放泥巴
    const box = new THREE.Box3().setFromObject(cur.root);
    const ray = new THREE.Raycaster();
    const seen = [];
    for (let k = 0; k < 160; k++) {
      const p = new THREE.Vector3(...['x', 'y', 'z'].map((a) => THREE.MathUtils.lerp(box.min[a], box.max[a], Math.random()))).project(camera);
      ray.setFromCamera(new THREE.Vector2(p.x, p.y), camera);
      const hit = ray.intersectObject(cur.root, true).find((h) => h.object.userData.partId);
      if (hit) seen.push(hit.point);
    }
    // 挑彼此离得最远的几处
    const spots = seen.splice(0, 1);
    while (spots.length < MUD && seen.length) {
      const far = seen.map((p) => Math.min(...spots.map((q) => q.distanceTo(p))));
      spots.push(...seen.splice(far.indexOf(Math.max(...far)), 1));
    }
    const mat = new THREE.MeshBasicMaterial({ color: 0x8a6238 });
    this.mud = spots.map((p) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10).scale(1, 0.75, 1), mat);
      m.position.copy(p);
      this.group.add(m);
      return m;
    });
    this.text('点一点泥巴，把车车洗干净！');
    say('fix_wash');
  }

  rub(x, y) {
    if (this.phase !== 'wash') return;
    const m = this.mud.find((q) => this.gap(q.position, x, y) < 60);
    if (!m) return;
    this.mud.splice(this.mud.indexOf(m), 1);
    m.removeFromParent();
    sfx.splash();
    this.env.confetti(m.position, 6);
    if (this.mud.length) return;
    this.free = true;
    this.phase = 'wait';
    sfx.ding();
    this.text('洗干净啦，免费修车！');
    say('fix_wash_ok');
    this.after(2.2, () => this.take());
  }

  /* ---------- 1. 拆旧零件 ---------- */
  nodes() { return this.env.cur.nodes.filter((n) => n.userData.id === this.part); }
  take() {
    this.part = this.todo[0];
    this.phase = 'take';
    this.miss = 0;
    this.ghost(0xff3b3b);
    this.text(`${PARTS[this.part].name}坏啦！点一点，拆下来！`);
    say('fix_take');
  }

  // 半透明的影子盖在最上面，藏在车里的零件也看得见
  ghost(color) {
    this.dropGhost();
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, depthWrite: false, depthTest: false });
    const g = new THREE.Group();
    for (const n of this.nodes()) {
      const c = n.clone(true);
      c.visible = true;
      c.position.copy(n.userData.home);
      c.traverse((o) => { if (o.isMesh) { o.material = mat; o.castShadow = false; } });
      g.add(c);
    }
    this.group.add(g);
    this.shape = { g, mat, at: new THREE.Box3().setFromObject(g).getCenter(new THREE.Vector3()) };
  }
  dropGhost() {
    if (!this.shape) return;
    this.shape.g.removeFromParent(); // 几何和车共用，不能释放
    this.shape.mat.dispose();
    this.shape = null;
  }

  gap(v, x, y) {
    const p = v.clone().project(this.env.camera);
    return Math.hypot(((p.x + 1) / 2) * window.innerWidth - x, ((1 - p.y) / 2) * window.innerHeight - y);
  }
  onGhost(x, y) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((x / window.innerWidth) * 2 - 1, 1 - (y / window.innerHeight) * 2), this.env.camera);
    return ray.intersectObject(this.shape.g, true).length > 0 || this.gap(this.shape.at, x, y) < NEAR;
  }

  onClick(x, y) {
    if (this.phase === 'wash') { this.rub(x, y); return; }
    if (this.phase !== 'take' && this.phase !== 'place') return;
    if (!this.onGhost(x, y)) { sfx.nope(); return; }
    if (this.phase === 'take') {
      this.phase = 'wait';
      this.dropGhost();
      sfx.click();
      this.nodes().forEach((n) => { n.userData.target = 1; n.userData.startAt = 0; });
      this.after(0.7, () => { this.nodes().forEach((n) => { n.visible = false; }); this.choose(); });
    } else {
      this.dropGhost();
      sfx.click();
      this.nodes().forEach((n) => { n.visible = true; n.userData.k = 1; n.userData.target = 0; n.userData.startAt = 0; });
      this.phase = 'screw';
      this.turns = 0;
      this.showBolt();
      $('#fixBolt').hidden = false;
      this.text('点一点螺丝，拧紧它！');
      say('fix_screw');
    }
  }

  /* ---------- 2. 三选一 ---------- */
  choose() {
    this.phase = 'choose';
    const { cur, partIcon } = this.env;
    const others = mix(cur.partIds.filter((p) => p !== this.part && p !== 'frame' && cur.nodes.some((n) => n.userData.id === p))).slice(0, 2);
    $('#fixCards').replaceChildren(...mix([this.part, ...others]).map((id) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.id = id;
      const img = document.createElement('img');
      img.src = partIcon(cur, id);
      img.alt = '';
      img.draggable = false;
      const s = document.createElement('span');
      s.textContent = PARTS[id].name;
      b.append(img, s);
      b.onclick = () => this.pick(id, b);
      return b;
    }));
    $('#fixCards').hidden = false;
    this.text(`哪一个是新的${PARTS[this.part].name}？`);
    say(`find_${this.part}`);
  }
  pick(id, b) {
    if (this.phase !== 'choose') return;
    if (id !== this.part) { // 选错只提示，不扣星
      this.miss++;
      b.disabled = true;
      b.classList.add('no');
      sfx.nope();
      if (this.miss > 1) $(`#fixCards [data-id="${this.part}"]`).classList.add('glow');
      say(this.miss > 1 ? 'wrong2' : 'wrong1');
      return;
    }
    $('#fixCards').hidden = true;
    sfx.ding();
    this.phase = 'place';
    this.ghost(0xffe047);
    this.text('点一点发光的地方，装上去！');
    say('fix_place');
  }

  /* ---------- 3. 拧螺丝，拧紧才算修好、才扣星 ---------- */
  showBolt() {
    $('#fixBolt i').style.transform = `rotate(${this.turns * 120}deg)`;
    $('#fixBolt span').textContent = '●'.repeat(this.turns) + '○'.repeat(TURNS - this.turns);
  }
  turn() {
    if (this.phase !== 'screw') return;
    this.turns++;
    this.showBolt();
    sfx.click();
    if (this.turns < TURNS) return;
    this.phase = 'wait';
    fixPart(this.env.id, this.part, this.free);
    this.todo.shift();
    sfx.badge();
    this.env.confetti(new THREE.Box3().setFromObject(this.env.cur.root).getCenter(new THREE.Vector3()), 50);
    this.env.setMood('happy', 4);
    this.text(this.todo.length ? '真棒！接着修下一个！' : '修好啦！');
    say(this.todo.length ? 'fix_next' : 'fix_done');
    this.after(0.5, () => {
      $('#fixBolt').hidden = true;
      this.after(this.todo.length ? 1.8 : 2.6, () => (this.todo.length ? this.begin() : this.env.onDone()));
    });
  }

  update(dt) {
    this.time += dt;
    if (this.shape) this.shape.mat.opacity = 0.45 + Math.sin(this.time * 6) * 0.25;
    this.mud.forEach((m, i) => m.scale.setScalar(1 + Math.sin(this.time * 5 + i) * 0.1));
    if (this.then && (this.wait -= dt) <= 0) { const fn = this.then; this.then = null; fn(); }
  }

  // 半路退出：没修完的零件原样装回去，不扣星
  stop() {
    this.then = null;
    this.phase = null;
    this.dropGhost();
    this.group.removeFromParent();
    this.env.cur.nodes.forEach((n) => { n.visible = true; n.userData.target = 0; });
    ['#fixUI', '#fixCards', '#fixBolt'].forEach((s) => { $(s).hidden = true; });
  }
}
