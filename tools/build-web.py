#!/usr/bin/env python3
"""把游戏整理成可直接上传到任意静态网站的 web/ 文件夹。用法：npm run web"""
import hashlib
import json
import shutil
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / 'web'

shutil.rmtree(WEB, ignore_errors=True)
WEB.mkdir()
(WEB / 'src').mkdir()
(WEB / 'dist').mkdir()
shutil.copy(ROOT / 'src/style.css', WEB / 'src/style.css')
shutil.copy(ROOT / 'dist/app.js', WEB / 'dist/app.js')
shutil.copytree(ROOT / 'audio', WEB / 'audio')

# 每次内容变化，文件地址跟着变，学习机不会一直用旧缓存
digest = hashlib.sha256()
for f in [ROOT / 'index.html', ROOT / 'src/style.css', ROOT / 'dist/app.js', *sorted((ROOT / 'audio').glob('*.mp3'))]:
    digest.update(f.name.encode())
    digest.update(f.read_bytes())
version = digest.hexdigest()[:10]

html = (ROOT / 'index.html').read_text(encoding='utf-8')
for old, new in [
    ('src/style.css"', f'src/style.css?v={version}"'),
    ('dist/app.js"', f'dist/app.js?v={version}"'),
    ('</head>', '  <link rel="manifest" href="manifest.webmanifest" />\n  <link rel="icon" href="icon-192.png" />\n</head>'),
    ('</body>', "  <script>if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(function () {});</script>\n</body>"),
]:
    assert html.count(old) == 1, old
    html = html.replace(old, new)
(WEB / 'index.html').write_text(html, encoding='utf-8')

# 图标：封面截图不稳定，直接用水彩道具图裁方
icon = Image.open(ROOT / 'tools/icon.png').convert('RGB')
for size in (192, 512):
    icon.resize((size, size), Image.LANCZOS).save(WEB / f'icon-{size}.png')

(WEB / 'manifest.webmanifest').write_text(json.dumps({
    'name': '车车工厂', 'short_name': '车车工厂', 'lang': 'zh-CN',
    'start_url': './index.html', 'scope': './', 'display': 'fullscreen', 'orientation': 'landscape',
    'background_color': '#b6dbf5', 'theme_color': '#b6dbf5',
    'icons': [{'src': f'icon-{s}.png', 'sizes': f'{s}x{s}', 'type': 'image/png'} for s in (192, 512)],
}, ensure_ascii=False, indent=2), encoding='utf-8')

core = ['./index.html', f'./src/style.css?v={version}', f'./dist/app.js?v={version}']
voices = [f'./audio/{f.name}' for f in sorted((ROOT / 'audio').glob('*.mp3'))]
sw = (ROOT / 'tools/sw.template.js').read_text(encoding='utf-8')
sw = sw.replace('__VERSION__', json.dumps(version)).replace('__CORE__', json.dumps(core)).replace('__VOICES__', json.dumps(voices))
(WEB / 'sw.js').write_text(sw, encoding='utf-8')

total = sum(f.stat().st_size for f in WEB.rglob('*') if f.is_file())
print(f'web/ 版本 {version}，{total / 1e6:.1f} MB，语音 {len(voices)} 条')
