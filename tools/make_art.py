#!/usr/bin/env python3
"""把水彩效果图处理成游戏素材，写入 src/art.js。

规则（防止变形）：
- 天空贴图必须和 road.js 里天空平面的宽高比一致（SKY_ASPECT = 520 / 210），
  只裁剪、不拉伸。
- 道具（地标卡片）的宽高比由真实像素计算后写入 aspect，road.js 按它排版。

用法：python3 tools/make_art.py
"""
import base64
import io
import re
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
ASSETS = Path('/Users/dongf/.cursor/projects/Users-dongf-Projects-little-car-factory/assets')
ART_JS = ROOT / 'src' / 'art.js'

SKY_ASPECT = 520 / 210          # road.js 里 PlaneGeometry(520, 210)
SKY_W = 1024
SKY_H = round(SKY_W / SKY_ASPECT)  # 414


PROP_BOXES = {
    'house': (48, 44, 396, 372), 'bakery': (424, 84, 744, 380), 'tree': (764, 52, 1060, 372), 'pine': (1084, 36, 1332, 372),
    'snowHouse': (48, 456, 392, 720), 'snowPine': (452, 400, 716, 724), 'snowman': (780, 436, 1008, 724), 'postbox': (1080, 456, 1276, 724),
}


def crop_to_aspect(im, x0, y0, x1, y1):
    """在给定矩形内裁剪，并对齐到天空比例（只裁，不缩放比例）。"""
    im = im.crop((x0, y0, x1, y1))
    return im.resize((SKY_W, SKY_H), Image.LANCZOS)


def sky_jpeg_url(im):
    buf = io.BytesIO()
    im.convert('RGB').save(buf, 'JPEG', quality=88)
    return 'data:image/jpeg;base64,' + base64.b64encode(buf.getvalue()).decode()


def prop_webp(im, target_h=480):
    """白底抠图（从四角洪水填充，保留主体白色），裁边，返回 (url, aspect)。"""
    im = im.convert('RGBA')
    w, h = im.size
    for seed in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]:
        ImageDraw.floodfill(im, seed, (0, 0, 0, 0), thresh=24)
    bbox = im.getchannel('A').getbbox()
    im = im.crop(bbox)
    tw = round(im.width * target_h / im.height)
    im = im.resize((tw, target_h), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, 'WEBP', quality=90, method=6)
    url = 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode()
    return url, round(im.width / im.height, 3)


def upsert_prop(text, key, url, aspect):
    line = f"  {key}: {{ url: '{url}', aspect: {aspect} }},"
    pat = re.compile(rf'^  {key}: \{{.*?\}},$', re.M)
    if pat.search(text):
        return pat.sub(lambda _m: line, text, count=1)
    return re.sub(r'(\n\};\s*)$', lambda m: '\n' + line + m.group(1), text, count=1)


def upsert_sky(text, key, url):
    line = f"  {key}: '{url}',"
    pat = re.compile(rf"^  {key}: 'data:image/jpeg;base64,[^']*',$", re.M)
    if pat.search(text):
        return pat.sub(lambda _m: line, text, count=1)
    return re.sub(r'(export const ART_SKY = \{[\s\S]*?)(\n\};)', lambda m: m.group(1) + '\n' + line + m.group(2), text, count=1)


def main():
    text = ART_JS.read_text(encoding='utf-8')

    # 1) 天空：广州专属 sunny（含广州塔剪影）、南岭/长江专属 hills（青山无广州塔）、沙漠/雪景同比例裁剪
    concept = Image.open(ASSETS / 'adventure-concept.png').convert('RGB')
    sunny = crop_to_aspect(concept, 424, 0, 424 + 816, 330)
    hills_im = Image.open(ASSETS / 'art-sky-hills.png').convert('RGB')
    # 裁掉边缘留白，按 SKY_ASPECT 居中取青山天空
    hw = hills_im.width - 80
    hh = round(hw / SKY_ASPECT)
    hills = crop_to_aspect(hills_im, 40, hills_im.height - 40 - hh, 40 + hw, hills_im.height - 40)
    sand = Image.open(ASSETS / 'art-sky-sand.png').convert('RGB')
    sand = crop_to_aspect(sand, 0, sand.height - 413, sand.width, sand.height)
    snow = Image.open(ASSETS / 'art-sky-snow.png').convert('RGB')
    snow = crop_to_aspect(snow, 0, snow.height - 413, snow.width, snow.height)

    sky = {
        'sunny': sky_jpeg_url(sunny),
        'hills': sky_jpeg_url(hills),
        'sand': sky_jpeg_url(sand),
        'snow': sky_jpeg_url(snow),
    }
    for key, url in sky.items():
        text = upsert_sky(text, key, url)

    # 2) 地标与路边全套水彩道具（按真实像素比例写入 aspect，绝不拉伸变形）
    props = {}
    props['landmark'] = prop_webp(Image.open(ASSETS / 'guangzhou-landmark.png'), 720)
    props['pony'] = prop_webp(Image.open(ASSETS / 'art-pony.png'), 420)

    def split_2x2(path, keys, target_h=480):
        sheet = Image.open(path)
        hw, hh = sheet.width // 2, sheet.height // 2
        boxes = [(0, 0, hw, hh), (hw, 0, sheet.width, hh), (0, hh, hw, sheet.height), (hw, hh, sheet.width, sheet.height)]
        for k, b in zip(keys, boxes):
            props[k] = prop_webp(sheet.crop(b), target_h)

    split_2x2(ASSETS / 'art-extra-1.png', ['windmill', 'lamp', 'arcade', 'pagoda'], 520)
    split_2x2(ASSETS / 'art-extra-2.png', ['sunflower', 'castle', 'cow', 'deer'], 440)
    split_2x2(ASSETS / 'art-region-1.png', ['palm', 'bamboo', 'tulou', 'willow'], 480)
    split_2x2(ASSETS / 'art-region-2.png', ['jiangnan', 'bridgeTower', 'poplar', 'courtyard'], 480)
    split_2x2(ASSETS / 'art-region-3.png', ['silo', 'passGate', 'birch', 'station'], 480)

    # 最早的 8 件：物件在图里不是等距排的，必须按真实轮廓裁，等分格子会切掉半棵树
    sheet = Image.open(ASSETS / 'art-props-sheet.png')
    for k, box in PROP_BOXES.items():
        props[k] = prop_webp(sheet.crop(box), 400)

    # 水果图是 3 列 2 行，带格子线，往里收 8 像素避开线
    fruit = Image.open(ASSETS / 'art-fruit.png')
    fw, fh = fruit.width // 3, fruit.height // 2
    for i, k in enumerate(['apple', 'banana', 'orange', 'grape', 'pear', 'peach']):
        x, y = (i % 3) * fw, (i // 3) * fh
        props[f'fruit_{k}'] = prop_webp(fruit.crop((x + 8, y + 8, x + fw - 8, y + fh - 8)), 240)

    for k, (url, aspect) in props.items():
        text = upsert_prop(text, k, url, aspect)

    ART_JS.write_text(text, encoding='utf-8')
    print('sky sizes:', SKY_W, 'x', SKY_H, 'ratio', round(SKY_W / SKY_H, 3), 'target', round(SKY_ASPECT, 3))
    print('props:', {k: v[1] for k, v in props.items()})


if __name__ == '__main__':
    main()
