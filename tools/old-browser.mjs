// 旧内核实测：用真正的老版 Chromium 打开网页，点开始、开一段冒险并截图。
// 用法：node tools/old-browser.mjs <Chromium 可执行文件> <网址> <截图前缀>
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [exe, url, prefix] = process.argv.slice(2);
const port = 9333;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'oldchrome-'));
const proc = spawn(exe, ['--headless', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--window-size=1280,720', `--use-gl=${process.env.GL || 'swiftshader'}`, '--ignore-gpu-blacklist', '--autoplay-policy=no-user-gesture-required', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let ws;
try {
  let target;
  for (let i = 0; i < 60 && !target; i++) {
    await wait(500);
    target = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')).catch(() => null);
  }
  if (!target) throw new Error('浏览器没启动');
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description?.slice(0, 250) || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value).join(' ').slice(0, 400));
  };
  const send = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) errors.push('测试脚本: ' + r.result.exceptionDetails.exception?.description?.slice(0, 250));
    return r.result?.result?.value;
  };
  const shot = async (n) => fs.writeFileSync(`${prefix}-${n}.png`, Buffer.from((await send('Page.captureScreenshot')).result.data, 'base64'));
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.navigate', { url: url + '#test' });
  await wait(12000);
  console.log(await js('navigator.userAgent'));
  await shot('1-cover');
  if (await js('!!window.__t')) {
    await js("document.querySelector('#start').click(); document.querySelector('#nameBox button').click(); window.__t.goFactory()");
    await wait(3000);
    await shot('2-factory');
    console.log('车库按钮', await js("document.querySelectorAll('.garage button').length"));
    await js("document.querySelector('[data-act=adv]').click()");
    await wait(2500);
    await shot('3-pick');
    await js("document.querySelectorAll('#advCarGrid button')[0].click(); window.__t.adventure.enterGarage(0)");
    await wait(2500);
    await shot('4-garage');
    await js("window.__t.adventure.startRoad()");
    await wait(5000);
    await shot('5-road');
    await js("window.__t.adventure.exit ? window.__t.adventure.exit() : 0");
    await js("location.reload()");
    await wait(9000);
    await js("document.querySelector('#start').click(); window.__t.goFactory()");
    await wait(1500);
    await js("document.querySelector('[data-act=town]').click()");
    await wait(3000);
    await shot('6-town');
    await js("window.__t.site.chooseShape(0)");
    await wait(1500);
    await shot('7-shape');
    await js("document.querySelector('#sitePick [data-id=castle]').click()");
    await wait(9000);
    await shot('8-ask');
    await js("document.querySelector('#sitePick [data-id=excavator]').click()");
    await wait(5000);
    await shot('9-dig');
    console.log('工地', await js("window.__t.site.step.key + ' ' + window.__t.site.phase"));
    console.log('service worker', await js("navigator.serviceWorker ? navigator.serviceWorker.getRegistration().then(r => !!(r && r.active)) : '不支持'"));
  } else console.log('游戏没有启动');
  console.log('错误:', errors.length ? [...new Set(errors)].join('\n') : '无');
} finally {
  ws?.close();
  proc.kill();
}
