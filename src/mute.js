// 顶栏喇叭按钮：在各页面共用一份静音状态，记进存档；切换后所有喇叭图标一起变
import { account, persistAccount } from './account.js';
import { setMuted, isMuted, bgm } from './audio.js';

const bound = [];

export function syncMuteUI() {
  const m = isMuted();
  for (const el of bound) {
    el.textContent = m ? '🔇' : '🔊';
    el.setAttribute('aria-label', m ? '打开声音' : '静音');
    el.title = m ? '打开声音' : '静音';
    el.classList.toggle('off', m);
  }
}

// 启动时按存档恢复静音状态
export function applyMute() {
  setMuted(!!account.muted);
  syncMuteUI();
}

export function toggleMute() {
  account.muted = !isMuted();
  setMuted(account.muted);
  if (!account.muted) bgm.start(); // 打开声音就把背景音乐接上
  persistAccount();
  syncMuteUI();
}

export function bindMute(el) {
  if (!el || el.dataset.muteOn) return;
  el.dataset.muteOn = '1';
  bound.push(el);
  el.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); toggleMute(); });
  const m = isMuted();
  el.textContent = m ? '🔇' : '🔊';
  el.setAttribute('aria-label', m ? '打开声音' : '静音');
  el.title = m ? '打开声音' : '静音';
  el.classList.toggle('off', m);
}
