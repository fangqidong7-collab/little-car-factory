// 面包店订单：算总数 + 认材料英文（Flour / Milk），认对了才装车
import { say, sfx } from './audio.js';
import { addStars, recordWord } from './account.js';

const $ = (s) => document.querySelector(s);

const ITEMS = {
  flour: { en: 'Flour', zh: '面粉', icon: '🌾' },
  milk: { en: 'Milk', zh: '牛奶', icon: '🥛' },
  bread: { en: 'Bread', zh: '面包', icon: '🍞' },
};

const HTML = `
<div id="bakeryOrder" class="frMask" hidden><div class="frBox bkBox">
  <button id="bkClose" type="button" aria-label="关闭">×</button>
  <h2>🥖 面包店来订单啦</h2>
  <div id="bkOrder"><span class="bkItem"><i>🌾</i><b>3</b><small>袋面粉</small></span><span class="bkPlus">+</span><span class="bkItem"><i>🥛</i><b>2</b><small>箱牛奶</small></span></div>
  <p id="bkAsk"></p>
  <div id="bkBoard"></div>
  <div id="bkCards"></div>
</div></div>`;

let state = null;

function open() {
  if (!$('#bakeryOrder')) {
    document.body.insertAdjacentHTML('beforeend', HTML);
    $('#bkClose').onclick = close;
    $('#bkCards').onclick = (e) => {
      const b = e.target.closest('button');
      if (b && !b.disabled) tap(b);
    };
  }
  state = { step: 0, total: 5, done: false };
  $('#bakeryOrder').hidden = false;
  render();
}

function close() {
  if (!$('#bakeryOrder')) return;
  $('#bakeryOrder').hidden = true;
  state = null;
}

function render() {
  const st = state;
  const ask = $('#bkAsk');
  const board = $('#bkBoard');
  const cards = $('#bkCards');
  if (st.step === 0) {
    ask.textContent = '3 袋面粉 + 2 箱牛奶，一共要装几样材料？';
    board.innerHTML = '<div class="bkTruck">🚚 装车清单：3 + 2 = ?</div>';
    cards.innerHTML = [4, 5, 6].sort(() => Math.random() - 0.5).map((n) => `<button type="button" data-n="${n}" data-ok="${n === 5}">${n}</button>`).join('');
    say('bakery_ask_total');
  } else if (st.step === 1 || st.step === 2) {
    const want = st.step === 1 ? 'flour' : 'milk';
    ask.textContent = `装车前先认一认：哪一箱是${ITEMS[want].zh}？`;
    board.innerHTML = '<div class="bkTruck">🚚 3 袋面粉 + 2 箱牛奶 = 5 样，开始装车！</div>';
    cards.innerHTML = ['flour', 'milk', 'bread'].sort(() => Math.random() - 0.5).map((id) => `<button type="button" class="bkWord" data-id="${id}" data-ok="${id === want}">${ITEMS[id].en}</button>`).join('');
    say('bakery_ask_word');
  } else {
    ask.textContent = '装车完成！3 + 2 = 5，一共 5 样材料，面包店可以烤面包啦！';
    board.innerHTML = `<div class="bkTruck">🚚 装好啦：3 袋 Flour + 2 箱 Milk = 5 样！</div><div class="bkGift">⭐ 奖励 3 颗星</div>`;
    cards.innerHTML = '<button type="button" class="bkBack" data-close="1">回小镇</button>';
  }
}

function tap(b) {
  const st = state;
  if (!st) return;
  if (b.dataset.close) { sfx.pop(); close(); return; }
  if (b.dataset.ok !== 'true') {
    b.disabled = true;
    b.classList.add('no');
    sfx.nope();
    say(st.step === 0 ? 'bakery_no_total' : 'bakery_no_word');
    return;
  }
  b.classList.add('right');
  sfx.ding();
  if (st.step === 0) { say('bakery_ok_total'); st.step = 1; setTimeout(() => { if (state === st) render(); }, 700); }
  else if (st.step === 1) { recordWord('Flour'); say('en_word_flour_ok'); st.step = 2; setTimeout(() => { if (state === st) render(); }, 1100); }
  else if (st.step === 2) {
    recordWord('Milk');
    say('en_word_milk_ok');
    addStars(3);
    st.step = 3;
    setTimeout(() => { if (state === st) { render(); sfx.badge(); say('bakery_done'); } }, 1200);
  }
}

export { open as openBakery };
