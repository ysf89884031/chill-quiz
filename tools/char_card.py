"""把一張角色參考圖整理成 1920×1080 的題目圖（小修，不重畫）。
用法：python3 -I tools/char_card.py <來源圖> <輸出.jpg> [--white]
- 比例接近 16:9（寬高比 ≥ 1.7）：等比放大後裁成 16:9。
- 白底（四邊多半是白色，或加 --white）：去掉白底，角色置中、高度約 90%，背景用角色主色的淡漸層。
- 其他：原圖等比放到畫面高度、置中，左右用同一張圖放大模糊後補滿。
最後輕微銳化，存成 JPG 品質 88。
"""
import sys
from collections import deque
import numpy as np
from PIL import Image, ImageFilter, ImageDraw, ImageEnhance

W, H = 1920, 1080


def white_cut(im):
    a = np.asarray(im).astype(int)
    h, w, _ = a.shape
    wm = a.min(axis=2) > 232
    bg = np.zeros((h, w), bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if wm[y, x] and not bg[y, x]:
                bg[y, x] = True; q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if wm[y, x] and not bg[y, x]:
                bg[y, x] = True; q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and wm[ny, nx] and not bg[ny, nx]:
                bg[ny, nx] = True; q.append((ny, nx))
    alpha = Image.fromarray(((~bg) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(1))
    out = im.convert('RGBA'); out.putalpha(alpha)
    return out


def gradient(col):
    g = Image.new('RGB', (W, H)); d = ImageDraw.Draw(g)
    c = np.array(col, float); base = np.array([235, 238, 245], float)
    for y in range(H):
        t = y / H
        cc = c * (1 - t) * 0.35 + base * (1 - 0.35 * (1 - t))
        d.line([(0, y), (W, y)], fill=tuple(int(v) for v in np.clip(cc, 0, 255)))
    return g


def make(src_path, out_path, force_white=False):
    src = Image.open(src_path).convert('RGB'); w, h = src.size
    box = None
    a = np.asarray(src.resize((100, max(1, int(100 * h / w)))))
    edge = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]])
    white = (edge.min(axis=1) > 232).mean()
    if w / h >= 1.7:
        s = max(W / w, H / h); im = src.resize((round(w * s), round(h * s)), Image.LANCZOS)
        x = (im.size[0] - W) // 2; y = (im.size[1] - H) // 2
        canvas = im.crop((x, y, x + W, y + H)); mode = '裁成16:9'
    elif force_white or white >= 0.85:
        cut = white_cut(src); cut = cut.crop(cut.getbbox()); cw, ch = cut.size
        px = np.asarray(src).reshape(-1, 3); px = px[px.min(axis=1) < 232]
        canvas = gradient(px.mean(axis=0) if len(px) else (200, 200, 210))
        s = min(H * 0.9 / ch, W * 0.9 / cw); cut = cut.resize((round(cw * s), round(ch * s)), Image.LANCZOS)
        px0, py0 = (W - cut.size[0]) // 2, H - cut.size[1] - round(H * 0.05)
        canvas.paste(cut, (px0, py0), cut); mode = '去白底置中'
        box = [round(px0 / W * 100), round(py0 / H * 100), round(cut.size[0] / W * 100), round(cut.size[1] / H * 100)]
    else:
        s = max(W / w, H / h)
        bgim = src.resize((round(w * s), round(h * s)))
        bx = (bgim.size[0] - W) // 2; by = (bgim.size[1] - H) // 2
        bgim = bgim.crop((bx, by, bx + W, by + H)).filter(ImageFilter.GaussianBlur(40))
        canvas = ImageEnhance.Brightness(bgim).enhance(0.75)
        fg = src.resize((round(w * H / h), H), Image.LANCZOS)
        canvas.paste(fg, ((W - fg.size[0]) // 2, 0)); mode = '原圖置中＋模糊延伸背景'
    canvas = canvas.filter(ImageFilter.UnsharpMask(radius=1.5, percent=60, threshold=2))
    canvas.save(out_path, quality=88)
    return mode, box


if __name__ == '__main__':
    print(make(sys.argv[1], sys.argv[2], '--white' in sys.argv))
