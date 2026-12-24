// 旧内核兼容层（学习机的浏览器常停在 Chrome 7x/8x）。必须是 main.js 的第一个 import。
/* eslint-disable no-extend-native */
const define = (obj, key, value) => {
  if (!obj[key]) Object.defineProperty(obj, key, { value, configurable: true, writable: true });
};

if (typeof window.globalThis === 'undefined') window.globalThis = window; // 71

// 84：Three.js 用来追踪显存。退化成强引用，只是少了自动回收，不影响画面
define(window, 'WeakRef', class WeakRef {
  constructor(target) { this.target = target; }
  deref() { return this.target; }
});
define(window, 'FinalizationRegistry', class FinalizationRegistry {
  register() {}
  unregister() { return false; }
});

// 73
define(Object, 'fromEntries', (entries) => {
  const out = {};
  for (const [k, v] of entries) out[k] = v;
  return out;
});

// 86
define(Element.prototype, 'replaceChildren', function replaceChildren(...nodes) {
  while (this.firstChild) this.removeChild(this.firstChild);
  this.append(...nodes);
});

// 99
define(CanvasRenderingContext2D.prototype, 'roundRect', function roundRect(x, y, w, h, radii = 0) {
  const r = Array.isArray(radii) ? radii : [radii];
  const [tl, tr = tl, br = tl, bl = tr] = r;
  this.moveTo(x + tl, y);
  this.arcTo(x + w, y, x + w, y + h, tr);
  this.arcTo(x + w, y + h, x, y + h, br);
  this.arcTo(x, y + h, x, y, bl);
  this.arcTo(x, y, x + w, y, tl);
  this.closePath();
});

// 84：flex 的 gap。CSS.supports 分不出 grid 和 flex，只能实际量一下
const probe = document.createElement('div');
probe.style.cssText = 'display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden';
probe.append(document.createElement('div'), document.createElement('div'));
document.body.append(probe);
if (probe.scrollHeight !== 1) document.documentElement.classList.add('no-flex-gap');
probe.remove();
