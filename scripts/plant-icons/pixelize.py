"""
Turns the renders from render.mjs into pixel icons (16x16, like every other icon; or ICON_SIZE as given to render.mjs) and writes them into src/ui/pixelIcons.ts,
between the <plant-icons> markers (replacing what was there):

    python3 scripts/plant-icons/pixelize.py [rendersDir]

Each 6x6 block of the render becomes one pixel (its most common colour, so edges stay crisp), the
colours are reduced to at most 13, and a one-pixel outline in a deep tone of the plant's main colour
goes around it, as the art direction asks of every icon. Needs Pillow.
"""
import glob, os, re, sys
from collections import Counter
from PIL import Image

N, K, COLOURS = int(os.environ.get('ICON_SIZE', 16)), 6, 12
CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ICONS = os.path.join(ROOT, 'src/ui/pixelIcons.ts')


def pixelize(path):
    im = Image.open(path).convert('RGBA')
    inner = N - 2
    im = im.resize((inner * K, inner * K), Image.NEAREST)
    out = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    for by in range(inner):
        for bx in range(inner):
            px = [im.getpixel((bx * K + i, by * K + j)) for j in range(K) for i in range(K)]
            op = [p for p in px if p[3] > 128]
            if len(op) < len(px) * 0.38:
                continue
            q = Counter((p[0] // 8, p[1] // 8, p[2] // 8) for p in op).most_common(1)[0][0]
            sel = [p for p in op if (p[0] // 8, p[1] // 8, p[2] // 8) == q]
            out.putpixel((bx + 1, by + 1), tuple(sum(p[i] for p in sel) // len(sel) for i in range(3)) + (255,))
    rgb = Image.new('RGB', (N, N))
    rgb.paste(out, mask=out.split()[3])
    pal = rgb.quantize(colors=COLOURS + 1, method=Image.Quantize.MEDIANCUT)
    p = pal.getpalette()
    res = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    for y in range(N):
        for x in range(N):
            if out.getpixel((x, y))[3]:
                i = pal.getpixel((x, y))
                res.putpixel((x, y), (p[i * 3], p[i * 3 + 1], p[i * 3 + 2], 255))
    main = Counter(res.getpixel((x, y))[:3] for y in range(N) for x in range(N) if res.getpixel((x, y))[3]).most_common(1)[0][0]
    deep = tuple(int(v * 0.32) for v in main) + (255,)
    edge = [
        (x, y)
        for y in range(N)
        for x in range(N)
        if not res.getpixel((x, y))[3]
        and any(0 <= x + dx < N and 0 <= y + dy < N and res.getpixel((x + dx, y + dy))[3] == 255 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))
    ]
    for xy in edge:
        res.putpixel(xy, deep)
    return res


def to_ts(name, im):
    cols = sorted({im.getpixel((x, y))[:3] for y in range(N) for x in range(N) if im.getpixel((x, y))[3]})
    cmap = {c: CHARS[i] for i, c in enumerate(cols)}
    palette = ', '.join(f"{cmap[c]}: '#{c[0]:02x}{c[1]:02x}{c[2]:02x}'" for c in cols)
    rows = '\n'.join(
        "      '" + ''.join(cmap[im.getpixel((x, y))[:3]] if im.getpixel((x, y))[3] else '.' for x in range(N)) + "',"
        for y in range(N)
    )
    return f'  plant_{name}: {{\n    palette: {{ {palette} }},\n    rows: [\n{rows}\n    ],\n  }},'


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'scripts/plant-icons/renders')
    blocks = [to_ts(os.path.basename(f)[:-4], pixelize(f)) for f in sorted(glob.glob(os.path.join(src, '*.png')))]
    body = '\n'.join(blocks)
    ts = open(ICONS).read()
    start, end = '  // <plant-icons>', '  // </plant-icons>'
    block = (
        f'{start} Generated from the voxel models by scripts/plant-icons ({N}x{N}); regenerate rather than edit.\n'
        f'{body}\n{end}'
    )
    if start in ts:
        ts = re.sub(re.escape(start) + r'.*?' + re.escape(end), lambda _: block, ts, flags=re.S)
    else:
        ts = ts.replace('\n} satisfies', f'\n{block}\n}} satisfies', 1) if '\n} satisfies' in ts else ts.replace('\n};\n\nexport type PixelIconName', f'\n{block}\n}};\n\nexport type PixelIconName', 1)
    open(ICONS, 'w').write(ts)
    print(f'Wrote {len(blocks)} plant icons to {ICONS}')


if __name__ == '__main__':
    main()
