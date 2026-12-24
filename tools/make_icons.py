"""用 tools/icon.png 生成网页图标和安卓图标。换 logo 后运行：.venv/bin/python 或 python3 tools/make_icons.py"""
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / 'android/app/src/main/res'
src = Image.open(ROOT / 'tools/icon.png').convert('RGB')
N = src.width


def widen(im, total):
    """把四边的天空颜色向外延伸，得到更大的画布（主体居中、不变形）。"""
    n = im.width
    pad = (total - n) // 2
    out = Image.new('RGB', (total, total))
    out.paste(im.crop((0, 0, n, 1)).resize((n, pad)), (pad, 0))
    out.paste(im.crop((0, n - 1, n, n)).resize((n, total - n - pad)), (pad, pad + n))
    out.paste(im, (pad, pad))
    out.paste(out.crop((pad, 0, pad + 1, total)).resize((pad, total)), (0, 0))
    out.paste(out.crop((pad + n - 1, 0, pad + n, total)).resize((total - n - pad, total)), (pad + n, 0))
    return out


def rounded(im, size, radius):
    big = im.resize((size * 4, size * 4), Image.LANCZOS).convert('RGBA')
    mask = Image.new('L', big.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size * 4 - 1, size * 4 - 1), int(size * 4 * radius), fill=255)
    big.putalpha(mask)
    return big.resize((size, size), Image.LANCZOS)


for s in (192, 512):
    src.resize((s, s), Image.LANCZOS).save(ROOT / f'tools/icon-{s}.png', optimize=True)

# 自适应图标画布 108dp，桌面只露出中间 72dp；主体图占 66dp，圆形桌面也不会切到车轮
wide = widen(src, round(N * 108 / 66))
for name, k in (('mdpi', 1), ('hdpi', 1.5), ('xhdpi', 2), ('xxhdpi', 3), ('xxxhdpi', 4)):
    d = RES / f'mipmap-{name}'
    d.mkdir(parents=True, exist_ok=True)
    wide.resize((round(108 * k),) * 2, Image.LANCZOS).save(d / 'ic_launcher_art.png', optimize=True)
    rounded(src, round(48 * k), 0.22).save(d / 'ic_launcher.png', optimize=True)
(RES / 'drawable-nodpi').mkdir(parents=True, exist_ok=True)
rounded(src, 512, 0.22).save(RES / 'drawable-nodpi/logo.png', optimize=True)

# 预览：圆形、圆角方形、小尺寸
vis = wide.crop([round(wide.width * a) for a in (1 / 6, 1 / 6, 5 / 6, 5 / 6)])
sheet = Image.new('RGB', (900, 340), '#ffffff')
x = 20
for size, r in ((300, 0.5), (300, 0.24), (96, 0.5), (48, 0.24)):
    i = rounded(vis, size, r)
    sheet.paste(i, (x, 20), i)
    x += size + 20
sheet.save('/tmp/bug/icons.png')
