"""
Toby's Day art import: a source picture (PNG/WebP from ChatGPT) -> the WebP files the game loads.

    python scripts/art_import.py <source> <name> [--kind room|sprite]

room   (default) an opaque room picture: writes
       src/pages/games/tobys-day/art/rooms/<name>-1536.webp and -1024.webp
sprite a transparent cut-out: writes .../art/sprites/<name>-768.webp (and -384), trimmed to its edges

It also prints each file's size against its budget, and for rooms the average colour of each
edge (the code paints the area outside the picture with these, so the picture's edges blend in).
Needs Pillow (pip install pillow).
"""
import argparse
import os
import sys

from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'pages', 'games', 'tobys-day', 'art')
BUDGET_KB = {1536: 140, 1024: 80, 768: 70, 384: 35}


def save(img, path, quality, budget):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, 'WEBP', quality=quality, method=6)
    kb = os.path.getsize(path) / 1024
    flag = 'OK' if kb <= budget else f'OVER BUDGET ({budget} KB)'
    print(f'  {os.path.relpath(path)}  {img.size[0]}x{img.size[1]}  {kb:.0f} KB  {flag}')
    return kb


def edge_colours(img, band=6):
    w, h = img.size
    rgb = img.convert('RGB')

    def avg(box):
        part = rgb.crop(box).resize((1, 1), Image.LANCZOS)
        return '#%02X%02X%02X' % part.getpixel((0, 0))
    return {
        'top': avg((0, 0, w, band)),
        'left': avg((0, 0, band, h)),
        'right': avg((w - band, 0, w, h)),
        'bottom': avg((0, h - band, w, h)),
        'leftFloor': avg((0, int(h * 0.75), band, h)),
        'rightFloor': avg((w - band, int(h * 0.75), w, h)),
    }


def room(src, name):
    img = Image.open(src).convert('RGB')
    if img.size != (1536, 1024):
        img = img.resize((1536, 1024), Image.LANCZOS)
    for width in (1536, 1024):
        out = img if width == 1536 else img.resize((width, width * 2 // 3), Image.LANCZOS)
        save(out, os.path.join(ROOT, 'rooms', f'{name}-{width}.webp'), 72, BUDGET_KB[width])
    print('  edge colours:', edge_colours(img))


def sprite(src, name):
    img = Image.open(src).convert('RGBA')
    alpha = img.getchannel('A')
    if alpha.getextrema()[0] == 255:
        sys.exit('This picture has no transparency. Ask ChatGPT for a transparent background, '
                 'or on plain white and remove the white first.')
    img = img.crop(alpha.getbbox())
    for width in (768, 384):
        scale = width / max(img.size)
        out = img if scale >= 1 else img.resize((round(img.size[0] * scale), round(img.size[1] * scale)), Image.LANCZOS)
        save(out, os.path.join(ROOT, 'sprites', f'{name}-{width}.webp'), 72, BUDGET_KB[width])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('source')
    parser.add_argument('name')
    parser.add_argument('--kind', choices=['room', 'sprite'], default='room')
    args = parser.parse_args()
    (room if args.kind == 'room' else sprite)(args.source, args.name)
