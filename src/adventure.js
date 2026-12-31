// 天气大冒险：选车 → 看天气 → 两轮 3 选 1 装配件 → 三车道历险 → 收徽章 & 道具图鉴
import * as THREE from 'three';
import { VEHICLES } from './vehicles.js';
import { buildRoadScene, makeBaseProps, model, laneAt, makeTapRing, faceCamera } from './road.js';
import { GEARS, GEAR_ORDER, VEHICLE_SKILLS, LEVELS, mountGear, clearGear } from './levels.js';
import { SPECIALS, WATER_Y, makeSpecialProp, makeRiver, addLandmarks, addRoadStructures } from './specials.js';
import { Traffic } from './traffic.js';
import { GATE_SETS, pickGateSet, QUIZ_TELL } from './quiz.js';
import { pickCityEvent, pickEventGear, pickSceneWeather, weatherTheme, WEATHERS } from './weatherEvents.js';
import { account, persistAccount, addStars, isCarUnlocked, carPrice, unlockCar, recordWord, recordWordWrong, recordMath, logLearn, checkBadges } from './account.js';
import { canDrive, brokenParts, recordTrip } from './fleet.js';
import { PARTS } from './data.js';
import { FRUITS, LEVEL_FRUIT, pickRobotQuiz, pickWordQuiz, makeMathQuiz, HAZARD_WORDS } from './edu.js';
import { makeFruit } from './fruit3d.js';
import { PAL, setStorybookStyle, canvasTex } from './kit.js';
import { say, hush, sfx, bgm, isMuted } from './audio.js';
import { bindMute, applyMute, toggleMute as toggleMuteAll, syncMuteUI as syncMuteAll } from './mute.js';
import { active as activeOrder, needOf, collectGood, GOODS, SUPPLY_GOODS } from './orders.js';

const LANE = 4.6;

// 装备的英文词：突发换装备时和中文名一起出现，顺手多认一个词
const GEAR_EN = {
  rain_tire: 'Rain Tire', wing: 'Wing', fog_lamp: 'Fog Lamp', canopy: 'Canopy', strap: 'Strap',
  snorkel: 'Snorkel', ballast: 'Ballast', chain: 'Chain', defrost: 'Defrost', tarp: 'Tarp', plow: 'Plow',
};
const WARN_LINE = { rain: 'wx_warn_rain', wind: 'wx_warn_wind', snow: 'wx_warn_snow', sand: 'wx_warn_sand', hail: 'wx_warn_hail' };
const laneZ = (l) => (l - 1) * LANE; // 三车道：0, 1, 2
const SAVE_KEY = 'qiaqia_adventure_v1';
const $ = (s) => document.querySelector(s);
const lvName = (lv) => lv.scene || lv.place;
const lvNode = (lv) => (lv.scene ? lv.scene.split('·')[0] : lv.place);
// 选关只按「地点」分组：8 个城市，每个城市 3 个场景，进场时随机抽一个场景
const CITIES = (() => {
  const out = [];
  LEVELS.forEach((lv, idx) => {
    const key = lv.city || lv.place;
    let g = out.find((x) => x.key === key);
    if (!g) {
      g = { key, name: lv.cityName || lv.place, icon: lv.weatherIcon || '📍', items: [] };
      out.push(g);
    }
    g.items.push(idx);
  });
  return out;
})();
const cityOfIndex = (idx) => CITIES.find((c) => c.items.includes(idx)) || CITIES[0];
// 同一个地点随机换一个场景：尽量不重复上一次玩的那个
const pickSceneOfCity = (city, avoidIdx = -1) => {
  const ids = city.items.filter((i) => i !== avoidIdx);
  const pool = ids.length ? ids : city.items;
  return pool[Math.floor(Math.random() * pool.length)];
};
// 公平打乱（Fisher–Yates）：sort(random) 会偏向原顺序，正确答案容易老排在第一个
const shuffle = (a) => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };

function defaultSave() {
  return { driverName: '恰恰', unlocked: 1, stars: {}, badges: [], gears: [], muted: false };
}

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return defaultSave();
    const d = JSON.parse(raw);
    if (!d || typeof d !== 'object') return defaultSave();
    return {
      driverName: typeof d.driverName === 'string' ? d.driverName.slice(0, 8) : '恰恰',
      unlocked: Number.isInteger(d.unlocked) && d.unlocked >= 1 && d.unlocked <= LEVELS.length ? d.unlocked : 1,
      stars: d.stars && typeof d.stars === 'object' ? d.stars : {},
      badges: Array.isArray(d.badges) ? d.badges.filter((x) => typeof x === 'string') : [],
      gears: Array.isArray(d.gears) ? d.gears.filter((x) => typeof x === 'string' && GEARS[x]) : [],
      muted: !!d.muted,
    };
  } catch {
    return defaultSave();
  }
}

// 加速带：绿色路面 + 白色大箭头一直往前冲（贴图每帧滚动，见 update）
function makeBoostTex() {
  const tex = canvasTex(512, 256, (c) => {
    c.fillStyle = '#2fd18a';
    c.fillRect(0, 0, 512, 256);
    c.strokeStyle = '#ffffff';
    c.lineWidth = 30;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (const x0 of [0, 256]) {
      c.beginPath();
      c.moveTo(x0 + 50, 50);
      c.lineTo(x0 + 150, 128);
      c.lineTo(x0 + 50, 206);
      c.stroke();
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function makeAdvProps() {
  const base = makeBaseProps();
  const boostTex = makeBoostTex();
  // 立体水果：正面转向车后面的镜头，高度和以前一样
  const fruits = Object.fromEntries(Object.keys(FRUITS).map((k) => {
    const g = new THREE.Group();
    const m = makeFruit(k);
    m.rotation.y = -Math.PI / 2;
    m.scale.setScalar(1.15);
    g.add(m);
    return [k, g];
  }));
  const boost = new THREE.Group();
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.4), new THREE.MeshBasicMaterial({ map: boostTex, transparent: true, depthWrite: false }));
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = 0.05;
  boost.add(pad);
  // 面包店原料箱：贴着英文标签的小木箱，路上顺路装车也能看得见拿的是什么
  const supplies = Object.fromEntries(SUPPLY_GOODS.map((k) => {
    const g = model((b) => {
      b.box(2, 1.5, 1.7, 0xd8a265, 0, 0.76, 0, { ink: 0.04 });
      b.box(2.1, 0.22, 1.8, 0x8a5a33, 0, 1.52, 0, { ink: 0.03 });
    });
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 0.72),
      new THREE.MeshBasicMaterial({ map: canvasTex(256, 110, (c, w, h) => {
        c.fillStyle = '#fff6dc'; c.fillRect(0, 0, w, h);
        c.strokeStyle = '#3a2c20'; c.lineWidth = 8; c.strokeRect(4, 4, w - 8, h - 8);
        c.fillStyle = '#3a2c20'; c.textAlign = 'center'; c.font = 'bold 54px sans-serif';
        c.fillText(GOODS[k].en, w / 2, 74);
      }), transparent: true }),
    );
    label.position.set(0, 0.9, 0.89);
    g.add(label);
    g.rotation.y = -Math.PI / 2; // 和水果一样，让英文标签朝向车后面的镜头
    return [`supply_${k}`, g];
  }));
  return {
    ...base,
    ...fruits,
    ...supplies,
    boostTex,
    puddle: model((b) => {
      b.cyl('y', 1.45, 0.06, 0x4ba3e3, 0, 0.03, 0, { ink: 0.02, shade: 0 });
      b.cyl('y', 0.9, 0.07, 0x87d4ff, 0.2, 0.04, -0.1, { ink: 0, shade: 0 });
    }),
    // 倒下的树枝：横在车道上，颜色深、有粗树干，一眼就是障碍物（以前的绿色小块看着像草）
    log: model((b) => {
      b.cyl('z', 0.3, 2.6, 0x7a4a26, 0, 0.36, 0, { ink: 0.04, shade: 0.05 });
      b.cyl('z', 0.22, 0.05, 0xf2c48d, 0, 0.36, 1.31, { ink: 0.02, shade: 0 });
      b.cyl('z', 0.22, 0.05, 0xf2c48d, 0, 0.36, -1.31, { ink: 0.02, shade: 0 });
      b.ball(0.32, 0x4f9a46, -0.6, 0.7, 0.35, { ink: 0.03 });
      b.ball(0.26, 0x63b255, 0.5, 0.66, -0.4, { ink: 0.03 });
    }),
    boost,
    sand: model((b) => {
      b.ball(0.85, 0xdba958, 0, 0.75, 0, { ink: 0.04 });
      b.ball(0.6, 0xe8be72, 0.65, 0.55, 0.3, { ink: 0.03 });
      b.ball(0.55, 0xc99647, -0.6, 0.5, -0.25, { ink: 0.03 });
    }),
    snowball: model((b) => {
      b.ball(0.85, PAL.white, 0, 0.85, 0, { ink: 0.04 });
    }),
    hail: model((b) => {
      b.cyl('y', 1.35, 0.05, 0xffe066, 0, 0.03, 0, { ink: 0.02, shade: 0 });
      b.ball(0.6, 0xe8f6ff, 0, 0.65, 0, { ink: 0.04 });
      b.ball(0.42, 0xffffff, 0.55, 0.42, 0.35, { ink: 0.03 });
    }),
    hay: model((b) => {
      b.cyl('z', 0.85, 1.4, 0xe8be58, 0, 0.85, 0, { ink: 0.05 });
      b.cyl('z', 0.88, 0.14, PAL.orange, 0, 0.85, 0, { ink: 0.02 });
    }),
    ice: model((b) => {
      b.box(1.5, 0.16, 1.6, 0xa8e0ff, 0, 0.08, 0, { r: 0.06, ink: 0.03, shade: 0 });
      b.box(0.85, 0.22, 0.9, 0xe2f6ff, 0.2, 0.15, -0.1, { r: 0.05, ink: 0.02, shade: 0 });
    }),
    snowpile: model((b) => {
      b.ball(1.1, PAL.white, 0, 0.5, 0, { ink: 0.04 });
      b.ball(0.85, 0xeef5fc, 0.65, 0.4, 0.45, { ink: 0.03 });
      b.ball(0.85, 0xeef5fc, -0.65, 0.4, -0.4, { ink: 0.03 });
    }),
    snowwall: model((b) => {
      for (let l = -1; l <= 1; l++) {
        b.ball(1.8, PAL.white, 0, 1.0, l * LANE, { ink: 0.06 });
        b.ball(1.4, 0xeef5fc, 0.5, 0.75, l * LANE + 1.1, { ink: 0.04 });
      }
    }),
  };
}

// 所有车都能出任意城市的任务；task.cars 只作为「拿手」推荐（完成额外 +1 星），不再限制选车
const ALL_CARS = VEHICLES.map((_, i) => i);
const taskCars = () => ALL_CARS;
const taskFit = (lv, carId) => (lv?.task?.cars || []).includes(carId);

export class Adventure {
  constructor({ renderer, rigOf, photos, gearIcons, onExit, onRepair }) {
    Object.assign(this, { renderer, rigOf, photos, gearIcons, onExit, onRepair });
    this.save = account;
    applyMute();
    this.active = false;
    this.phase = 'pick'; // pick | garage | run | done
    this.levelIdx = 0;
    this.route = [0];
    this.routePos = 0;
    this.paused = false;
    this.carIdx = 0;
    this.rig = null;
    this.installed = [];
    this.mainWeather = null; // 本局主天气（有 weathers 池的场景每局抽一个），决定背景雾气与途中事故池
    this.roundIdx = 0;
    this.wrongCount = 0;
    this.items = [];
    this.particles = [];
    this.road = null;
    this.props = makeAdvProps();
    this.bind();
  }

  persist() {
    persistAccount();
  }

  driverLabel() {
    return this.save.driverName.trim() || '小镇长';
  }

  // 趴窝的车不能出门：先去修，修好再接着做 next
  ready(next) {
    if (canDrive(VEHICLES[this.carIdx].id)) { next(); return; }
    this.leave();
    this.onRepair(this.carIdx, next);
  }

  bind() {
    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (e.key === 'ArrowLeft') this.steer(-1);
      if (e.key === 'ArrowRight') this.steer(1);
      if (e.key === ' ' && this.eventState?.active) { e.preventDefault(); this.tapEvent(); }
      if (e.key === 'm' || e.key === 'M') this.toggleMute();
    });
    window.addEventListener('resize', () => {
      this.applyLvName();
      if (this.active) this.fitTop();
    });
    $('#advExit').onclick = $('#advQuit').onclick = () => this.close();
    bindMute($('#advMute'));
    $('#advDexBtn').onclick = $('#advDoneDex').onclick = () => this.openDex();
    $('#advPause').onclick = () => this.setPaused(!this.paused);
    $('#advResume').onclick = () => this.setPaused(false);
    $('#advRestart').onclick = () => { this.setPaused(false); this.enterGarage(this.levelIdx); };
    $('#advDexClose').onclick = () => { $('#advDex').hidden = true; if (this.autoPaused) { this.autoPaused = false; this.setPaused(false); } };
    $('#advGo').onclick = () => this.startRoad();
    $('#advEvBtn').onclick = () => this.tapEvent();
    $('#advTowBtn').onclick = () => this.startTow();
    if ($('#advGearSkip')) $('#advGearSkip').onclick = () => this.skipGear();
    if ($('#advSignAgain')) $('#advSignAgain').onclick = () => {
      if (!this.ask) return;
      if (this.ask.mode === 'color') say(this.ask.gate.color === 'green' ? 'en_word_green' : 'en_word_red');
      else say('adv_sign_ask');
    };
    $('#advCallAmbBtn').onclick = () => this.callAmbulance();
    $('#advAgain').onclick = () => { const lv = this.levelIdx; this.ready(() => this.enterGarage(lv)); };
    $('#advNext').onclick = () => {
      const more = this.routePos + 1 < this.route.length;
      let lv = more ? this.route[this.routePos + 1] : pickSceneOfCity(cityOfIndex(this.levelIdx), this.levelIdx);
      if (more) this.routePos++;
      this.levelIdx = lv;
      this.route = [lv];
      this.routePos = 0;
      this.fitCar();
      this.save.lastCity = lv;
      this.persist();
      this.showPick();
    };
    $('#advPickCar').onclick = () => this.showPick();
    const nameInput = $('#advName');
    nameInput.value = this.save.driverName;
    nameInput.addEventListener('input', () => {
      this.save.driverName = nameInput.value.slice(0, 8);
      this.persist();
      this.updateTitle();
    });
    this.syncMuteUI();
  }

  toggleMute() {
    toggleMuteAll();
  }

  syncMuteUI() {
    syncMuteAll();
  }

  updateTitle() {
    $('#advPickTitle').textContent = `${this.driverLabel()}的天气大冒险：去哪儿出任务？`;
  }

  open(carIdx = 0) {
    this.active = true;
    this.carIdx = carIdx;
    // 不固定去广州：接着上次去过的场景；第一次进来随机挑一个地点、再随机抽该地点的一个场景
    const last = this.save.lastCity;
    if (Number.isInteger(last) && last >= 0 && last < LEVELS.length) this.levelIdx = last;
    else {
      const city = CITIES[Math.floor(Math.random() * CITIES.length)];
      this.levelIdx = pickSceneOfCity(city);
    }
    this.route = [this.levelIdx];
    this.routePos = 0;
    $('#advUI').hidden = false;
    $('#advDex').hidden = true;
    bgm.start();
    this.showPick();
  }

  detachCar() {
    if (this.rig) {
      this.rig.root.removeFromParent();
      this.rig.act.fn(0, 0, 0);
      clearGear(this.rig);
      setStorybookStyle(this.rig, false);
      this.rig.root.position.set(0, 0, 0);
      this.rig.root.rotation.set(0, 0, 0);
      this.rig.root.scale.setScalar(1);
      this.rig.wheels.forEach((w) => { w.steer.rotation.y = 0; });
      this.rig.updateGround(0);
      this.rig = null;
    }
  }

  ui(phase) {
    this.phase = phase;
    $('#advPick').hidden = phase !== 'pick';
    $('#advGarage').hidden = phase !== 'garage';
    $('#advHud').hidden = phase !== 'run';
    $('#advNodes').hidden = phase === 'pick';
    $('#advPause').hidden = phase !== 'run';
    if (phase !== 'run') { this.paused = false; $('#advPauseBox').hidden = true; }
    $('#advEv').hidden = true;
    $('#advAsk').hidden = true;
    $('#advRobot').hidden = true;
    $('#advMath').hidden = true;
    $('#advPass').hidden = true;
    $('#advFruit').hidden = phase !== 'run';
    $('#advDone').hidden = phase !== 'done';
    $('#advBubble').hidden = phase === 'pick' || phase === 'done';
    this.fitTop();
  }

  renderNodes(doneCurrent = false) {
    const el = $('#advNodes');
    if (!el) return;
    const list = this.route.length ? this.route : [this.levelIdx];
    const pos = Math.max(0, Math.min(this.routePos, list.length - 1));
    const parts = [];
    list.forEach((lvIdx, i) => {
      const done = i < pos || (doneCurrent && i === pos);
      const now = !doneCurrent && i === pos;
      if (i > 0) parts.push(`<span class="advNodeLine${i <= pos ? ' done' : ''}"></span>`);
      parts.push(`<span class="advNode${done ? ' done' : now ? ' now' : ''}"><i class="dot">${done ? '✓' : i + 1}</i><span>${lvNode(LEVELS[lvIdx])}</span></span>`);
    });
    el.innerHTML = parts.join('');
    this.fitTop();
  }

  bubble(text) {
    this.bubbleUntil = (this.time || 0) + 4;
    $('#advBubble').textContent = text;
    $('#advBubble').hidden = !text;
    if (text) this.fitTop();
  }

  /* ---------- 1. 选任务（城市）& 选车 ---------- */
  // 任意城市都能开任意车，不再强制换车
  fitCar() {
    if (!Number.isInteger(this.carIdx) || this.carIdx < 0 || this.carIdx >= VEHICLES.length) this.carIdx = 0;
  }

  showPick() {
    this.v = 0;
    this.x = 0;
    this.z = 0;
    this.mainWeather = null; // 回到选关时用场景原本的背景预览，进车库出发时再抽本局天气
    this.detachCar();
    this.fitCar();
    this.route = [this.levelIdx];
    this.routePos = 0;
    this.buildPreviewRoad(LEVELS[this.levelIdx]);
    this.attachCar(this.carIdx, []);
    this.ui('pick');
    $('#advName').value = this.save.driverName;
    this.updateTitle();

    // 车辆网格：所有车都能出这单任务，拿手车车标出来并给完成奖励
    const renderCars = () => {
      const rec = LEVELS[this.levelIdx].task?.cars || [];
      $('#advCarGrid').replaceChildren(...taskCars().map((i) => {
        const v = VEHICLES[i];
        const b = document.createElement('button');
        const skill = VEHICLE_SKILLS[v.id];
        const fit = rec.includes(v.id);
        const img = document.createElement('img');
        img.src = this.photos[i];
        img.alt = '';
        const s = document.createElement('span');
        s.textContent = v.name;
        const tag = document.createElement('small');
        tag.textContent = fit ? `${skill.label} · 拿手` : skill.label;
        if (fit) b.classList.add('fit');
        b.append(img, s, tag);
        if (i === this.carIdx) b.classList.add('on');
        const syncBtn = () => {
          const locked = !isCarUnlocked(v.id);
          b.classList.toggle('lock', locked);
          if (locked) b.dataset.lock = `🔒${carPrice(v.id)}★`;
          else delete b.dataset.lock;
          b.classList.toggle('broken', !locked && !canDrive(v.id));
        };
        syncBtn();
        b.onclick = () => {
          if (!isCarUnlocked(v.id)) {
            if (unlockCar(v.id)) { sfx.ding(); say('adv_unlock_ok'); syncBtn(); }
            else { sfx.nope(); say('adv_unlock_need'); return; }
          }
          this.carIdx = i;
          sfx.pop();
          const lv = this.levelIdx;
          this.ready(() => this.enterGarage(lv));
        };
        return b;
      }));
    };

    // 选关面板只显示 8 个地点；点一个地点，随机抽该地点 3 个场景里的一个来加载
    const renderRoute = () => {
      const cur = LEVELS[this.levelIdx];
      const t = cur.task || {};
      $('#advRouteBar').innerHTML = `<b>${cur.weatherIcon} ${cur.scene || cur.place} · ${t.name || cur.title}</b><span>${t.who || ''}</span>`;
      $('#advCarHint').textContent = t.cars ? '所有车车都能出这单任务！带「拿手」的更合适：' : '所有车车都能出这单任务，想开哪辆点哪辆：';
      const city = cityOfIndex(this.levelIdx);
      $('#advLevels').replaceChildren(...CITIES.map((g) => {
        const b = document.createElement('button');
        const on = g.key === city.key;
        const done = g.items.filter((i) => (this.save.stars[LEVELS[i].id] || 0) > 0).length;
        b.className = `advCityCard${on ? ' picked on' : ''}`;
        b.dataset.city = g.key;
        b.innerHTML = `<span class="advCityName">${g.icon} ${g.name}</span><small class="advCityMeta">${done}/${g.items.length} 个场景</small>`;
        b.title = `去${g.name}，随机探索一个场景`;
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        b.onclick = () => {
          this.levelIdx = pickSceneOfCity(g, on ? this.levelIdx : -1);
          this.route = [this.levelIdx];
          this.routePos = 0;
          this.save.lastCity = this.levelIdx;
          this.persist();
          this.fitCar();
          this.buildPreviewRoad(LEVELS[this.levelIdx]);
          this.attachCar(this.carIdx, []);
          sfx.pop();
          renderRoute();
          renderCars();
          say(`adv_task_${LEVELS[this.levelIdx].id}`);
        };
        return b;
      }));
    };
    renderRoute();
    renderCars();
    $('#advPick').scrollTop = 0;
    say(`adv_task_${LEVELS[this.levelIdx].id}`);
  }

  buildPreviewRoad(lv) {
    // 先把车取下来，再释放旧场景，反复换关也不会越玩越卡
    this.detachCar();
    if (this.road) {
      this.items.forEach((i) => { if (FRUITS[i.type]) i.m.removeFromParent(); }); // 水果是全游戏共用的，不跟着旧场景释放
      this.road.scene.traverse((o) => o.geometry?.dispose());
      this.road.sun.shadow.map?.dispose();
    }
    this.items = [];
    this.zones = [];
    this.puffs = [];
    this.actQ = 0;
    this.actWant = 0;
    this.yaw = 0;
    this.cable = null;
    this.road = buildRoadScene({
      lanes: 3,
      laneWidth: LANE,
      goal: lv.road.goal,
      theme: weatherTheme(lv.theme, this.mainWeather), // 本局主天气改天色雾气，背景随天气变化
      showStartLine: true,
      lanterns: !!lv.road.lanterns,
      storybook: true,
    });
    // 安全车道导向小箭头（替代原本生硬的长条绿块）
    this.safeStrip = new THREE.Group();
    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(0.9, 0);
    arrowShape.lineTo(-0.5, 0.85);
    arrowShape.lineTo(-0.15, 0);
    arrowShape.lineTo(-0.5, -0.85);
    arrowShape.closePath();
    const arrowGeo = new THREE.ShapeGeometry(arrowShape).rotateX(-Math.PI / 2);
    const arrowMat = new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.72, depthWrite: false });
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(arrowGeo, arrowMat);
      m.position.set(i * 5.5, 0.015, 0);
      m.renderOrder = 3;
      this.safeStrip.add(m);
    }
    this.safeStrip.visible = false;
    this.road.scene.add(this.safeStrip);
    this.ring = makeTapRing();
    this.road.scene.add(this.ring);

    // 轻盈天气粒子
    this.particles = [];
    const pColor = lv.particle === 'rain' ? 0xcce8ff : lv.particle === 'sand' ? 0xe8c070 : 0xffffff;
    const pGeo = lv.particle === 'rain'
      ? new THREE.BoxGeometry(0.06, 0.7, 0.06)
      : new THREE.SphereGeometry(lv.particle === 'hail' ? 0.22 : lv.particle === 'snow' ? 0.14 : 0.1, 6, 4);
    const pMat = new THREE.MeshBasicMaterial({ color: pColor, transparent: true, opacity: 0.72 });
    for (let i = 0; i < 48; i++) {
      const m = new THREE.Mesh(pGeo, pMat);
      m.userData = { ox: (Math.random() - 0.3) * 45, oy: 1 + Math.random() * 14, oz: (Math.random() - 0.5) * 26 };
      this.road.scene.add(m);
      this.particles.push(m);
    }
  }

  attachCar(carIdx, gearIds) {
    this.detachCar();
    const rig = this.rigOf(carIdx, false);
    const b = rig.boxClosed;
    const k = Math.min(1, 9.2 / (b.max.x - b.min.x));
    rig.root.scale.setScalar(k);
    rig.root.rotation.set(0, 0, 0);
    rig.root.position.set(0, 0, 0);
    mountGear(rig, VEHICLES[carIdx].id, gearIds);
    setStorybookStyle(rig, true);
    this.road.scene.add(rig.root);
    this.rig = rig;
    this.carMeta = {
      id: VEHICLES[carIdx].id,
      skill: VEHICLE_SKILLS[VEHICLES[carIdx].id],
      k,
      front: b.max.x * k,
      len: (b.max.x - b.min.x) * k,
      half: Math.min(1.9, ((b.max.z - b.min.z) * k) / 2),
    };
  }

  /* ---------- 2. 改装站（两轮 3 选 1） ---------- */
  enterGarage(levelIdx) {
    this.levelIdx = levelIdx;
    this.route = [levelIdx];
    this.routePos = 0;
    this.fitCar();
    this.save.lastCity = levelIdx;
    const lv = LEVELS[levelIdx];
    // 每局（含再来一次）从本场景天气池抽一个主天气：天色、雾气、途中事故池都跟着换
    const picked = pickSceneWeather(lv.weathers, this.save.lastWeather);
    this.mainWeather = picked;
    if (picked) this.save.lastWeather = picked;
    this.persist();
    this.v = 0;
    this.x = 0;
    this.z = 0;
    this.installed = [];
    this.buildPreviewRoad(lv);
    this.attachCar(this.carIdx, []);
    this.ui('garage');
    this.renderNodes(false);
    $('#advGo').hidden = true;
    const w = picked ? WEATHERS[picked] : null;
    $('#advWeatherTag').textContent = `${w ? `${w.icon} ${w.name} · ` : `${lv.weatherIcon} `}${lv.scene || lv.place} · ${lv.task?.name || lv.title}`;
    this.renderCheck();
    say(lv.introLine, { then: () => { if (this.phase === 'garage') say('adv_check_go'); } });
  }

  // 出发前只做轻量车况检查：装备判断全部留到路上突发天气时临时换，天气不再提前剧透
  renderCheck() {
    $('#advGo').hidden = true;
    $('#advCards').hidden = false;
    this.bubble('出发前点一下车车，检查车灯和轮胎吧！');
    const b = document.createElement('button');
    b.className = 'advCard';
    b.innerHTML = `<img src="${this.gearIcons.rain_tire}" alt="" /><b>检查车况</b><small>车灯 · 轮胎 · 喇叭</small>`;
    b.onclick = () => {
      if (this.paused) return;
      sfx.click(); sfx.ding();
      this.bubble('车灯亮亮的，轮胎稳稳的，检查好啦！出发吧！');
      say('adv_check_go');
      $('#advCards').hidden = true;
      $('#advGo').hidden = false;
    };
    $('#advCards').replaceChildren(b);
  }

  unlockGear(gid) {
    if (!this.save.gears.includes(gid)) {
      this.save.gears.push(gid);
      logLearn('g', gid);
      checkBadges();
      this.persist();
    }
  }

  /* ---------- 3. 三车道上路 ---------- */
  startRoad() {
    const lv = LEVELS[this.levelIdx];
    this.ui('run');
    this.renderNodes(false);
    say('adv_go');
    this.bubble('点哪条车道，车车就开到哪条车道！');

    this.x = 0;
    this.lane = 1;
    this.z = 0;
    this.v = 0;
    this.stars = 0;
    this.time = 0;
    this.bump = -9;
    this.recentHits = [];
    this.gentle = false;
    this.windTimer = 3.2;
    this.eventDone = false;
    this.weatherEffectUntil = 0;
    this.weatherBuffOk = false;
    this.tow = null;
    this.mudTracks = [];
    this.resetWeatherVisual();
    $('#advGear').hidden = true;
    $('#advTow').hidden = true;
    $('#advEv').hidden = true;
    this.cleanupEscort();
    $('#advSign').hidden = true;
    this.fork = null;
    this.forkTurn = null;
    this.shift = 0;
    this.cine = 0;
    this.sink = 0;
    this.yawNow = 0;
    this.wet = false;
    this.busy = false;
    this.cityEvent = null; // setupZones 生成关卡设施后再按城市映射随机抽
    this.eventState = { active: false, taps: 0, need: 3 };
    this.ask = null;
    this.quizSeen = {};
    this.gateSet = null;
    this.gateStep = 0;
    this.bumpQuizN = 0;
    this.lastBumpQuiz = -9;
    this.mathCombo = 0;
    this.mathDouble = false;
    this.headlamp = false;
    this.magnetUntil = 0;
    this.boostUntil = 0;
    this.combo = 0;
    this.hailGuard = false;
    this.hailT = 0;
    this._roadBase = null;
    const allFruits = Object.keys(FRUITS).sort(() => Math.random() - 0.5);
    this.runFruits = allFruits.slice(0, 2 + (Math.random() < 0.5 ? 1 : 0));
    const ord = activeOrder();
    this.runSupplies = [];
    if (ord && ord.stage === 'gather') {
      if (ord.shop === 'fruit') {
        this.runFruits = [...new Set([...ord.items.map((i) => i.id), ...this.runFruits])].slice(0, 3);
      } else if (ord.shop === 'bakery') {
        this.runSupplies = ord.items.map((i) => i.id);
      }
    }
    this.fruitId = this.runFruits[0];
    this.pickedFruits = [];
    this.fruitCount = 0;
    this.updateFruitHud();
    // 每站的路都是新的，车灯也要装到新路上
    this.beams = new THREE.Group();
    const geo = new THREE.ConeGeometry(1.7, 13, 12, 1, true).rotateZ(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0xfff2a8, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide });
    [-0.85, 0.85].forEach((z) => { const m = new THREE.Mesh(geo, mat); m.position.set(6.8, 1.0, z); this.beams.add(m); });
    this.beams.visible = false;
    this.road.scene.add(this.beams);
    for (const g of this.road.scenery) for (const c of g.children) c.visible = true;
    this.setupZones(lv);

    // 摆放星星、随机水果、加速带与软障碍（留出足够的反应间距，多放备用星）
    this.items.forEach((i) => this.road.scene.remove(i.m));
    this.items = [];
    const step = lv.road.speed * lv.road.reaction;
    for (let x = 55; x < lv.road.goal - 45; x += step) {
      if (Math.abs(x - this.cityEvent.at) < 38 || this.inZone(x, 38) || this.gates.some((g) => x > g.x - 34 && x < g.x + 22)) continue;
      const lanes = [0, 1, 2].sort(() => Math.random() - 0.5);
      const hType = lv.road.hazardTypes[Math.floor(Math.random() * lv.road.hazardTypes.length)];
      this.drop(hType, x, lanes[0]);
      const useFruit = Math.floor(x / step) % 2 === 1;
      const pickFruit = this.runFruits[Math.floor(Math.random() * this.runFruits.length)];
      const pickSupply = this.runSupplies.length ? `supply_${this.runSupplies[Math.floor(Math.random() * this.runSupplies.length)]}` : null;
      const bonus = useFruit ? (pickSupply && Math.random() < 0.5 ? pickSupply : pickFruit) : 'star';
      this.drop(bonus, x, lanes[1]);
      if (Math.random() < 0.45) this.drop('star', x + 9, lanes[1]);
    }
    // 加速带单独摆在两排障碍中间，不和星星、水果挤在同一处，孩子不用二选一；数量也更密一些
    let boostCount = 0;
    for (let x = 55 + step * 0.55; x < lv.road.goal - 45; x += step) {
      if (boostCount >= 9) break;
      if (x < lv.road.goal * 0.12 || x > lv.road.goal * 0.9) continue;
      if (Math.abs(x - this.cityEvent.at) < 34 || this.inZone(x, 34)) continue;
      if (this.gates.some((g) => x > g.x - 30 && x < g.x + 18)) continue;
      if (Math.random() > 0.42) continue;
      this.drop('boost', x, Math.floor(Math.random() * 3));
      boostCount++;
    }

    // 暴雪关中途大雪堆
    if (this.cityEvent.type === 'plow') {
      this.snowWall = this.props.snowwall.clone();
      this.snowWall.position.set(this.cityEvent.at + 10, 0, 0);
      this.road.scene.add(this.snowWall);
    } else {
      this.snowWall = null;
    }

    const wNow = this.mainWeather ? WEATHERS[this.mainWeather] : null;
    this.lvNameFull = `${wNow ? `${wNow.icon} ${wNow.name} · ` : `${lv.weatherIcon} `}${lvName(lv)} · ${lv.task?.name || lv.weather}`;
    this.lvNameShort = `${wNow ? `${wNow.icon} ` : `${lv.weatherIcon} `}${lv.scene || lv.place}`;
    this.applyLvName();
    this.updateStarHud();
  }

  // 窄屏只留天气图标和场景名，完整标题放 title 里；顶部栏两行排，气泡跟着栏底走
  applyLvName() {
    const el = $('#advLvName');
    if (!el || !this.lvNameFull) return;
    el.textContent = window.innerWidth <= 620 ? this.lvNameShort : this.lvNameFull;
    el.title = this.lvNameFull;
  }

  fitTop() {
    const ui = $('#advUI');
    const bar = $('#advTopBar');
    if (!ui || !bar) return;
    const bottom = bar.getBoundingClientRect().bottom;
    if (bottom > 0) ui.style.setProperty('--advTopH', `${Math.round(bottom + 10)}px`);
  }

  /* ---------- 每种车的专属场景：一关遇到两次 ---------- */
  setupZones(lv) {
    const sp = SPECIALS[this.carMeta.id];
    this.sp = sp;
    this.zones = [0.2, 0.72].map((k) => {
      const at = Math.round(lv.road.goal * k);
      const z = { at, end: at + (sp.length || 12), started: false, done: false, group: null };
      if (sp.kind === 'river') {
        z.group = makeRiver(sp.length);
        z.group.position.x = at;
        for (let i = 0; i < 10; i++) this.drop('star', at + 14 + i * 13, [1, 1, 2, 2, 1, 0, 0, 1, 2, 1][i]);
      } else if (sp.kind === 'slalom') {
        z.group = new THREE.Group();
        for (let i = 0; i < 6; i++) {
          const lane = [1, 0, 1, 2, 1, 0][i];
          const gate = makeSpecialProp('gate');
          gate.position.set(at + 16 + i * 24, 0, laneZ(lane));
          z.group.add(gate);
          this.drop('star', at + 16 + i * 24, lane);
        }
      } else {
        z.group = makeSpecialProp(sp.prop);
        z.group.position.x = at + sp.ahead;
      }
      this.road.scene.add(z.group);
      return z;
    });
    // 城市突发事故：按地理映射表随机抽，位置避开车辆专属场景，同城连续两局不重复
    const eventBlock = this.zones.flatMap((z) => (sp.kind === 'stop' ? [z.at - 40, z.at, z.end] : [z.at, z.end]));
    this.cityEvent = pickCityEvent(this.mainWeather || lv.id, account.lastWeatherEvent, lv.road.goal, eventBlock, account.gears);
    account.lastWeatherEvent = this.cityEvent.id;
    persistAccount();
    const edge = LANE * 1.5 + 2.2;
    const avoidAll = (x) => this.inZone(x, sp.kind === 'river' ? 24 : 28) || Math.abs(x - this.cityEvent.at) < 42;
    this.structures = addRoadStructures(this.road.scene, lv, edge, avoidAll);
    this.landmarks = addLandmarks(this.road.scene, lv.theme.sceneryType, lv.road.goal, edge, (x) => this.inZone(x, sp.kind === 'river' ? 20 : 24) || this.structures.blocked(x), true, lv.theme.region, this.road.spots, lv.theme.landmarkSpec);

    this.gates = this.structures.gates;
    // 若随机位置恰好落在红绿灯/收费站等闸口旁，在安全区间内往前或往后挪开一点
    const evLo = Math.round(lv.road.goal * 0.32), evHi = Math.round(lv.road.goal * 0.68);
    for (let k = 0; k < 8 && this.gates.some((g) => Math.abs(g.x - this.cityEvent.at) < 45); k++) {
      const dir = this.cityEvent.at < lv.road.goal * 0.5 ? 1 : -1;
      let next = this.cityEvent.at + dir * 55;
      if (next < evLo || next > evHi) next = this.cityEvent.at - dir * 55;
      this.cityEvent.at = Math.max(evLo, Math.min(evHi, next));
    }
    // 路上的小车全部同方向开，会等红灯、会让路
    this.traffic = new Traffic({
      scene: this.road.scene,
      laneZ,
      speed: lv.road.speed,
      gates: this.gates,
      hidden: (x) => this.inZone(x, 18) || Math.abs(x - this.cityEvent.at) < 26 || x > lv.road.goal - 20,
      blocked: (lane, x) => this.items.some((i) => !i.hit && i.type !== 'star' && i.type !== 'boost' && !FRUITS[i.type] && i.lane === lane && i.x > x - 3 && i.x < x + 16),
      bonus: (lane, x) => this.items.some((i) => !i.hit && (i.type === 'star' || !!FRUITS[i.type]) && i.lane === lane && i.x > x - 4 && i.x < x + 24),
    });
  }

  inZone(x, pad = 0) {
    return this.zones.some((z) => x > z.at - pad && x < z.end + pad);
  }

  startStop(z) {
    z.started = true;
    this.bubble(this.sp.prompt);
    this.eventState = { active: true, taps: 0, need: 3, zone: z };
    if (this.sp.turn) this.yaw = Math.PI;
    $('#advEvBtn').textContent = `${this.sp.label} (3)`;
    $('#advEv').hidden = false;
  }

  tapSpecial() {
    const st = this.eventState;
    const z = st.zone;
    const { prop, label } = this.sp;
    const n = ++st.taps;
    const parts = z.group.userData.parts;
    this.actWant = 1;
    if (prop === 'pit') { parts[n - 1].visible = true; sfx.snow(); }
    else if (prop === 'cars') { sfx.honk(); z.aside = n; }
    else if (prop === 'log') { z.lift = n; sfx.whoosh(); }
    else if (prop === 'boulder') { this.shift = (n / 3) * LANE; sfx.click(); }
    else if (prop === 'cat') sfx.whoosh();
    else { z.shrink = 1 - n / 3; sfx.snow(); }
    this.puff(z.group.position.x, 0.6, 0, 6, 0xe9e4d6);
    if (n < st.need) { $('#advEvBtn').textContent = `${label} (${st.need - n})`; return; }
    st.active = false;
    z.wait = 0.9; // 抬一下看完就收回来，不让云梯长时间立在路上
    $('#advEv').hidden = true;
  }

  // 专属场景的动画和收尾
  updateZones(dt) {
    const ease = 1 - Math.exp(-dt * 4);
    for (const z of this.zones) {
      const g = z.group;
      const parts = g.userData.parts;
      if (this.sp.kind === 'river') {
        g.userData.waves.position.x = Math.sin(this.time * 0.8) * 1.5;
        g.userData.ducks.forEach((d, i) => { d.position.y = WATER_Y + Math.sin(this.time * 2 + i) * 0.1; d.rotation.y = Math.sin(this.time * 0.5 + i) * 0.7; });
      }
      if (this.sp.kind !== 'stop') {
        if (!z.started && this.x > z.at - 22) { z.started = true; this.bubble(this.sp.prompt); say(`adv_sp_${this.carMeta.id}`); }
        if (!z.done && this.x - this.carMeta.len > z.end) { z.done = true; sfx.ding(); say(`adv_sp_${this.carMeta.id}_ok`); this.bubble('太棒啦，继续前进！'); }
        continue;
      }
      if (z.shrink !== undefined) { const k = THREE.MathUtils.lerp(g.scale.y, Math.max(z.shrink, 0.001), ease); g.scale.set(k, k, k); g.visible = k > 0.03; }
      if (z.aside) parts.forEach((m, i) => { const s = i === 0 ? -1 : 1; m.position.z += (s * (4.2 + z.aside * 2.2 + (i === 1 ? 2.6 : 0)) - m.position.z) * ease; m.position.x += (i * 3.2 - m.position.x) * ease; });
      if (z.lift) {
        const m = parts[0];
        const away = z.done || (z.wait !== undefined && z.wait < 0.9);
        m.position.y += (z.lift * 1.3 - m.position.y) * ease * 0.6;
        m.position.z += ((away ? -19 : 0) - m.position.z) * ease * 0.5;
        this.drawCable(z.done ? null : m);
      }
      if (this.sp.prop === 'cat' && !z.done) parts[0].rotation.y = Math.sin(this.time * 2) * 0.3;
      if (z.wait === undefined || z.done) continue;
      z.wait -= dt;
      if (z.wait > 0) continue;
      if (this.actWant) {
        this.actWant = 0;
        this.yaw = 0;
        if (this.sp.prop === 'cat') { parts[0].visible = false; this.puff(g.position.x, 8.8, 0, 12, 0xffc928); }
      }
      if (this.actQ > 0.06 || Math.abs(this.yawNow || 0) > 0.06) continue;
      z.done = true;
      if (this.sp.prop === 'boulder') { this.lane = 2; this.shift = 0; }
      sfx.ding();
      this.bubble('太棒啦，继续前进！');
      say(`adv_sp_${this.carMeta.id}_ok`);
      this.stars += 3; // 帮了大忙，奖励 3 颗星
      this.updateStarHud();
    }
  }

  drawCable(log) {
    if (!this.cable) {
      this.cable = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 6), new THREE.MeshBasicMaterial({ color: 0x17161d }));
      this.road.scene.add(this.cable);
    }
    this.cable.visible = !!log;
    if (!log) return;
    const a = this.rig.builders.find((b) => b.id === 'hook').group.getWorldPosition(new THREE.Vector3());
    const b = log.getWorldPosition(new THREE.Vector3());
    b.y += 1.5;
    const d = b.clone().sub(a);
    this.cable.position.copy(a).addScaledVector(d, 0.5);
    this.cable.scale.y = d.length();
    this.cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  }

  puff(x, y, z, n, color) {
    this.puffGeo ||= new THREE.SphereGeometry(0.3, 8, 6);
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(this.puffGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }));
      m.position.set(x + (Math.random() - 0.5) * 2, y, z + (Math.random() - 0.5) * 2.6);
      this.road.scene.add(m);
      this.puffs.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 4, 2 + Math.random() * 4, (Math.random() - 0.5) * 7), life: 0.8 });
    }
  }

  /* ---------- 红绿灯、收费站、隧道、车祸：英语启蒙小课堂 ---------- */
  // 闸口图标：让孩子一眼知道现在在哪儿
  gatePic(gate) {
    return { trafficLight: '🚦', tollIn: '🛣️', tollOut: '🚪', tunnel: '🚇', accident: '🚓', robot: '🤖', hospital: '🚑' }[gate.kind] || '🚦';
  }

  startAsk(gate) {
    if (gate.kind === 'robot') { this.startRobot(gate); return; }
    if (gate.kind === 'math') { this.startMath(gate); return; }
    if (gate.kind === 'hospital') { this.startAmbCall(gate); return; }
    if (gate.kind === 'sign' || gate.kind === 'color') { this.startSignGate(gate); return; }
    // 每种关卡有好几套题：每次随机换一套，同一局里不连着重复，让孩子多学几个单词
    this.quizSeen ||= {};
    if (GATE_SETS[gate.kind]) {
      const set = pickGateSet(gate.kind, this.quizSeen[gate.kind]);
      this.quizSeen[gate.kind] = set.id;
      this.gateSet = set;
    }
    this.gateStep = 0;
    this.startWordGate(gate);
  }

  // 连对横幅与点错后的短锁定，打断挨个点一遍的穷举
  flashCombo(text) {
    const el = $('#advCombo');
    if (!el) return;
    el.textContent = text;
    el.hidden = false;
    clearTimeout(this._comboT);
    this._comboT = setTimeout(() => { el.hidden = true; }, 2200);
  }

  coolCards(cards, ms = 1050) {
    cards.forEach((c) => c.classList.add('cool'));
    clearTimeout(this._coolT);
    this._coolT = setTimeout(() => cards.forEach((c) => c.classList.remove('cool')), ms);
  }

  startRobot(gate) {
    const q = pickRobotQuiz(gate.wordId);
    q.askLine = `en_robot_ask_${q.target.id}`;
    this.startWordQuiz(q, {
      gate, pic: '🤖', wait: 1.6,
      onRight: (w, clean) => { this.stars += clean ? 2 : 1; this.updateStarHud(); },
    });
  }

  // 闸口英语题：按掌握度从「看图听音」逐步过渡到「认词 / 听音选词」
  startWordGate(gate) {
    const set = this.gateSet || pickGateSet(gate.kind);
    const step = set && set.steps[this.gateStep];
    if (!step) { gate.open = true; this.ask = null; return; }
    const q = pickWordQuiz(step.target, step.pool, step.ask);
    q.askLine = step.askLine;
    this.startWordQuiz(q, {
      gate, step, pic: this.gatePic(gate), wait: step.wait,
      onRight: (w, clean) => {
        if (clean) this.stars++;
        this.updateStarHud();
        if (step.card !== undefined) $('#advPass').hidden = !step.card;
        if (step.headlamp) this.headlamp = true;
        if (step.tow) gate.tow = true;
        if (step.light) gate.light = step.light;
      },
    });
  }

  /* ---------- 英语小考：一次答对满星，点错分级提示、逐步从看图过渡到认字 ---------- */
  startWordQuiz(q, { gate = null, step = null, pic = '🤖', wait = 1.6, onRight = null } = {}) {
    this.ask = { gate: gate || { open: false }, mode: 'word', step, wait: 0 };
    let wrong = 0;
    // 0 = 初学（图 + 自动连读）；1 = 认词（看中文选词 / 看词选图轮换）；2 = 掌握（听音选词 / 看词选图 / 看中文选词轮换）
    // 错过的词会把掌握度拉回来一点，连对 2 次才稳；避免点错几次也直接跳到「掌握」阶段
    const rawMastery = account.wordMastery[q.target.word] || 0;
    const wrongCount = account.wordWrong?.[q.target.word] || 0;
    const streak = account.wordStreak?.[q.target.word] || 0;
    const mastery = Math.max(0, rawMastery - wrongCount * 2);
    const turn = this.wordTurn = (this.wordTurn || 0) + 1;
    const kind = mastery >= 4 && streak >= 2 ? ['listen', 'word2pic', 'zh2en'][turn % 3]
      : mastery >= 2 ? ['zh2en', 'word2pic'][turn % 2] : 'pic2word';
    const picOnly = kind === 'word2pic';
    const hideIcon = !picOnly && kind !== 'pic2word';
    $('#advRobotPic').textContent = pic;
    const head = $('#advRobotText');
    head.classList.toggle('wordBig', picOnly);
    head.textContent = picOnly ? `${q.target.word} 是哪张图？`
      : kind === 'listen' ? '听一听，选出正确的英语单词！'
      : kind === 'zh2en' ? (q.target.zh ? `${q.target.zh} 用英语怎么说？` : q.ask) : q.ask;
    const cards = q.choices.map((w) => {
      const b = document.createElement('button');
      b.className = `robotCard${hideIcon ? ' noIcon' : ''}${picOnly ? ' picOnly' : ''}`;
      b.dataset.ok = w.id === q.target.id ? '1' : '';
      const s = document.createElement('span');
      s.textContent = w.icon;
      b.append(...(picOnly ? [s] : [s, w.word]));
      b.onclick = () => {
        if (this.paused || !this.ask || this.ask.wait || b.classList.contains('dimmed') || b.classList.contains('cool')) return;
        if (w.id === q.target.id) {
          this.ask.wait = wait;
          $('#advRobot').hidden = true;
          sfx.ding();
          recordWord(w.word);
          this.bubble(wrong === 0 ? `一次答对！${w.okText}` : w.okText);
          say(w.okLine);
          onRight?.(w, wrong === 0);
          return;
        }
        wrong++;
        recordWordWrong(q.target.word);
        sfx.nope();
        b.classList.add('dimmed');
        this.coolCards(cards);
        opts.forEach((o) => o.classList.remove('reading'));
        if (wrong === 1) {
          // 第 1 次点错：灰掉这个选项，并让孩子再听一次正确的词
          say(q.target.soundLine);
          this.bubble(`那是 ${w.word}（${w.zh}），再听一遍，找「${q.target.zh}」！`);
        } else {
          say(w.soundLine);
          this.bubble(`那是 ${w.word}（${w.zh}），正确答案是 ${q.target.word}！`);
          cards.find((c) => c.dataset.ok === '1')?.classList.add('glow');
        }
      };
      return b;
    });
    // 每个选项上面一个喇叭：想听哪个点哪个；「看词选图」不给选项喇叭，免得一听就知道答案
    const opts = cards.map((card, i) => {
      const box = document.createElement('div');
      box.className = 'robotOpt';
      if (!picOnly) {
        const ear = document.createElement('button');
        ear.className = 'optSay';
        ear.type = 'button';
        ear.textContent = '🔊';
        ear.setAttribute('aria-label', `听 ${q.choices[i].word}`);
        ear.onclick = () => { if (!this.paused && this.ask && !this.ask.wait) read(i, false); };
        box.append(ear);
      }
      box.append(card);
      return box;
    });
    // 初学自动连读三个选项；熟悉后只念题干或目标词，逼着认字 / 听音 / 看图
    const read = (i, goOn) => {
      opts.forEach((o, k) => o.classList.toggle('reading', k === i));
      say(q.choices[i].soundLine, { then: () => {
        opts[i].classList.remove('reading');
        if (goOn && i + 1 < opts.length && this.ask?.gate === (gate || this.ask.gate) && !this.ask.wait && !this.paused) read(i + 1, true);
      } });
    };
    const readAll = () => {
      opts.forEach((o) => o.classList.remove('reading'));
      if (kind === 'listen') {
        say('adv_en_listen_q', { then: () => { if (!isMuted() && this.ask?.mode === 'word' && !this.ask.wait && !this.paused) say(q.target.soundLine); } });
      } else if (kind === 'word2pic') {
        say(q.target.soundLine); // 读英文词，孩子看词找对应的图
      } else if (kind === 'zh2en') {
        say(q.askLine || q.target.soundLine);
      } else {
        say(q.askLine, { then: () => { if (!isMuted() && this.ask && this.ask.mode === 'word' && !this.ask.wait && !this.paused) read(0, true); } });
      }
    };
    this.ask.readAll = readAll;
    $('#advRobotAgain').onclick = () => { if (!this.paused && this.ask && !this.ask.wait) readAll(); };
    $('#advRobotCards').replaceChildren(...opts);
    $('#advRobot').hidden = false;
    $('#advBubble').hidden = true;
    readAll();
  }

  startMath(gate, opts = {}) {
    const bump = !!opts.bump;
    // 连错降档后先来一道熟题（1 级加法）恢复信心，答对就回到正常出题
    const review = !!account.mathReview && !bump;
    const q = review ? makeMathQuiz(1, { bump, forceKind: 'add' }) : makeMathQuiz(account.mathLevel, { bump });
    this.ask = { gate, mode: 'math', wait: 0, bump, kind: q.kind, review };
    let wrong = 0;
    const ICON = { compare: '⚖️', word: '📖', make10: '🔟' };
    $('#advMathPic').textContent = q.kind === 'add' || q.kind === 'sub' ? q.item.icon : (ICON[q.kind] || q.item.icon);
    $('#advMathText').textContent = q.prompt;
    $('#advMathEq').textContent = q.equation; // 大字算式是主角，点数只作佐证
    $('#advMathDots').innerHTML = q.dots;
    const cards = q.choices.map((val) => {
      const b = document.createElement('button');
      b.className = `mathCard${q.numeric ? '' : ' mathSym'}`;
      b.dataset.ok = val === q.ans ? '1' : '';
      const s = document.createElement('span');
      s.textContent = String(val);
      b.append(s, q.numeric ? `${val} 个` : '');
      b.onclick = () => {
        if (this.paused || !this.ask || this.ask.wait || b.classList.contains('dimmed') || b.classList.contains('cool')) return;
        if (val === q.ans) {
          this.ask.wait = 1.6;
          $('#advMath').hidden = true;
          sfx.ding();
          recordMath(true, q.kind, q);
          if (this.ask?.review || review) {
            account.mathReview = false;
            persistAccount();
          }
          if (wrong === 0) this.mathCombo = (this.mathCombo || 0) + 1;
          else { this.mathCombo = 0; this.mathDouble = false; }
          const clean = wrong === 0;
          let reward = bump ? (clean ? 1 : 0) : (clean ? 5 : 1);
          if (this.mathDouble && !bump && clean) { reward *= 2; this.mathDouble = false; }
          if (!bump && this.mathCombo >= 3) {
            this.mathCombo = 0;
            this.mathDouble = true;
            this.flashCombo('🔥 小小算数家！连对三题，下题星星翻倍！');
            say('adv_math_combo');
          }
          this.stars += reward;
          this.updateStarHud();
          if (!bump) this.magnetUntil = (this.time || 0) + 8;
          const extra = review ? '熟题找回感觉啦！' : '';
          this.bubble(`${extra}${wrong === 0 ? '一次算对' : '算对啦'}！奖励 ${reward} 颗星${bump ? '' : '和超级磁铁'}！`);
          return;
        }
        wrong++;
        recordMath(false, q.kind, q);
        this.mathCombo = 0;
        this.mathDouble = false;
        sfx.nope();
        b.classList.add('dimmed');
        this.coolCards(cards);
        this.bubble(wrong === 1 ? '差一点点，再看一眼算式，重新算一算哦！' : '再仔细算一算，这次一定能对！');
        say('adv_math_no');
        if (wrong >= 2) cards.find((c) => c.dataset.ok === '1')?.classList.add('glow');
      };
      return b;
    });
    $('#advMathCards').replaceChildren(...cards);
    $('#advMath').hidden = false;
    $('#advBubble').hidden = true;
    const line = review ? 'adv_math_review'
      : bump ? 'adv_bump_math_tell'
      : q.kind === 'make10' ? 'adv_math_kind_make10'
      : q.kind === 'compare' ? 'adv_math_kind_compare'
      : q.kind === 'word' ? 'adv_math_kind_word'
      : 'adv_math_tell';
    say(line);
  }

  /* ---------- 路牌/彩虹门：看路牌、认数字与颜色 ---------- */
  startSignGate(gate) {
    const color = gate.kind === 'color';
    this.ask = { gate, mode: color ? 'color' : 'sign', wait: 0 };
    let target, choices, board;
    if (color) {
      target = gate.color === 'green' ? 'green' : 'red';
      choices = shuffle(['red', 'green', 'blue']);
      board = `<div class="signColorWord">${target === 'red' ? 'Red' : 'Green'}</div>`;
      $('#advSignIcon').textContent = '🌈';
      $('#advSignText').textContent = `${target === 'red' ? 'Red' : 'Green'} 是哪个颜色？`;
    } else {
      target = gate.ask === 'road' ? gate.road : gate.speed;
      const others = new Set([target]);
      if (gate.ask === 'road' && gate.speed !== target) others.add(gate.speed);
      if (gate.ask !== 'road' && gate.road !== target) others.add(gate.road);
      while (others.size < 3) {
        const d = target + Math.floor(Math.random() * 5) - 2;
        if (d > 0 && d <= 9) others.add(d);
      }
      choices = shuffle([...others]).slice(0, 3);
      board = `<div class="signTiles">
        <div class="signTile signSpeed"><small>限速</small><b>${gate.speed}</b></div>
        <div class="signTile signRoad"><small>号路口</small><b>${gate.road}</b></div>
      </div>`;
      $('#advSignIcon').textContent = '🚧';
      $('#advSignText').textContent = gate.ask === 'road' ? '路牌写着：几号路口？' : '路牌写着：限速是几？';
    }
    $('#advSignBoard').innerHTML = board;
    const cards = choices.map((val) => {
      const b = document.createElement('button');
      b.className = `robotCard${color ? ' colorCard' : ' numCard'}`;
      b.dataset.ok = val === target ? '1' : '';
      if (color) {
        b.style.background = { red: '#ff6b6b', green: '#58c96b', blue: '#5b9df0' }[val];
        b.innerHTML = `<span>${val === 'red' ? 'Red' : val === 'green' ? 'Green' : 'Blue'}</span>`;
      } else {
        b.append(String(val));
      }
      b.onclick = () => {
        if (this.paused || !this.ask || this.ask.wait || b.classList.contains('dimmed') || b.classList.contains('cool')) return;
        if (val === target) {
          this.ask.wait = color ? 0.8 : 1.4;
          $('#advSign').hidden = true;
          sfx.ding();
          this.stars++;
          this.updateStarHud();
          if (color) recordWord(target === 'red' ? 'Red' : 'Green');
          this.bubble(color
            ? (target === 'red' ? '对啦！Red 就是红色，红色门打开啦！' : '对啦！Green 就是绿色，绿色门打开啦！')
            : `对啦！${gate.ask === 'road' ? `${gate.road} 号路口` : `限速 ${gate.speed}`}，看清楚再走！`);
          say(color ? 'adv_color_ok' : 'adv_sign_ok');
          return;
        }
        if (color) recordWordWrong(target === 'red' ? 'Red' : 'Green');
        sfx.nope();
        b.classList.add('dimmed');
        this.coolCards(cards);
        this.bubble(color ? '再看清楚单词，Red 是红色，Green 是绿色！' : '再看看路牌上的数字，别着急！');
        say(color ? 'adv_color_wrong' : 'adv_sign_wrong');
        if (cards.filter((c) => c.classList.contains('dimmed')).length >= 2) cards.find((c) => c.dataset.ok === '1')?.classList.add('glow');
      };
      return b;
    });
    $('#advSignCards').replaceChildren(...cards);
    $('#advSign').hidden = false;
    $('#advBubble').hidden = true;
    say(color ? 'adv_color_ask' : 'adv_sign_ask');
  }

  // 撞到路上的障碍：这次来英语单词，下次来数学题，轮着学一点再出发
  startBumpQuiz(type) {
    const wordId = { log: 'wood', sand: 'sand', hay: 'hay', ice: 'ice', hail: 'ice', snowball: 'snow', snowpile: 'snow' }[type];
    this.bumpQuizN = (this.bumpQuizN || 0) + 1;
    if (!wordId || this.bumpQuizN % 2 === 0) {
      this.startMath({ open: false }, { bump: true });
      return;
    }
    const target = pickWordQuiz(wordId, HAZARD_WORDS);
    const ask = `撞到${target.target.zh}啦！${target.target.zh}用英语怎么说？`;
    const q = { ...target, ask, askLine: 'en_bump_tell' };
    this.startWordQuiz(q, {
      pic: target.target.icon, wait: 1.6,
      onRight: (w, clean) => {
        if (clean) this.stars++;
        this.updateStarHud();
        this.bubble(clean ? `${target.target.okText} 奖励 1 颗星！` : target.target.okText);
      },
    });
  }

  /* ---------- 急救送医：打电话 → 救护车跟上 → 点车道真实开路 → 开到医院 ---------- */
  startAmbCall(gate) {
    this.fork = { gate, step: 0, total: 3, timeLeft: 45, phase: 'call', group: null, spots: [], arriveX: 0, wait: 0, slip: 0 };
    this.ask = { gate, mode: 'ambcall', wait: 0 };
    $('#advFork').hidden = true;
    const veteran = (account.ambDone || 0) > 0;
    $('#advCallAmbText').textContent = veteran
      ? '有居民脚受伤啦！你在小镇救过伤员，快叫救护车带路！'
      : '有居民脚受伤啦！先打电话叫救护车吧！';
    $('#advCallAmb').hidden = false;
    this.bubble('前面有居民脚受伤啦！先呼叫救护车！');
    say(veteran ? 'adv_amb_veteran' : 'adv_amb_call');
  }

  callAmbulance() {
    const f = this.fork;
    if (!f || f.phase !== 'call' || this.paused || this.ask?.mode !== 'ambcall') return;
    f.phase = 'escort';
    $('#advCallAmb').hidden = true;
    sfx.ring();
    this.spawnAmbulance();
    this.buildEscort(f);
    // 护送段专心开路，不被其它答题闸口、车流停靠或突发天气打断
    f.gate.open = true;
    for (const g of this.gates) if (!g.open && g.x < f.arriveX + 40) g.open = true;
    for (const z of this.zones) if (z.at < f.arriveX + 20) z.done = true;
    this.ask = null;
    $('#advFork').hidden = false;
    this.renderEscortHud();
    say('adv_escort_go');
    this.bubble('救护车跟上来啦！看路牌，把车开进安全车道给它开路！');
  }

  // 救护车从后方驶来，跟着主车一起走，而不是演完一段就消失
  spawnAmbulance() {
    const v = VEHICLES.find((x) => x.id === 'ambulance');
    if (!v || !this.road?.scene) return;
    const rig = v.build();
    setStorybookStyle(rig, true);
    const amb = rig.root;
    amb.scale.setScalar(0.85);
    amb.position.set(this.x - 22, 0, laneZ(2));
    this.road.scene.add(amb);
    this.ambulanceAct = { mesh: amb, follow: true };
  }

  // 路面上的真实障碍：冰面 / 施工锥筒 / 泥坑各堵两条车道，留一条安全道
  escortHazard(kind) {
    const g = new THREE.Group();
    if (kind === 'ice') {
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 3.7), new THREE.MeshBasicMaterial({ color: 0x9bdcff, transparent: true, opacity: 0.82, depthWrite: false }));
      sheet.rotation.x = -Math.PI / 2;
      sheet.position.y = 0.035;
      g.add(sheet);
      for (let i = 0; i < 3; i++) {
        const cube = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45 + (i % 2) * 0.2, 0), new THREE.MeshLambertMaterial({ color: 0xdff5ff }));
        cube.position.set(-2 + i * 2, 0.35, (i % 2 ? 1 : -1) * 0.9);
        g.add(cube);
      }
    } else if (kind === 'cone') {
      for (let i = 0; i < 3; i++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.52, 1.4, 10), new THREE.MeshLambertMaterial({ color: 0xff8030 }));
        cone.position.set(-2.4 + i * 2.4, 0.7, 0);
        g.add(cone);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.38, 0.28, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        band.position.set(-2.4 + i * 2.4, 0.9, 0);
        g.add(band);
      }
    } else {
      const mud = new THREE.Mesh(new THREE.CircleGeometry(1.9, 18), new THREE.MeshLambertMaterial({ color: 0x6f4f32 }));
      mud.rotation.x = -Math.PI / 2;
      mud.scale.set(1.8, 0.95, 1);
      mud.position.y = 0.03;
      g.add(mud);
      for (let i = 0; i < 3; i++) {
        const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 0), new THREE.MeshLambertMaterial({ color: 0x9c8b7a }));
        rock.position.set(-1.8 + i * 1.8, 0.3, (i % 2 ? 1 : -1) * 0.8);
        g.add(rock);
      }
    }
    return g;
  }

  escortBoard(text, color = '#e35b5b') {
    const tex = canvasTex(512, 180, (c) => {
      c.fillStyle = color;
      c.fillRect(0, 0, 512, 180);
      c.strokeStyle = '#ffffff';
      c.lineWidth = 10;
      c.strokeRect(8, 8, 496, 164);
      c.fillStyle = '#ffffff';
      c.font = '900 62px "Yuanti SC", "PingFang SC", sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(text, 256, 92);
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.0), new THREE.MeshBasicMaterial({ map: tex }));
    m.rotation.y = -Math.PI / 2;
    return m;
  }

  escortHospital() {
    const g = new THREE.Group();
    const pillarMat = new THREE.MeshLambertMaterial({ color: 0xf4efe3 });
    for (const z of [-7.6, 7.6]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 7.2, 10), pillarMat);
      p.position.set(0, 3.6, z);
      g.add(p);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.6, 16.2), pillarMat);
    beam.position.set(0, 7.2, 0);
    g.add(beam);
    const board = this.escortBoard('✚ Hospital 医院', '#e35b5b');
    board.scale.set(1.85, 1.25, 1);
    board.position.set(-0.4, 7.1, 0);
    g.add(board);
    // 路边医院小楼，让「送到医院」真的看得见
    const b = new THREE.Mesh(new THREE.BoxGeometry(10, 6.2, 7), new THREE.MeshLambertMaterial({ color: 0xfff5e8 }));
    b.position.set(5, 3.1, -13.5);
    g.add(b);
    const red = new THREE.MeshBasicMaterial({ color: 0xe35b5b });
    const crossA = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.6, 0.8), red);
    const crossB = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.8, 2.6), red);
    crossA.position.set(-0.2, 3.4, -13.5);
    crossB.position.set(-0.2, 3.4, -13.5);
    g.add(crossA, crossB);
    return g;
  }

  buildEscort(f) {
    const lv = LEVELS[this.levelIdx];
    const group = new THREE.Group();
    const base = Math.min(f.gate.x + 58, lv.road.goal - 220);
    const room = Math.max(46, Math.min(74, (lv.road.goal - base - 90) / 3));
    const kinds = shuffle(['ice', 'cone', 'mud']);
    const words = ['Hospital', 'Red Cross', 'Hospital'];
    const wordLines = ['en_word_hospital', 'en_word_red_cross', 'en_word_hospital'];
    const wordOkLines = ['en_word_hospital_ok', 'en_word_red_cross_ok', 'en_word_hospital_ok'];
    f.spots = [];
    for (let i = 0; i < 3; i++) {
      const x = base + i * room;
      const safe = Math.floor(Math.random() * 3);
      for (const l of [0, 1, 2]) {
        if (l !== safe) {
          const m = this.escortHazard(kinds[i]);
          m.position.set(x, 0, laneZ(l));
          group.add(m);
        }
      }
      // 安全车道地面绿色通行带 + 路牌，孩子看路牌自己把车开过去
      const safeStrip = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 3.6), new THREE.MeshBasicMaterial({ color: 0x8be6a8, transparent: true, opacity: 0.65, depthWrite: false }));
      safeStrip.rotation.x = -Math.PI / 2;
      safeStrip.position.set(x, 0.03, laneZ(safe));
      group.add(safeStrip);
      const board = this.escortBoard(`✚ ${words[i]}`, i === 1 ? '#2f6fc0' : '#e35b5b');
      board.position.set(x - 14, 2.7, laneZ(safe));
      group.add(board);
      f.spots.push({ x, safe, word: words[i], wordLine: wordLines[i], wordOkLine: wordOkLines[i], hit: false });
    }
    f.arriveX = base + 3 * room + 24;
    const hosp = this.escortHospital();
    hosp.position.set(f.arriveX + 14, 0, 0);
    group.add(hosp);
    f.group = group;
    this.road.scene.add(group);
  }

  renderEscortHud() {
    const f = this.fork;
    if (!f) return;
    $('#advForkTime').textContent = `⏱ ${Math.ceil(f.timeLeft)}`;
    $('#advForkSteps').innerHTML = Array.from({ length: f.total }, (_, i) => `<i class="${i < f.step ? 'on' : ''}"></i>`).join('');
  }

  updateEscort(dt) {
    const f = this.fork;
    if (!f || f.phase === 'call') return;
    if (f.phase === 'escort') {
      if (!f.done) f.timeLeft = Math.max(0, f.timeLeft - dt);
      $('#advForkTime').textContent = `⏱ ${Math.ceil(f.timeLeft)}`;
    }
    // 救护车跟着主车走；到达医院时开到门楼下停稳
    const a = this.ambulanceAct;
    if (a?.follow) {
      const tx = f.phase === 'arrive' ? f.arriveX + 16 : this.x - 14;
      const tz = f.phase === 'arrive' ? 0 : laneZ(this.lane);
      a.mesh.position.x += (tx - a.mesh.position.x) * Math.min(1, dt * 3.6);
      a.mesh.position.z += (tz - a.mesh.position.z) * Math.min(1, dt * 2.8);
      a.mesh.position.y = Math.sin(this.time * 18) > 0 ? 0.12 : 0;
    }
    if (f.slip > 0) {
      f.slip = Math.max(0, f.slip - dt);
      this.shift = Math.sin(f.slip * 22) * 1.5 * (f.slip / 0.7);
      if (!f.slip) this.shift = 0;
    }
    if (f.phase === 'arrive') {
      f.wait -= dt;
      if (f.wait <= 0) this.finishEscort();
      return;
    }
    if (f.phase !== 'escort') return;
    for (const s of f.spots) {
      if (s.hit || this.x < s.x) continue;
      s.hit = true;
      if (Math.abs(this.z - laneZ(s.safe)) < LANE * 0.62) {
        f.step++;
        recordWord(s.word);
        sfx.ding();
        this.renderEscortHud();
        this.bubble(`开路成功！沿着 ${s.word} 安全通过！`);
        say(s.wordOkLine);
      } else {
        f.timeLeft = Math.max(0, f.timeLeft - 4);
        this.v *= 0.55;
        f.slip = 0.7;
        sfx.nope();
        this.renderEscortHud();
        this.bubble('这段路不好走！快开到有医院路牌的安全车道！');
        say('adv_escort_hit');
      }
    }
    if (this.x >= f.arriveX) {
      f.phase = 'arrive';
      f.wait = 2.0;
      this.v = 0;
      this.bubble('到医院啦！救护车开进院子，医生马上来帮忙！');
      say('adv_escort_arrive');
      sfx.ding();
    }
  }

  finishEscort() {
    const f = this.fork;
    if (!f) return;
    const bonus = f.timeLeft > 0;
    if (bonus) { this.stars += 3; this.updateStarHud(); }
    const veteran = (account.ambDone || 0) > 0;
    if (veteran) { this.stars += 1; this.updateStarHud(); }
    const msg = (bonus ? '送到医院啦！按时送到，额外奖励 3 颗星！' : '送到医院啦！医生马上来帮忙，谢谢你！')
      + (veteran ? ' 小镇救援老手再加 1 颗星！' : '');
    this.bubble(msg);
    say(bonus ? 'adv_fork_bonus' : 'adv_fork_done');
    this.cleanupEscort();
  }

  cleanupEscort() {
    if (this.fork?.group) this.fork.group.removeFromParent();
    if (this.ambulanceAct?.follow) {
      this.ambulanceAct.mesh.removeFromParent();
      this.ambulanceAct = null;
    }
    this.fork = null;
    this.forkTurn = null;
    this.shift = 0;
    this.ask = null;
    $('#advFork').hidden = true;
    $('#advCallAmb').hidden = true;
  }

  updateAsk(dt) {
    const a = this.ask;
    if (!a) return;
    if (!a.wait) return;
    a.wait -= dt;
    if (a.wait > 0) return;
    if (a.mode === 'word' && a.step) {
      // 英语题一步步来：答完了看这一步要不要变灯 / 放行 / 接着问下一步
      if (a.step.open) { a.gate.open = true; this.ask = null; return; }
      this.gateStep++;
      this.startWordGate(a.gate);
      return;
    }
    if (a.mode === 'word') { a.gate.open = true; this.ask = null; return; }
    if (a.mode === 'math') { a.gate.open = true; this.ask = null; return; }
    if (a.mode === 'sign' || a.mode === 'color') { a.gate.open = true; this.ask = null; return; }
  }

  /* ---------- 路上的小车：跟车礼让，不撞开也不说教 ---------- */
  updateTraffic(dt, lv) {
    const hit = this.traffic.update(dt, {
      x: this.x, z: this.z, lane: this.lane, len: this.carMeta.len, half: this.carMeta.half,
      busy: this.busy || this.eventState.active,
      safe: !this.busy && !this.eventState.active && !this.ask && this.v > 3,
    });
    if (!hit) return;
    // 离前车太近就轻轻跟着慢下来，等它开走或让道，不推开别人
    this.v = Math.min(this.v, lv.road.speed * 0.2);
  }

  drop(type, x, lane) {
    const m = this.props[type].clone();
    m.position.set(x, 0, laneZ(lane));
    this.road.scene.add(m);
    this.items.push({ type, x, lane, m, hit: false });
  }

  steer(dir) {
    this.goTo(this.lane + dir);
  }

  tap(cx, cy) {
    if (this.phase === 'run') this.goTo(laneAt(this.road.camera, cx, cy, [0, 1, 2].map(laneZ), this.x));
  }

  goTo(to) {
    if (this.phase !== 'run' || this.eventState?.active || this.busy || this.ask) return;
    if (to < 0 || to > 2) { sfx.nope(); return; }
    this.fromLane = this.lane;
    this.lane = to;
    this.ring.userData.show(laneZ(to));
    sfx.pop();
  }

  updateStarHud() {
    $('#advStarText').textContent = `${this.stars}`;
  }
  updateFruitHud() {
    const el = $('#advFruit');
    if (!el) return;
    const icons = this.pickedFruits && this.pickedFruits.length
      ? this.pickedFruits.map((id) => FRUITS[id]?.icon || '').join('')
      : (this.runFruits || [this.fruitId]).map((id) => FRUITS[id]?.icon || '').join('');
    const ord = activeOrder();
    let text = `${icons} ${this.fruitCount}/3`;
    if (ord && ord.shop === 'fruit' && ord.stage === 'gather') {
      const got = ord.items.reduce((s, i) => s + Math.min(i.n, ord.gathered[i.id] || 0), 0);
      const total = ord.items.reduce((s, i) => s + i.n, 0);
      text += `  ·  📋 水果店 ${got}/${total}`;
    } else if (ord && ord.shop === 'bakery' && ord.stage === 'gather') {
      const got = ord.items.reduce((s, i) => s + Math.min(i.n, ord.gathered[i.id] || 0), 0);
      const total = ord.items.reduce((s, i) => s + i.n, 0);
      text += `  ·  📋 面包店 ${got}/${total}`;
    }
    el.textContent = text;
  }

  /* ---------- 途中突发天气：前兆 -> 临时换装备 -> 处置 -> 泥泞叫拖车 ---------- */
  // 天色/天空/雾色/太阳亮度一起压暗或恢复；k=1 正常，k 越小越阴沉
  weatherMood(k) {
    const sc = this.road?.scene;
    if (!sc) return;
    if (!this._roadBase) {
      const hemi = sc.children.find((o) => o.isHemisphereLight);
      this._roadBase = {
        bg: sc.background?.isColor ? sc.background.getHex() : null,
        fog: sc.fog?.color?.getHex ? sc.fog.color.getHex() : null,
        sun: this.road.sun ? this.road.sun.intensity : null,
        hemi: hemi ? hemi.intensity : null,
      };
    }
    const b = this._roadBase;
    const dark = 0.58 + 0.42 * k;
    if (b.bg != null && sc.background) sc.background.setHex(b.bg).multiplyScalar(dark);
    if (b.fog != null && sc.fog?.color) sc.fog.color.setHex(b.fog).multiplyScalar(dark);
    if (this.road.sun && b.sun != null) this.road.sun.intensity = b.sun * (0.66 + 0.34 * k);
    const hemi = sc.children.find((o) => o.isHemisphereLight);
    if (hemi && b.hemi != null) hemi.intensity = b.hemi * (0.78 + 0.22 * k);
  }

  applyWeatherVisual(particle) {
    if (!this.particles?.length) return;
    const pMat = this.particles[0].material;
    const sizes = {
      rain: { c: 0xb8dcff, x: 0.9, y: 1.4, z: 0.9 },
      hail: { c: 0xffffff, x: 2.2, y: 2.2, z: 2.2 },
      sand: { c: 0xe8c070, x: 1.1, y: 1.1, z: 1.1 },
      snow: { c: 0xffffff, x: 1.6, y: 1.6, z: 1.6 },
    };
    const s = sizes[particle] || sizes.rain;
    this._pBase = s;
    this._pOrig ||= { color: pMat.color.getHex(), opacity: pMat.opacity };
    pMat.color.setHex(s.c);
    pMat.opacity = 0.45; // 前兆时雨点还稀，2 秒内慢慢变密
    for (const m of this.particles) m.scale.set(s.x * 0.5, s.y * 0.5, s.z * 0.5);
    if (this.road?.scene?.fog) {
      this._fogNear ??= this.road.scene.fog.near;
      this._fogFar ??= this.road.scene.fog.far;
      if (particle === 'rain' || particle === 'snow') {
        this.road.scene.fog.near = Math.max(18, this._fogNear * 0.45);
        this.road.scene.fog.far = Math.max(65, this._fogFar * 0.62);
      }
    }
    this.weatherMood(0.9);
  }

  resetWeatherVisual() {
    if (this.particles?.length) {
      const pMat = this.particles[0].material;
      pMat.color.setHex(this._pOrig?.color ?? 0xcce8ff);
      pMat.opacity = this._pOrig?.opacity ?? 0.72;
      for (const m of this.particles) m.scale.set(1, 1, 1);
    }
    if (this.road?.scene?.fog && this._fogNear != null) {
      this.road.scene.fog.near = this._fogNear;
      this.road.scene.fog.far = this._fogFar;
    }
    this.weatherMood(1);
    this._fogNear = null;
    this._fogFar = null;
    this._roadBase = null;
  }

  startWeatherEvent() {
    const ev = this.cityEvent;
    this.eventDone = true;
    this.weatherEffectUntil = this.x + 350;
    // 雪堆等现场障碍始终摆在车头前方，避免专属场景停靠或提前刹车后车已越过障碍
    if (ev.type === 'plow' && this.snowWall) this.snowWall.position.set(this.x + 28, 0, 0);
    this.weatherBuffOk = false;
    this.hailGuard = false;
    this.applyWeatherVisual(ev.particle);
    this.eventState = { active: true, phase: 'preview', timer: 2.1, ev, taps: 0, need: ev.taps, progress: 0 };
    this.bubble(ev.warn);
    say(WARN_LINE[ev.particle] || 'wx_warn_rain');
    if (ev.buff === 'wind') sfx.gust(); else if (ev.buff === 'snow') sfx.snow(); else sfx.wind();
  }

  updateWeatherFrame(dt) {
    const st = this.eventState;
    if (!st || !st.active || st.phase !== 'preview') return;
    st.timer -= dt;
    // 前兆 2.1 秒：天色越压越暗、雨点由疏到密、横风越来越大
    st.progress = Math.min(1, (st.progress || 0) + dt / 2.1);
    const k = st.progress;
    if (this.particles?.length && this._pBase) {
      const pMat = this.particles[0].material;
      const s = this._pBase;
      pMat.opacity = 0.4 + 0.5 * k;
      for (const m of this.particles) m.scale.set(s.x * (0.45 + 0.85 * k), s.y * (0.45 + 0.85 * k), s.z * (0.45 + 0.85 * k));
    }
    this.weatherMood(0.92 - 0.24 * k);
    if (st.ev.buff === 'wind') this.shift = Math.sin(this.time * 4) * 1.15 * k;
    if (st.timer <= 0) this.showGearChoice();
  }

  showGearChoice() {
    const st = this.eventState;
    const ev = st.ev;
    const target = pickEventGear(ev, this.save.gears);
    if (!target) { this.startAction(); return; }
    st.phase = 'gear';
    st.gear = target;
    st.wrong = 0;
    const others = GEAR_ORDER.filter((g) => g !== target && GEARS[g].weather)
      .sort((a, b) => (this.save.gears.includes(a) ? 1 : 0) - (this.save.gears.includes(b) ? 1 : 0))
      .slice(0, 2);
    const ids = shuffle([target, ...others]);
    const cards = ids.map((gid) => {
      const g = GEARS[gid];
      const b = document.createElement('button');
      b.className = 'robotCard';
      b.dataset.ok = gid === target ? '1' : '';
      const img = document.createElement('img');
      img.src = this.gearIcons[gid]; img.alt = '';
      b.append(img, `${g.name} ${GEAR_EN[gid] || ''}`);
      b.onclick = () => {
        if (this.paused || st.phase !== 'gear' || b.classList.contains('dimmed') || b.classList.contains('cool')) return;
        if (gid === target) {
          $('#advGear').hidden = true;
          this.installWeatherGear(gid);
          this.startAction();
          return;
        }
        st.wrong++;
        this.bump = this.time; // 选错装备车晃一下，提示这不对路
        sfx.nope();
        b.classList.add('dimmed');
        this.coolCards(cards);
        say(g.wrongLine || 'en_robot_wrong');
        this.bubble(g.wrongHint || '这件装备先收好，看看天气需要什么！');
        if (st.wrong >= 2) cards.find((c) => c.dataset.ok === '1')?.classList.add('glow');
      };
      return b;
    });
    $('#advGearCards').replaceChildren(...cards);
    $('#advGear').hidden = false;
    $('#advBubble').hidden = true;
    say('wx_gear_ask');
  }

  // 不换装备也能硬着头皮开，只是路上会更费力（手点「慢行/稳住」次数更多、之后一段也慢一些）
  skipGear() {
    const st = this.eventState;
    if (!st || st.phase !== 'gear') return;
    $('#advGear').hidden = true;
    this.weatherBuffOk = false;
    this.bubble('不换装备也可以，不过要更用力稳住哦！');
    say('wx_gear_skip');
    this.startAction();
  }

  installWeatherGear(gid) {
    const ev = this.eventState?.ev;
    if (!this.installed.includes(gid)) this.installed.push(gid);
    this.unlockGear(gid);
    mountGear(this.rig, this.carMeta.id, this.installed);
    setStorybookStyle(this.rig, true);
    this.weatherBuffOk = true;
    this.shift = 0;
    // 每件装备都真的改变眼前的天气
    if (gid === 'fog_lamp' || ev?.buff === 'fog') {
      if (this.road?.scene?.fog && this._fogNear != null) {
        this.road.scene.fog.near = this._fogNear * 0.9;
        this.road.scene.fog.far = this._fogFar * 0.92;
      }
      this.weatherMood(0.96);
    }
    if (gid === 'canopy' && ev?.buff === 'hail') {
      this.hailGuard = true;
      for (let i = 0; i < 8; i++) this.puff(this.x - 1 + Math.random() * 2, 2.4 + Math.random(), this.z + (Math.random() - 0.5) * 3, 1, 0xffffff);
    }
    if (gid === 'rain_tire' || gid === 'wing' || gid === 'ballast' || gid === 'snorkel' || gid === 'chain') this.weatherMood(0.96);
    this.bubble(GEARS[gid].demoText);
    say(`adv_gear_${gid}`);
  }

  startAction() {
    const st = this.eventState;
    const ev = st.ev;
    const skillId = this.carMeta.skill.id;
    let need = this.weatherBuffOk ? Math.max(1, ev.taps - 1) : ev.taps;
    if (ev.type === 'plow' && skillId === 'strong') need = 1;
    else if (ev.type === 'blow' && skillId === 'clean') need = 1;
    else if (ev.type === 'plow' && !this.installed.includes('plow')) {
      this.installed.push('plow');
      this.unlockGear('plow');
      mountGear(this.rig, this.carMeta.id, this.installed);
      setStorybookStyle(this.rig, true);
    }
    if (ev.type === 'plow' && !this.snowWall && !this._snowCleared) {
      const wall = this.props?.snowwall?.clone();
      if (wall) { wall.position.set(this.x + 28, 0, 0); this.road.scene.add(wall); this.snowWall = wall; }
    }
    st.phase = 'action';
    st.taps = 0;
    st.need = need;
    $('#advEvBtn').textContent = `${ev.label} (${need})`;
    $('#advEv').hidden = false;
    this.bubble(this.weatherBuffOk && st.gear ? `${GEARS[st.gear].name}装好啦！${ev.prompt}` : ev.prompt);
    say(ev.line);
  }

  tapEvent() {
    const st = this.eventState;
    if (!st?.active) return;
    if (st.zone) { this.tapSpecial(); return; }
    if (st.phase !== 'action') return;
    const ev = st.ev;
    st.taps++;
    if (ev.type === 'plow') {
      sfx.snow();
      if (this.snowWall) this.snowWall.scale.multiplyScalar(0.68);
    } else if (ev.type === 'blow' || ev.type === 'warm') sfx.wind();
    else sfx.click();
    const left = Math.max(0, st.need - st.taps);
    if (left > 0) { $('#advEvBtn').textContent = `${ev.label} (${left})`; return; }
    $('#advEv').hidden = true;
    if (this.snowWall) { this.road.scene.remove(this.snowWall); this.snowWall = null; this._snowCleared = true; }
    sfx.ding();
    if (ev.stuck) { this.startStuck(); return; }
    this.endWeatherEvent();
  }

  /* ---------- 泥泞陷车 -> 叫清障车 ---------- */
  startStuck() {
    const st = this.eventState;
    st.phase = 'stuck';
    this.v = 0;
    this.bubble('哎呀，泥太深啦！车轮光打转开不动……');
    say('wx_stuck');
    $('#advTowBtn').textContent = '🚛 叫清障车来帮忙';
    $('#advTow').hidden = false;
  }

  startTow() {
    const st = this.eventState;
    if (st.phase !== 'stuck') return;
    st.phase = 'tow';
    st.towT = 0;
    $('#advTow').hidden = true;
    this.bubble('清障车来喽！挂好绳子，稳稳把车车拉出来！');
    say('wx_tow_go');
    const trackMat = new THREE.MeshBasicMaterial({ color: 0x6b4b2a, transparent: true, opacity: 0.55 });
    for (const dz of [-0.9, 0.9]) {
      const track = new THREE.Mesh(new THREE.BoxGeometry(38, 0.04, 0.45), trackMat);
      track.position.set(this.x + 18, 0.04, this.z + dz);
      this.road.scene.add(track);
      this.mudTracks.push(track);
    }
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(7.5, 2.2, 3.1), new THREE.MeshLambertMaterial({ color: 0xffcc33 }));
    body.position.set(0, 1.7, 0);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.7, 2.9), new THREE.MeshLambertMaterial({ color: 0xffe27a }));
    cab.position.set(2.1, 3.4, 0);
    const boom = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.5, 0.5), new THREE.MeshLambertMaterial({ color: 0x63707d }));
    boom.position.set(-1.6, 3.5, 0); boom.rotation.z = -0.35;
    g.add(body, cab, boom);
    for (const wx of [-2.3, 2.3]) for (const wz of [-1.5, 1.5]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.4, 12), new THREE.MeshLambertMaterial({ color: 0x22242c }));
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(wx, 0.75, wz);
      g.add(wheel);
    }
    g.position.set(this.x - 48, 0, this.z);
    this.road.scene.add(g);
    this.tow = { group: g, startX: this.x - 48, carStartX: this.x, rope: null };
  }

  updateTow(dt) {
    const st = this.eventState;
    if (!st || st.phase !== 'tow' || !this.tow) return;
    st.towT += dt;
    const t = Math.min(1, st.towT / 3.2);
    if (t < 0.45) {
      this.tow.group.position.x = this.tow.startX + 36 * (t / 0.45);
    } else {
      const pull = 34 * ((t - 0.45) / 0.55);
      this.x = this.tow.carStartX + pull;
      this.tow.group.position.x = this.tow.startX + 36 + pull;
    }
    if (!this.tow.rope && this.tow.group.position.x >= this.x - 12) {
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1, 6), new THREE.MeshBasicMaterial({ color: 0x5a4a32 }));
      this.road.scene.add(rope);
      this.tow.rope = rope;
    }
    if (this.tow.rope) {
      const a = this.tow.group.position.x + 2, b = this.x - this.carMeta.len;
      this.tow.rope.position.set((a + b) / 2, 2.0, this.z);
      this.tow.rope.scale.set(1, Math.max(0.1, b - a), 1);
      this.tow.rope.rotation.z = Math.PI / 2;
    }
    if (t >= 1) {
      this.road.scene.remove(this.tow.group);
      if (this.tow.rope) this.road.scene.remove(this.tow.rope);
      this.tow = null;
      if (this.stars > 0) { this.stars--; this.updateStarHud(); } // 绕路少拿一颗星，不失败
      this.bubble('拉出来啦！绕了一小段路，继续出发吧！');
      say('wx_tow_ok');
      this.endWeatherEvent();
    }
  }

  endWeatherEvent() {
    const st = this.eventState;
    const ev = st?.ev || this.cityEvent;
    st.active = false;
    st.phase = null;
    $('#advGear').hidden = true;
    $('#advTow').hidden = true;
    $('#advEv').hidden = true;
    // 装了装备/做完处置就恢复正常；没换装备硬开的话，天气还会影响接下来一段路
    const keep = !this.weatherBuffOk && !!ev?.buff && (this.weatherEffectUntil || 0) > this.x;
    if (!keep) {
      this.shift = 0;
      this.weatherEffectUntil = 0;
      this.hailGuard = false;
      this.resetWeatherVisual();
    } else {
      this.bubble('没换装备也开过来啦，接下来这段路要更小心哦！');
      say(ev?.doneLine);
      return;
    }
    if (!ev?.stuck) {
      this.bubble('太棒啦，继续前进！');
      say(ev?.doneLine);
    }
  }

  /* ---------- 4. 结算与徽章 ---------- */
  finishRoad() {
    this.v = 0;
    this.actWant = 0;
    const lv = LEVELS[this.levelIdx];
    const starRank = this.stars >= lv.road.stars ? 3 : this.stars >= Math.ceil(lv.road.stars * 0.6) ? 2 : 1;
    this.save.stars[lv.id] = Math.max(this.save.stars[lv.id] || 0, starRank);
    if (!this.save.badges.includes(lv.badge)) this.save.badges.push(lv.badge);
    if (this.levelIdx + 1 < LEVELS.length && this.save.unlocked < this.levelIdx + 2) {
      this.save.unlocked = this.levelIdx + 2;
    }
    const bonus = taskFit(lv, this.carMeta.id) ? 1 : 0;
    addStars(this.stars + bonus);
    this.persist();
    this.traffic.hide();

    this.ui('done');
    this.renderNodes(true);
    sfx.badge();
    // 出车一次，车会慢慢变旧
    const { id } = this.carMeta;
    const bad = recordTrip(id, this.rig.partIds);
    const stuck = !canDrive(id);
    $('#advDoneCare').hidden = !brokenParts(id).length;
    $('#advDoneCare').textContent = `🔧 ${brokenParts(id).map((p) => PARTS[p].name).join('、')}坏了，${stuck ? '要先修好才能再出门' : '还能跑，记得早点修'}`;
    say('adv_done', { then: () => { if (bad) say(stuck ? 'fix_big' : 'fix_small'); } });
    $('#advDoneBadge').textContent = `🏅 ${lv.badge}`;
    $('#advDoneTitle').textContent = `${this.driverLabel()}到达${lvName(lv)}啦！`;
    $('#advDoneStars').textContent = '★'.repeat(starRank) + '☆'.repeat(3 - starRank);
    $('#advDoneBonus').hidden = !bonus;
    $('#advDoneBonus').textContent = bonus ? `拿手车车奖励 +${bonus} ★` : '';
    $('#advDoneTip').textContent = `安全小贴士：${lv.tip}`;
    const hasNext = this.routePos + 1 < this.route.length || this.levelIdx < LEVELS.length - 1;
    $('#advNext').hidden = !hasNext;
    $('#advNext').textContent = this.routePos + 1 < this.route.length ? `下一站：${lvName(LEVELS[this.route[this.routePos + 1]])}` : '下一关';
  }

  /* ---------- 道具图鉴 ---------- */
  setPaused(on) {
    this.paused = !!on;
    $('#advPause').textContent = this.paused ? '▶' : '⏸';
    $('#advPauseBox').hidden = !this.paused;
    if (this.ask?.readAll && !this.ask.wait) { if (this.paused) hush(); else this.ask.readAll(); }
  }

  openDex() {
    if (this.phase === 'run' && !this.paused) { this.autoPaused = true; this.paused = true; }
    const grid = $('#advDexGrid');
    grid.replaceChildren(...GEAR_ORDER.map((id) => {
      const g = GEARS[id];
      const has = this.save.gears.includes(id);
      const b = document.createElement('button');
      b.className = `dexItem${has ? ' on' : ''}`;
      b.innerHTML = `<img src="${this.gearIcons[id]}" alt="" /><b>${has ? g.name : '未解锁'}</b><small>${has ? g.metaphor : g.weather}</small>`;
      b.onclick = () => {
        if (!has) { sfx.nope(); return; }
        sfx.pop();
        $('#advDexInfo').textContent = `${g.name}（${g.metaphor}）：${g.desc}`;
        say(`adv_gear_${id}`);
      };
      return b;
    }));
    $('#advDexInfo').textContent = `已收集 ${this.save.gears.length} / ${GEAR_ORDER.length} 件配件，点一点听听它的本领！`;
    $('#advDex').hidden = false;
  }

  /* ---------- 每帧更新 ---------- */
  frame(dt) {
    if (!this.road || !this.rig) return;
    if (this.paused) { this.renderer.render(this.road.scene, this.road.camera); return; }
    const lv = LEVELS[this.levelIdx];
    this.time = (this.time || 0) + dt;

    if (this.phase === 'run') {
      // 快到专属场景时自动回到中间车道，稳稳停在正前方
      const stop = !this.fork && this.sp.kind === 'stop' ? this.zones.find((z) => !z.done && this.x > z.at - 32) : null;
      this.busy = !!stop;
      if (stop && !stop.told) {
        // 先说清楚前面有事，再慢慢靠到中间
        stop.told = true;
        this.bubble(this.sp.prompt);
        say(`adv_sp_${this.carMeta.id}`);
      }
      if (stop) this.lane = 1;
      // 红灯和收费站：先慢下来，停稳了再问小司机该怎么做；前面有车就排在后头，不叠在一起
      const gate = this.fork ? null : this.gates.find((g) => !g.open && this.x > g.x - 62);
      let line = gate ? gate.x - 7 : 0;
      if (gate && this.traffic) {
        const ahead = this.traffic.cars.find((c) => !this.traffic.hidden(c.x)
          && Math.abs(c.z - this.z) < LANE * 0.7
          && c.x > this.x + 0.5 && c.x < gate.x + 2);
        if (ahead) {
          const queueLine = ahead.x - 2.5 - this.carMeta.front - 2;
          if (queueLine > this.x - 0.2 && queueLine < line) line = queueLine;
        }
      }
      if (gate && !gate.told) {
        gate.told = true;
        if (QUIZ_TELL[gate.kind]) { this.bubble(QUIZ_TELL[gate.kind][0]); say(QUIZ_TELL[gate.kind][1]); }
      }
      if (gate && !this.ask && this.x >= line - 0.4) this.startAsk(gate);
      this.updateAsk(dt);
      this.updateWeatherFrame(dt);
      this.updateTow(dt);
      this.updateEscort(dt);
      const holding = (this.eventState.active && this.eventState.phase !== 'preview') || !!this.ask || this.fork?.phase === 'arrive' || (stop && this.x >= stop.at - 0.3) || (gate && !gate.open && this.x >= line - 0.4);
      const inTunnel = this.gates.some((g) => g.kind === 'tunnel' && g.open && this.x >= g.x - 10 && this.x <= g.end + 4);
      if (this.beams) {
        this.beams.visible = this.headlamp;
        this.beams.position.set(this.x, 0, this.z);
      }
      if (this.headlamp && this.gates.some((g) => g.kind === 'tunnel' && g.open && this.x > g.end + 4)) this.headlamp = false; // 出了隧道再关灯
      const boosting = this.time < (this.boostUntil || 0);
      let targetV = holding ? 0 : lv.road.speed * (inTunnel ? 0.58 : boosting ? 1.38 : this.gentle ? 0.8 : 1);
      if (stop && !holding) targetV = Math.min(targetV, 3 + (stop.at - this.x) * 0.9);
      if (gate && !holding) targetV = Math.min(targetV, 2.5 + (line - this.x) * 0.6);
      if (this.eventState.phase === 'preview') {
        // 前兆 2.1 秒边变天边减速，稳稳停在事件点前，绝不停到雪堆后面
        const stopX = this.cityEvent.at - 18;
        targetV = Math.min(targetV, Math.max(0, (stopX - this.x) * 1.15));
      }
      // 没装对装备时，暴雨路滑降速、沙尘和团雾慢行，装好了就恢复；横风还会把车身推偏
      const evNow = this.eventState.ev;
      const inWeather = evNow && this.x < (this.weatherEffectUntil || 0);
      if (inWeather && !this.weatherBuffOk) {
        if (evNow.buff === 'rain') targetV *= 0.72;
        else if (evNow.buff === 'sand') targetV *= 0.84;
        else if (evNow.buff === 'fog') targetV *= 0.82;
        if (!this.forkTurn) {
          if (evNow.buff === 'wind') this.shift = Math.sin(this.time * 4) * (this.carMeta.skill.id === 'steady' ? 0.55 : 1.15);
          else if (evNow.buff === 'rain' || evNow.buff === 'fog') this.shift = Math.sin(this.time * 3.2) * 0.45;
          else if (evNow.buff === 'snow') this.shift = Math.sin(this.time * 2.6) * 0.3;
        }
      } else if (!inWeather && this.weatherEffectUntil && !this.eventState.active) {
        this.weatherEffectUntil = 0;
        this.shift = 0;
        this.hailGuard = false;
        this.resetWeatherVisual();
        this.bubble('天气过去啦，前面的路清楚多了！');
      }
      if (this.hailGuard && evNow?.buff === 'hail') {
        this.hailT = (this.hailT || 0) - dt;
        if (this.hailT <= 0) { this.hailT = 0.16; this.puff(this.x - 1 + Math.random() * 2, 2.6, this.z + (Math.random() - 0.5) * 2.6, 1, 0xffffff); }
      }
      // 同车道前面有小车：跟着它慢慢开，留足车距，不撞上去也不把它推开
      if (!holding && this.traffic) {
        const lead = this.traffic.cars
          .filter((c) => !this.traffic.hidden(c.x) && Math.abs(c.z - this.z) < LANE * 0.75 && c.x > this.x + 0.5 && c.x < this.x + 55)
          .sort((a, b) => a.x - b.x)[0];
        if (lead) {
          const safeX = lead.x - 2.5 - this.carMeta.front - 2;
          targetV = Math.min(targetV, Math.max(0, (safeX - this.x + 0.8) * 1.2));
        }
      }
      if (stop && !stop.started && this.x >= stop.at - 0.3) this.startStop(stop);
      this.v += (targetV - this.v) * (1 - Math.exp(-dt * 4));
      const prevX = this.x;
      this.x += this.v * dt;

      // 台风的呼呼声只是气氛，不会推车：车只听小司机的
      if (lv.road.wind && !this.eventState.active) {
        this.windTimer -= dt;
        if (this.windTimer <= 0) { this.windTimer = 5; sfx.gust(); }
      }

      // 前面有东西挡着自己这条道时，用小箭头指一条空车道
      const danger = (lv.road.wind || this.gentle) && !this.busy && !this.inZone(this.x, 14)
        && this.items.find((i) => !i.hit && i.type !== 'star' && i.type !== 'boost' && !FRUITS[i.type] && i.lane === this.lane && i.x > this.x + 4 && i.x < this.x + 55);
      this.safeStrip.visible = !!danger;
      if (danger) this.safeStrip.position.set(this.x + 12, 0, laneZ(this.lane === 1 ? 2 : 1));

      // 中途事件触发
      if (!this.eventDone && !this.eventState.active && !this.ask && !this.fork && this.x >= this.cityEvent.at - 30) {
        this.startWeatherEvent();
      }

      // 碰撞检测（超级磁铁激活时，自动吸取附近所有车道的星星和水果）
      const magnet = this.time < (this.magnetUntil || 0);
      for (const i of this.items) {
        if (i.hit) continue;
        const isBonus = i.type === 'star' || !!FRUITS[i.type] || i.type.startsWith('supply_');
        if (magnet && isBonus && i.x > this.x - 4 && i.x < this.x + 16) {
          i.m.position.lerp(new THREE.Vector3(this.x, 1.2, this.z), Math.min(1, dt * 10));
        }
        if (i.x < prevX - 1 || i.x > this.x + (magnet && isBonus ? 3.5 : 1.2)) continue;
        if (!(magnet && isBonus) && Math.abs(laneZ(i.lane) - this.z) > LANE * 0.55) continue;
        i.hit = true;
        if (i.type === 'star') {
          i.m.visible = false;
          this.stars++;
          this.combo = (this.combo || 0) + 1;
          if (this.combo === 3 || this.combo === 5 || this.combo === 8) {
            this.stars++;
            this.puff(this.x, 1.1, this.z, 10, 0xffe066);
            this.bubble(`连击 x${this.combo}！太棒啦！`);
          }
          this.updateStarHud();
          sfx.ding();
        } else if (FRUITS[i.type]) {
          i.m.visible = false;
          const f = FRUITS[i.type];
          this.fruitCount++;
          this.pickedFruits.push(i.type);
          this.combo = (this.combo || 0) + 1;
          if (this.fruitCount >= 3) {
            this.fruitCount = 0;
            this.pickedFruits = [];
            this.stars += 2;
            this.updateStarHud();
            sfx.ding();
            recordWord(f.word);
            this.bubble(f.comboText);
            say(f.comboLine);
          } else {
            sfx.pop();
            if (this.combo === 3 || this.combo === 5 || this.combo === 8) {
              this.stars++;
              this.updateStarHud();
              this.puff(this.x, 1.1, this.z, 10, 0xffe066);
              this.bubble(`连击 x${this.combo}！拾到${f.zh}！`);
            }
          }
          this.updateFruitHud();
        } else if (i.type.startsWith('supply_')) {
          i.m.visible = false;
          const id = i.type.slice(7);
          sfx.pop();
          recordWord(GOODS[id]?.en || id);
          say(GOODS[id]?.line);
          if (collectGood(id, 1)) {
            const n = needOf(id) - (activeOrder()?.gathered?.[id] || 0);
            this.bubble(n > 0 ? `为面包店装到 ${GOODS[id].zh}！还差 ${n}` : `面包店要的 ${GOODS[id].en} 装齐啦！`);
          } else this.bubble(`装到一箱 ${GOODS[id]?.en || id}！`);
          this.updateFruitHud();
        } else if (i.type === 'boost') {
          // 加速持续 10 秒，捡到就一路轻快向前冲
          this.boostUntil = this.time + 10;
          this.v = Math.max(this.v, lv.road.speed * 1.35);
          sfx.ding();
          this.puff(this.x - 1.2, 0.5, this.z, 14, 0x2ec4b6);
          this.bubble('加速带冲鸭！加速 10 秒，咻——！');
        } else if (i.type === 'puddle') {
          sfx.splash();
          this.puff(this.x - 1.5, 0.3, this.z, 10, 0x9bdcf7);
          if (this.carMeta.skill.id === 'water') {
            this.v = Math.min(this.v + 3.5, lv.road.speed * 1.25);
          }
        } else {
          i.m.visible = false;
          this.combo = 0;
          if (this.stars > 0) this.stars--;
          this.updateStarHud();
          this.bump = this.time;
          sfx.nope();
          this.bubble('没关系，车车稳稳的！');
          say('adv_bump');
          this.recentHits = this.recentHits.filter((t) => this.time - t < 12);
          this.recentHits.push(this.time);
          if (this.recentHits.length >= 2) this.gentle = true;
          // 撞到障碍就停下来学一点：英语单词和数学题轮着出
          if (!this.ask && !this.eventState.active && this.time - (this.lastBumpQuiz || -9) > 1.5) {
            this.lastBumpQuiz = this.time;
            this.startBumpQuiz(i.type);
          }
        }
      }

      if (this.x >= lv.road.goal) {
        this.finishRoad();
      }
    }

    if (this.phase === 'run') {
      this.updateZones(dt);
      this.structures.update(dt);
      this.updateTraffic(dt, lv);
      if (!this.eventState.active && this.time > this.bubbleUntil) $('#advBubble').hidden = true;
    }
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.life -= dt;
      p.v.y -= 9 * dt;
      p.m.position.addScaledVector(p.v, dt);
      p.m.material.opacity = Math.max(0, p.life);
      if (p.life <= 0) { this.road.scene.remove(p.m); p.m.material.dispose(); this.puffs.splice(i, 1); }
    }

    // 水里：车身浮在水面，螺旋桨转起来，车尾拖出水花
    const mid = (this.x || 0) - this.carMeta.len * 0.5;
    const inRiver = this.phase === 'run' && this.sp.kind === 'river' && this.zones.some((z) => mid > z.at && mid < z.end);
    this.sink = (this.sink || 0) + ((inRiver ? 1 : 0) - (this.sink || 0)) * (1 - Math.exp(-dt * 5));
    if (inRiver) {
      this.actWant = 1;
      if (Math.random() < dt * 22) this.puff((this.x || 0) - this.carMeta.len, 0.4, this.z, 1, 0xffffff);
      if (!this.wet) { this.puff(this.x, 0.5, this.z, 24, 0xd6f3ff); sfx.splash(); }
    } else if (this.wet) this.actWant = 0;
    this.wet = inRiver;
    this.actQ += (this.actWant - this.actQ) * (1 - Math.exp(-dt * (this.carMeta.id === 'fire' ? 5 : 3)));
    if (!this.actWant && this.actQ < 0.02) this.actQ = 0; // 收尾直接归零，平放不残留
    this.rig.act.fn(this.actQ, this.time, dt);
    this.yawNow = (this.yawNow || 0) + ((this.yaw || 0) - (this.yawNow || 0)) * (1 - Math.exp(-dt * 4));

    // 岔路选对后：车拐进选中的一侧再回主路，让选择看得见
    if (this.forkTurn) {
      this.forkTurn.t -= dt;
      const k = Math.max(0, this.forkTurn.t / 0.8);
      this.shift = Math.sin((1 - k) * Math.PI) * 2.4 * this.forkTurn.dir;
      if (this.forkTurn.t <= 0) { this.forkTurn = null; this.shift = 0; }
    }

    // 车辆姿态
    const wantZ = this.phase === 'run' ? laneZ(this.lane) + (this.shift || 0) : 0;
    const oldZ = this.z || 0;
    const steerRate = this.busy ? 2.2 : this.carMeta.skill.id === 'agile' ? 10 : 6.8;
    this.z = oldZ + (wantZ - oldZ) * (1 - Math.exp(-dt * steerRate));
    const side = dt ? (this.z - oldZ) / dt : 0;
    const moving = this.phase === 'run' ? Math.min(1, (this.v || 0) / 10) : 0;
    const hit = Math.max(0, 1 - (this.time - (this.bump || -9)) / 0.5);
    const root = this.rig.root;
    root.rotation.y = this.phase === 'run' ? -Math.atan2(side, Math.max(this.v || 12, 12)) * 0.7 * (this.shift ? 0 : 1) + this.yawNow : Math.sin(this.time * 0.6) * 0.25;
    root.rotation.x = side * -0.003;
    root.rotation.z = Math.sin(this.time * 12) * 0.003 * moving + hit * Math.sin(this.time * 36) * 0.025;
    root.position.set(
      (this.x || 0) - this.carMeta.front,
      Math.abs(Math.sin(this.time * 9)) * 0.03 * moving + hit * 0.16 - this.sink * (1.08 - Math.sin(this.time * 3) * 0.07),
      this.z,
    );
    if (this.phase === 'run') {
      this.rig.roll(((this.v || 0) * dt) / this.carMeta.k);
    }
    this.rig.updateGround(0);

    // 滚动道路 & 天气粒子
    const cx = this.x || 0;
    this.road.updateScroll(cx);
    this.ring.userData.update(dt, cx);
    // 循环的树和房子：不长在河里，不插进隧道和收费站，也不挡住干活时的侧面镜头
    if (this.phase === 'run') {
      const river = this.sp.kind === 'river';
      const open = this.sp.kind === 'stop' && this.cine > 0.04;
      for (const g of this.road.scenery) for (const c of g.children) {
        if (c.isInstancedMesh) continue;
        const at = g.position.x + c.position.x;
        c.visible = !(this.structures.blocked(at) || (river && this.inZone(at, 5)) || (open && c.position.z > 0 && this.inZone(at, 24)));
      }
    }
    for (const p of this.particles) {
      const u = p.userData;
      if (lv.particle === 'rain' || lv.particle === 'hail') {
        u.oy -= dt * 16;
        u.oz += dt * 4;
      } else if (lv.particle === 'sand') {
        u.oz += dt * 12;
        u.ox -= dt * 6;
      } else {
        u.oy -= dt * 3.5;
        u.oz += Math.sin(this.time * 2 + u.ox) * dt * 1.5;
      }
      if (u.oy < 0.2) u.oy = 14;
      if (u.oz > 14) u.oz = -14;
      if (u.ox < -12) u.ox = 32;
      p.position.set(cx + u.ox, u.oy, u.oz);
    }

    // 星星转圈；水果只轻轻摇摆，正面一直看得见
    for (const i of this.items) {
      if (i.hit) continue;
      if (i.type === 'star') i.m.rotation.y = this.time * 2.2 + i.x;
      else if (FRUITS[i.type]) {
        i.m.rotation.y = Math.sin(this.time * 2 + i.x) * 0.3;
        i.m.position.y = 0.5 + Math.sin(this.time * 2.6 + i.x) * 0.15;
      }
      // 障碍和加速带头顶的标识上下跳动，比地上的东西更显眼
      for (const c of i.m.children) {
        if (c.userData.bob) c.position.y = 2.6 + Math.sin(this.time * 4 + i.x) * 0.15;
      }
    }
    // 加速带的箭头一直往前流动
    if (this.props.boostTex) this.props.boostTex.offset.x = -(((this.time || 0) * 0.6) % 0.5);

    // 镜头
    const cam = this.road.camera;
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (cam.aspect !== w / h) cam.aspect = w / h;
    cam.fov = w < h ? 60 : 48;
    cam.updateProjectionMatrix();
    if (this.phase === 'run') {
      // 平时在车后面；干活时绕到侧面，看清车子的本领；下水时稍微侧一点看水花
      const zone = this.sp.kind === 'stop' && this.zones.find((q) => q.started && !q.done);
      this.cine += ((zone ? 1 : 0) - this.cine) * (1 - Math.exp(-dt * 2.6));
      const c = this.cine;
      const L = this.carMeta.len;
      const mix = THREE.MathUtils.lerp;
      const far = (w < h ? 1.7 : 1) * (this.sp.prop === 'cat' ? 1.35 : 1);
      cam.position.set(
        mix(cx - L - 10.5 + this.sink * 3, cx + 5, c),
        mix(7.2 - this.sink * 1.2, 5.6 * far, c),
        mix(this.z * 0.45 + this.sink * 6, (11 + L * 0.35) * far, c),
      );
      cam.lookAt(mix(cx + 8 - this.sink * 6, cx - L * 0.3 + 2.4, c), mix(1.0, this.sp.prop === 'cat' ? 4 : 1.6, c), mix(this.z * 0.45, 0, c));
    } else {
      cam.position.set(cx + 6.5, 4.2, 8.8);
      cam.lookAt(cx - this.carMeta.len * 0.45, 1.4, 0);
      // 停车镜头在路边，离镜头太近的树和房子先藏起来，免得挡住画面
      const near = (o, x, z) => { o.visible = !(z > 3 && Math.hypot(x - cam.position.x, z - cam.position.z) < 15); };
      for (const g of this.road.scenery) for (const c of g.children) if (!c.isInstancedMesh) near(c, g.position.x + c.position.x, c.position.z);
      if (this.phase === 'done') for (const m of this.landmarks) near(m, m.position.x, m.position.z);
    }
    // 绘本画片（地标、路边树房）每帧转向镜头，侧面看也是正面
    faceCamera([...this.road.scenery.flatMap((g) => g.children), ...(this.landmarks || [])], cam);
    this.renderer.render(this.road.scene, cam);
  }

  leave() {
    this.detachCar();
    hush();
    bgm.stop();
    this.active = false;
    this.cleanupEscort();
    $('#advUI').hidden = true;
    $('#advDex').hidden = true;
    $('#advCallAmb').hidden = true;
    $('#advSign').hidden = true;
  }
  close() {
    this.leave();
    this.onExit(this.carIdx);
  }
}
