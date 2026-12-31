// 把游戏整理成可直接部署到静态网站的 web/ 文件夹（只用 Node，云端也能跑）。由 npm run build 调用
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const web = path.join(root, 'web');
const from = (p) => path.join(root, p);
const to = (p) => path.join(web, p);

fs.rmSync(web, { recursive: true, force: true });
for (const d of ['src', 'dist', 'audio', 'art']) fs.mkdirSync(to(d), { recursive: true });
const walk = (dir, base = '') => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? walk(path.join(dir, e.name), base + e.name + '/') : [base + e.name]);
const voices = fs.readdirSync(from('audio')).filter((f) => f.endsWith('.mp3')).sort();
const art = walk(from('art')).sort().map((f) => `art/${f}`);
const files = ['src/style.css', 'dist/app.js', ...voices.map((f) => `audio/${f}`)];
for (const f of files) fs.copyFileSync(from(f), to(f));
fs.cpSync(from('art'), to('art'), { recursive: true }); // 绘本天空/道具/居民素材按需加载，不塞进 JS
fs.cpSync(from('sea'), to('sea'), { recursive: true }); // 赶海小推车独立玩法页与立绘资源
fs.cpSync(from('farm'), to('farm'), { recursive: true }); // 阳光农场独立玩法页、参数配置与动物素材

// 出任务 7 张卡里的 6 张图片封面直接内嵌进 app.js，部署到子路径或静态缓存不全时也不会变成空白卡
const covers = ['art/task-adv.jpg', 'art/task-fruit.jpg', 'art/task-race.jpg', 'art/task-make10.jpg', 'art/task-sea.jpg', 'farm/art/cow.png'];
let appJs = fs.readFileSync(to('dist/app.js'), 'utf8');
for (const f of covers) {
  if (!appJs.includes(f)) throw new Error(`dist/app.js 里找不到 ${f}`);
  const mime = f.endsWith('.png') ? 'image/png' : 'image/jpeg';
  appJs = appJs.replaceAll(f, `data:${mime};base64,${fs.readFileSync(from(f)).toString('base64')}`);
}
fs.writeFileSync(to('dist/app.js'), appJs);

// 每次内容变化，文件地址跟着变，学习机不会一直用旧缓存
const digest = createHash('sha256');
// 递归枚举独立玩法页的全部资源：新增素材自动进指纹和离线清单，不用手工补
const seaFiles = walk(from('sea')).sort().map((f) => `sea/${f}`);
const farmFiles = walk(from('farm')).sort().map((f) => `farm/${f}`);
for (const f of ['index.html', ...files, ...art, ...seaFiles, ...farmFiles]) {
  // app.js 用已经内嵌封面的 web 版本参与指纹，避免改了打包方式但版本号没变
  digest.update(path.basename(f)).update(fs.readFileSync(f === 'dist/app.js' ? to(f) : from(f)));
}
const version = digest.digest('hex').slice(0, 10);

let html = fs.readFileSync(from('index.html'), 'utf8');
for (const [a, b] of [
  ['src/style.css"', `src/style.css?v=${version}"`],
  ['dist/app.js"', `dist/app.js?v=${version}"`],
  ['</head>', '  <link rel="manifest" href="manifest.webmanifest" />\n  <link rel="icon" href="icon-192.png" />\n</head>'],
  ['</body>', "  <script>if ('serviceWorker' in navigator && window.isSecureContext) { navigator.serviceWorker.register('sw.js').catch(function () {}); navigator.serviceWorker.ready.then(function (r) { r.active.postMessage('save-voices'); }); }</script>\n</body>"],
]) {
  if (html.split(a).length !== 2) throw new Error(`index.html 里应该正好有一处：${a}`);
  html = html.replace(a, () => b);
}
fs.writeFileSync(to('index.html'), html);

for (const s of [192, 512]) fs.copyFileSync(from(`tools/icon-${s}.png`), to(`icon-${s}.png`));
fs.writeFileSync(to('manifest.webmanifest'), JSON.stringify({
  name: '车车小镇', short_name: '车车小镇', lang: 'zh-CN',
  start_url: './index.html', scope: './', display: 'fullscreen', orientation: 'landscape',
  background_color: '#b6dbf5', theme_color: '#b6dbf5',
  icons: [192, 512].map((s) => ({ src: `icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png' })),
}, null, 2));

const core = [...new Set([
  './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png',
  `./src/style.css?v=${version}`, `./dist/app.js?v=${version}`,
  ...seaFiles.map((f) => `./${f}`), ...farmFiles.map((f) => `./${f}`),
  ...art.map((f) => `./${f}`),
])];
const sw = fs.readFileSync(from('tools/sw.template.js'), 'utf8')
  .replace('__VERSION__', () => JSON.stringify(version))
  .replace('__CORE__', () => JSON.stringify(core))
  .replace('__VOICES__', () => JSON.stringify(Object.fromEntries(voices.map((f) => [`./audio/${f}`, createHash('sha256').update(fs.readFileSync(from(`audio/${f}`))).digest('hex').slice(0, 8)]))));
fs.writeFileSync(to('sw.js'), sw);
console.log(`web/ 版本 ${version}，语音 ${voices.length} 条`);
