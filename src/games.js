import * as THREE from 'three';
import { PARTS } from './data.js';
import { say, sfx } from './audio.js';

/* ==================== 手动拼装游戏 ==================== */
const PRIORITY = ['cab', 'hood', 'glass', 'engine', 'motor', 'battery', 'wheel', 'headlight', 'bed', 'boom', 'craneboom', 'drum', 'blade', 'ladder', 'cargo', 'grille', 'bumper', 'fueltank'];

export class BuildGame {
  constructor(env) {
    this.env = env;
    this.ids = [];
    this.placed = new Set();
    this.selected = null;
    this.ghosts = new Map();
    this.group = new THREE.Group();
  }

  start() {
    const { scene, cur } = this.env;
    scene.add(this.group);
    const avail = cur.partIds.filter((id) => cur.nodes.some((n) => n.userData.id === id && n.userData.dir.lengthSq() > 0));
    const ordered = [...PRIORITY.filter((id) => avail.includes(id)), ...avail.filter((id) => !PRIORITY.includes(id))];
    this.ids = ordered.slice(0, 6);

    const ghostMat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.35, depthWrite: false, depthTest: false });
    for (const id of this.ids) {
      const nodes = cur.nodes.filter((n) => n.userData.id === id);
      const gWrap = new THREE.Group();
      for (const n of nodes) {
        n.visible = false;
        n.userData.k = 1;
        n.userData.target = 1;
        n.position.copy(n.userData.home).add(n.userData.dir);
        const clone = n.clone(true);
        clone.visible = true;
        clone.position.copy(n.userData.home);
        clone.traverse((o) => {
          if (o.isMesh) {
            o.material = ghostMat.clone();
            o.userData.ghostId = id;
          }
        });
        gWrap.add(clone);
      }
      this.group.add(gWrap);
      this.ghosts.set(id, gWrap);
    }
    this.select(this.ids[0]);
    this.renderTray();
    say('build_start');
  }

  select(id) {
    this.selected = id;
    for (const [gid, g] of this.ghosts) {
      g.traverse((o) => {
        if (o.isMesh) {
          o.material.color.setHex(gid === id ? 0xffe047 : 0xffffff);
          o.material.opacity = gid === id ? 0.55 : 0.16;
        }
      });
    }
    document.querySelectorAll('#buildTray button').forEach((b) => {
      b.classList.toggle('on', b.dataset.id === id);
      b.classList.toggle('done', this.placed.has(b.dataset.id));
    });
  }

  renderTray() {
    const tray = document.getElementById('buildTray');
    tray.replaceChildren(...this.ids.map((id) => {
      const b = document.createElement('button');
      b.dataset.id = id;
      b.textContent = PARTS[id].name;
      b.onclick = () => {
        if (this.placed.has(id)) return;
        sfx.pop();
        this.select(id);
        say(`part_${id}`);
      };
      return b;
    }));
    this.select(this.selected);
  }

  onClick(cx, cy) {
    if (!this.selected) return false;
    const { camera, cur, confetti } = this.env;
    const g = this.ghosts.get(this.selected);
    if (!g) return false;
    // 判断点击是否落在当前选中零件的虚影上，或距离虚影中心足够近（对 4 岁小孩友好）
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((cx / window.innerWidth) * 2 - 1, 1 - (cy / window.innerHeight) * 2), camera);
    const hit = ray.intersectObject(g, true)[0];
    const center = new THREE.Box3().setFromObject(g).getCenter(new THREE.Vector3());
    const proj = center.clone().project(camera);
    const sx = ((proj.x + 1) / 2) * window.innerWidth;
    const sy = ((1 - proj.y) / 2) * window.innerHeight;
    if (!hit && Math.hypot(sx - cx, sy - cy) > 110) {
      sfx.nope();
      return true;
    }

    // 拼装成功！
    const id = this.selected;
    this.placed.add(id);
    g.visible = false;
    cur.nodes.filter((n) => n.userData.id === id).forEach((n) => {
      n.visible = true;
      n.userData.target = 0;
      n.userData.startAt = performance.now() / 1000;
    });
    sfx.click();
    confetti(center, 24);
    const next = this.ids.find((x) => !this.placed.has(x));
    if (next) {
      this.select(next);
      say('build_ok');
    } else {
      this.selected = null;
      this.renderTray();
      sfx.ding();
      say('build_done');
      this.env.setMood('happy', 5);
      this.env.triggerAction();
      confetti(cur.boxClosed.getCenter(new THREE.Vector3()), 90);
    }
    return true;
  }

  stop() {
    const { scene, cur } = this.env;
    scene.remove(this.group);
    cur.nodes.forEach((n) => { n.visible = true; n.userData.target = 0; });
    this.ghosts.clear();
  }
}
