// 知识小铺：学会的词上架成会发音的词卡，数学与救援技能解锁徽章，星星可以布置小铺，家长可回看学习轨迹
import * as THREE from 'three';
import { canvasTex } from './kit.js';
import { WORD_BANK } from './edu.js';
import { GEARS, GEAR_ORDER } from './levels.js';
import { account, SHOP_DECOR, BADGE_DEFS, learnedWordCount, buyShopDecor } from './account.js';
import { say, sfx } from './audio.js';
import { farm, farmActivate, farmReady } from './farmData.js';
import { FARM_ACTIVATE_STARS, FARM_PLOT_STARS, FARM_INITIAL_PLOTS, FARM_UNITS_PER_PLOT } from '../farm/config.js';

const $ = (s) => document.querySelector(s);
const WORD_LIST = Object.values(WORD_BANK);
const wordLabel = (id) => WORD_LIST.find((w) => w.word === id || w.id === id)?.word || id;
// 词卡主视觉用首字母彩色圆牌：不依赖设备 emoji 字体，也逼着孩子看字母而不是看小图
const WORD_HUES = ['#e98a6b', '#5d9bd6', '#6fbf73', '#f2a33c', '#8f7fd6', '#3f9f8f', '#d4695c', '#c78d5e'];
const wordColor = (w) => WORD_HUES[(w.id || w.word).split('').reduce((n, c) => n + c.charCodeAt(0), 0) % WORD_HUES.length];
const initialOf = (w) => (w.word || '?').trim().charAt(0).toUpperCase();

function mat(color) { return new THREE.MeshToonMaterial({ color }); }
function box(w, h, d, color, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}
function signTex(title, sub, bg = '#fff7e2', fg = '#3a2c20') {
  return canvasTex(512, 160, (c, w, h) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#3a2c20';
    c.lineWidth = 12;
    c.strokeRect(6, 6, w - 12, h - 12);
    c.fillStyle = fg;
    c.textAlign = 'center';
    c.font = 'bold 62px sans-serif';
    c.fillText(title, w / 2, 82);
    c.font = 'bold 32px sans-serif';
    c.fillText(sub, w / 2, 132);
  });
}

// 小镇里固定位置的一间小铺，摆好的布置会真的出现在房子上
export function buildKnowledgeShopModel() {
  const root = new THREE.Group();
  root.name = 'knowledgeShop';
  const fixed = new THREE.Group();
  root.add(fixed);
  fixed.add(box(8.6, 0.35, 8.2, 0xd9c5a3, 0, 0.17, 0)); // 地台
  fixed.add(box(6.6, 4.2, 5.4, 0xfff0d4, 0, 2.45, -0.4)); // 墙体
  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.3, 2.6, 4), mat(0xe96b5b));
  roof.rotation.y = Math.PI / 4;
  roof.position.set(0, 6.55, -0.4);
  roof.castShadow = true;
  fixed.add(roof);
  fixed.add(box(1.7, 2.3, 0.25, 0xa66c43, -1.2, 1.5, 2.38)); // 门
  fixed.add(box(0.16, 0.16, 0.16, 0xffd166, -0.55, 1.5, 2.55)); // 门把手
  fixed.add(box(2.7, 1.6, 0.22, 0xbfe4f2, 1.5, 2.3, 2.38)); // 橱窗
  fixed.add(box(2.9, 0.14, 0.32, 0xf6f0dd, 1.5, 1.48, 2.4)); // 窗台
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 1.15),
    new THREE.MeshBasicMaterial({ map: signTex('知识小铺', 'KNOWLEDGE SHOP'), transparent: true }),
  );
  sign.position.set(0, 3.85, 2.46);
  fixed.add(sign);
  // 透明碰撞盒：点小铺就能打开面板
  const hit = new THREE.Mesh(new THREE.BoxGeometry(8.6, 7, 8.2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
  hit.position.y = 3.5;
  hit.userData.knowledgeShop = true;
  root.add(hit);
  root.userData.hit = hit;
  root.userData.decor = new THREE.Group();
  root.add(root.userData.decor);

  const refresh = () => {
    const d = root.userData.decor;
    while (d.children.length) d.remove(d.children[0]);
    const has = (id) => (account.shopDecor || []).includes(id);
    if (has('shelf')) { // 门外绘本架
      d.add(box(2.2, 2.2, 0.5, 0xb9855a, -3.1, 1.45, 2.0));
      [0xff8f8f, 0x8fd0ff, 0xffd56b, 0xa8e6a3, 0xd7b3ff].forEach((c, i) => d.add(box(0.28, 0.85 + (i % 2) * 0.2, 0.42, c, -3.85 + i * 0.38, 1.65, 2.28)));
    }
    if (has('plant')) { // 两盆小绿植
      [-3.4, 3.3].forEach((x) => {
        d.add(box(0.7, 0.7, 0.7, 0xd97d5b, x, 0.7, 3.0));
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.75, 12, 10), mat(0x6fbf73));
        leaf.position.set(x, 1.6, 3.0);
        d.add(leaf);
      });
    }
    if (has('board')) { // 小黑板
      d.add(box(2.1, 1.5, 0.16, 0x325147, 3.25, 1.7, 2.2));
      const face = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.1), new THREE.MeshBasicMaterial({ map: signTex('A B C', 'Red · Green', '#325147', '#fff9e6'), transparent: true }));
      face.position.set(3.25, 1.7, 2.3);
      d.add(face);
    }
    if (has('toy')) { // 门口小熊
      const bear = new THREE.Group();
      bear.add(box(0.9, 1.0, 0.75, 0xc78d5e, 0, 0.85, 0));
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.52, 12, 10), mat(0xc78d5e));
      head.position.y = 1.65;
      bear.add(head);
      [-0.38, 0.38].forEach((x) => {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), mat(0xc78d5e));
        ear.position.set(x, 2.05, 0);
        bear.add(ear);
      });
      bear.position.set(1.5, 0.35, 3.5);
      d.add(bear);
    }
    if (has('lamp')) { // 彩色吊灯串
      [0xff8f8f, 0xffd56b, 0x8fd0ff, 0xa8e6a3, 0xd7b3ff].forEach((c, i) => {
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), mat(c));
        bulb.position.set(-2 + i, 4.35, 2.55);
        d.add(bulb);
      });
    }
    if (has('flag')) { // 屋檐彩旗
      [0xff8f8f, 0xffd56b, 0x8fd0ff, 0xa8e6a3, 0xd7b3ff, 0xffa8d0].forEach((c, i) => {
        const f = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.7, 3), mat(c));
        f.rotation.x = Math.PI;
        f.position.set(-2.5 + i, 5.0, 2.4);
        d.add(f);
      });
    }
  };
  root.userData.refresh = refresh;
  refresh();
  return root;
}

/* ---------- 家长周报 / 成长摘要 ---------- */
export function weeklySummary() {
  const day = Math.floor(Date.now() / 86400000);
  const log = Array.isArray(account.learnLog) ? account.learnLog : [];
  const week = log.filter((x) => x[0] >= day - 6);
  const words = [...new Set(week.filter((x) => x[1] === 'w').map((x) => x[2]))];
  const badges = [...new Set(week.filter((x) => x[1] === 'b').map((x) => x[2]))];
  const mk = account.make10 || {};
  const mkWeek = Object.entries(mk.daily || {}).reduce((sum, [d, n]) => sum + (Number(d) >= day - 6 ? (Number(n) || 0) : 0), 0);
  return {
    words,
    badges,
    make10Week: mkWeek,
    make10Passed: (mk.passed || []).length,
    mathRight: week.filter((x) => x[1] === 'm').length,
    totalWords: learnedWordCount(),
    totalMath: account.mathStats?.right || 0,
    bestCombo: account.mathStats?.best || 0,
    mathLevel: account.mathLevel || 2,
    badgeCount: (account.badges || []).length,
    gearCount: (account.gears || []).length,
    decorCount: (account.shopDecor || []).length,
  };
}

// 家长面板里的「本周学习」摘要：每项是一行 [标题, 内容]
export function parentWeekLines() {
  const s = weeklySummary();
  const lvName = ['', '数字+点数', '数字为主', '纯心算'][s.mathLevel] || '数字为主';
  return [
    ['本周单词', s.words.length ? s.words.map(wordLabel).join(' / ') : '这周还没学新词'],
    ['算数练习', `答对 ${s.mathRight} 题（累计 ${s.totalMath} 题，最佳连对 ${s.bestCombo} 题）`],
    ['算数等级', `${s.mathLevel} 级 · ${lvName}`],
    ['凑十游戏', `本周消掉 ${s.make10Week} 组 · 已通关 ${s.make10Passed}/6 关`],
    ['学习图鉴', `词卡 ${s.totalWords}/${WORD_LIST.length} · 徽章 ${s.badgeCount}/${BADGE_DEFS.length} · 装备 ${s.gearCount}/${GEAR_ORDER.length} · 布置 ${s.decorCount}/${SHOP_DECOR.length}`],
  ];
}

export class KnowledgeShop {
  constructor({ gearIcons = {}, shopModel = null, onFarmPick = null, onFarmOpen = null } = {}) {
    this.gearIcons = gearIcons;
    this.shopModel = shopModel;
    this.onFarmPick = onFarmPick;
    this.onFarmOpen = onFarmOpen;
    this.tab = 'cards';
    this.open = false;
    $('#shopClose').onclick = () => this.close();
    document.querySelectorAll('#shopTabs button').forEach((b) => {
      b.onclick = () => { this.tab = b.dataset.tab; sfx.click(); this.render(); };
    });
  }

  show() {
    this.open = true;
    $('#shopBox').hidden = false;
    this.render();
    const busy = ['adventuring', 'fruiting', 'rescuing', 'racing', 'factorying', 'fixing'].some((c) => document.body.classList.contains(c));
    if (busy) sfx.ding();
    else say('shop_welcome');
  }

  close() {
    this.open = false;
    $('#shopBox').hidden = true;
    sfx.pop();
  }

  render() {
    document.querySelectorAll('#shopTabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === this.tab));
    const body = $('#shopBody');
    if (this.tab === 'cards') this.renderCards(body);
    else if (this.tab === 'badges') this.renderBadges(body);
    else if (this.tab === 'decor') this.renderDecor(body);
    else this.renderWeek(body);
  }

  el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  renderCards(body) {
    const masteryOf = (w) => account.wordMastery?.[w.word] || 0;
    const got = WORD_LIST.filter((w) => masteryOf(w) > 0).sort((a, b) => masteryOf(b) - masteryOf(a));
    const head = this.el('p', 'shopHint', `学会一个英文词，就上架一张会发音的词卡：已上架 ${got.length} / ${WORD_LIST.length} 张`);
    const grid = this.el('div', 'shopGrid');
    const ordered = [...got, ...WORD_LIST.filter((w) => masteryOf(w) === 0)];
    for (const w of ordered) {
      const n = masteryOf(w);
      const card = this.el('div', `shopCard${n ? '' : ' locked'}`);
      const badge = this.el('div', 'shopIcon', n ? initialOf(w) : '?');
      if (n) badge.style.background = wordColor(w);
      card.append(badge);
      card.append(this.el('b', '', n ? w.word : '待解锁'));
      card.append(this.el('span', '', n ? w.zh : '去大冒险听一听'));
      if (n) {
        const ear = this.el('button', 'shopSay');
        ear.type = 'button';
        ear.title = `听 ${w.word}`;
        ear.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a9 9 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
        ear.onclick = () => { sfx.click(); say(w.soundLine); };
        card.append(ear);
        const lv = this.el('small', '', '★'.repeat(Math.min(3, n)));
        card.append(lv);
      }
      grid.append(card);
    }
    body.replaceChildren(head, grid);
  }

  // 徽章图鉴里的「畜牧站」政务入口：激活功能 → 申请/拓宽农场用地 → 进入农场
  renderFarmSection(body) {
    const f = farm();
    const panel = this.el('div', 'farmAdmin');
    panel.style.cssText = 'background:var(--card,#fff9eb);border:2px solid #d7c39a;border-radius:14px;padding:12px 14px;margin-bottom:14px;';
    const title = this.el('b', '', '畜牧站 · 农场用地报备');
    title.style.cssText = 'display:block;font-size:15px;margin-bottom:6px;';
    panel.append(title);
    const note = this.el('p', 'shopHint');
    note.style.margin = '0 0 10px';
    const row = this.el('div', 'row');
    row.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;';
    const btn = (text, fn, disabled = false) => {
      const b = this.el('button', 'shopBuy', text);
      b.type = 'button';
      b.disabled = disabled;
      b.onclick = fn;
      return b;
    };

    if (!f.active) {
      note.textContent = `激活畜牧站功能后，就能自己在小镇上圈一块地，养小猫、小羊和小牛啦。`;
      row.append(btn(`激活畜牧站功能（${FARM_ACTIVATE_STARS}★）`, () => {
        if (!farmActivate()) { sfx.nope(); return; }
        sfx.badge();
        say('shop_buy');
        this.render();
      }, account.totalStars < FARM_ACTIVATE_STARS));
    } else if (!farmReady()) {
      note.textContent = `畜牧站已激活！现在去小镇上自己选 ${FARM_INITIAL_PLOTS} 块相邻空地，圈成农场（${FARM_PLOT_STARS}★/块，每块可养 ${FARM_UNITS_PER_PLOT} 单位格的小动物）。`;
      row.append(btn('申请农场用地', () => { sfx.ding(); this.close(); this.onFarmPick?.('claim'); }));
    } else {
      note.textContent = `已圈 ${f.plots.length} 块农场用地 · 养了 ${f.animals.length} 只小动物。拓宽地块每块 ${FARM_PLOT_STARS}★，若旁边有房子可先免费搬家。`;
      row.append(btn('进入阳光农场', () => { sfx.ding(); this.close(); this.onFarmOpen?.(); }));
      row.append(btn(`申请拓宽地块（${FARM_PLOT_STARS}★）`, () => { sfx.ding(); this.close(); this.onFarmPick?.('expand'); }));
    }
    panel.append(note, row);
    return panel;
  }

  renderBadges(body) {
    const panel = this.renderFarmSection(body);
    const owned = new Set(account.badges || []);
    const head = this.el('p', 'shopHint', `技能徽章 ${owned.size}/${BADGE_DEFS.length} · 天气装备 ${(account.gears || []).length}/${GEAR_ORDER.length}，全收进学习图鉴`);
    const grid = this.el('div', 'shopGrid');
    for (const b of BADGE_DEFS) {
      const has = owned.has(b.id);
      const card = this.el('div', `shopCard${has ? '' : ' locked'}`);
      const icon = this.el('div', 'shopIcon', b.icon);
      icon.style.background = b.color || '#8aa4b8';
      card.append(icon);
      card.append(this.el('b', '', b.name));
      card.append(this.el('span', '', b.desc));
      grid.append(card);
    }
    for (const id of GEAR_ORDER) {
      const g = GEARS[id];
      if (!g) continue;
      const has = (account.gears || []).includes(id);
      const card = this.el('div', `shopCard${has ? '' : ' locked'}`);
      if (has && this.gearIcons[id]) {
        const img = this.el('img', 'shopGearImg');
        img.src = this.gearIcons[id];
        img.alt = '';
        card.append(img);
      } else card.append(this.el('div', 'shopIcon', '装'));
      card.append(this.el('b', '', has ? g.name : '???'));
      card.append(this.el('span', '', has ? g.weather : '路上遇到天气才能解锁'));
      grid.append(card);
    }
    body.replaceChildren(panel, head, grid);
  }

  renderDecor(body) {
    const owned = account.shopDecor || [];
    const head = this.el('p', 'shopHint', `用星星布置知识小铺：已有 ${account.totalStars} 颗星，买好后小镇里的小铺会真的摆出来`);
    const grid = this.el('div', 'shopGrid');
    for (const d of SHOP_DECOR) {
      const has = owned.includes(d.id);
      const card = this.el('div', `shopCard${has ? ' owned' : ''}`);
      const icon = this.el('div', 'shopIcon', d.icon);
      icon.style.background = d.color || '#8aa4b8';
      card.append(icon);
      card.append(this.el('b', '', d.name));
      card.append(this.el('span', '', d.desc));
      const btn = this.el('button', 'shopBuy', has ? '已摆好 ✓' : `花 ${d.price} 颗星布置`);
      btn.type = 'button';
      btn.disabled = has || account.totalStars < d.price;
      btn.onclick = () => {
        if (!buyShopDecor(d.id)) { sfx.nope(); return; }
        sfx.badge();
        this.shopModel?.userData.refresh?.();
        say('shop_buy');
        this.render();
      };
      card.append(btn);
      grid.append(card);
    }
    body.replaceChildren(head, grid);
  }

  renderWeek(body) {
    const s = weeklySummary();
    const lvName = ['', '数字+点数', '数字为主', '纯心算'][s.mathLevel] || '数字为主';
    const box = this.el('div', 'shopWeek');
    const row = (title, text) => {
      const r = this.el('div', 'shopWeekRow');
      r.append(this.el('b', '', title), this.el('span', '', text));
      return r;
    };
    box.append(this.el('h3', '', '本周学习（家长可见）'));
    box.append(row('新学的单词', s.words.length ? s.words.map(wordLabel).join(' / ') : '这周还没学新词，去大冒险听一听吧'));
    box.append(row('算数练习', `本周答对 ${s.mathRight} 题 · 累计 ${s.totalMath} 题 · 最佳连对 ${s.bestCombo} 题`));
    box.append(row('当前算数等级', `${s.mathLevel} 级：${lvName}（家长可在备份面板里调整）`));
    box.append(row('凑十游戏', `本周消掉 ${s.make10Week} 组 · 已通关 ${s.make10Passed}/6 关`));
    box.append(row('学习图鉴', `词卡 ${s.totalWords}/${WORD_LIST.length} · 徽章 ${s.badgeCount}/${BADGE_DEFS.length} · 装备 ${s.gearCount}/${GEAR_ORDER.length} · 布置 ${s.decorCount}/${SHOP_DECOR.length}`));
    box.append(row('本周新徽章', s.badges.length ? s.badges.map((id) => BADGE_DEFS.find((b) => b.id === id)?.name || id).join(' / ') : '继续加油，下一枚徽章快到啦'));
    box.append(this.el('p', 'shopHint', '点「词卡架」里的喇叭可以反复听单词；家长可在右上角备份按钮里导出完整存档。'));
    body.replaceChildren(box);
  }
}
