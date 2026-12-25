#!/usr/bin/env python3
"""把 Canva 匯出的白底公仔圖去背、對齊，輸出辦公室用的 webp。
用法: cut_sprites.py SRC_DIR OUT_DIR   (SRC_DIR 內含 full/point/thumb/present/face.png)"""
import sys, pathlib
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd

src, out = map(pathlib.Path, sys.argv[1:3])


def cut(im, keep_box):
    """去白底。keep_box 是白襯衫範圍，裡面封閉的白色保留。"""
    a = np.asarray(im.convert("RGB")).astype(int)
    white = a.min(2) >= 238
    lab, n = nd.label(white)
    edge = set(np.unique(np.r_[lab[0], lab[:, 0], lab[:, -1]])) - {0}
    sizes = nd.sum(white, lab, range(n + 1))
    bright = nd.mean(a.min(2), lab, range(n + 1))
    x0, y0, x1, y1 = keep_box
    bg = np.isin(lab, list(edge))
    for i, s in enumerate(nd.find_objects(lab), 1):
        if i in edge or sizes[i] < 8 or bright[i] < 247:
            continue
        cy, cx = (s[0].start + s[0].stop) / 2, (s[1].start + s[1].stop) / 2
        if not (x0 < cx < x1 and y0 < cy < y1):
            bg |= lab == i
    bg = nd.binary_dilation(bg, iterations=1)
    alpha = Image.fromarray(((~bg) * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(0.8))
    # 把邊緣的白色換成鄰近的內部顏色，避免白邊
    inner = nd.binary_erosion(~bg, iterations=2)
    idx = nd.distance_transform_edt(~inner, return_distances=False, return_indices=True)
    rgb = np.where(inner[..., None], a, a[idx[0], idx[1]]).astype("uint8")
    return Image.fromarray(np.dstack([rgb, np.asarray(alpha)]), "RGBA")


def place(im, size, cx, base):
    """以 cx 為水平中心、最低點對齊 base，貼進 size x size 畫布。"""
    b = im.getchannel("A").point(lambda v: 255 * (v > 128)).getbbox()
    c = Image.new("RGBA", (size, size))
    c.paste(im, (round(size / 2 - cx), base - b[3]))
    return c


def head_center(im, h):
    xs = np.where(np.asarray(im)[:h, :, 3] > 128)[1]
    return (xs.min() + xs.max()) / 2


def save(im, name, px):
    im.resize((px, px), Image.LANCZOS).save(out / f"{name}.webp", quality=90, method=6)


W = 1456
for n in ["full", "point", "thumb", "present"]:
    im = cut(Image.open(src / f"{n}.png"), (380, 380, 660, 760))
    im = place(im, W, head_center(im, 480), 1440)
    save(im, "stand" if n == "full" else n, 640)
    if n == "full":
        # 走路兩格：裙襬以下左右腿輪流抬高
        a = np.asarray(im)
        rows = np.where(a[..., 3].max(1) > 128)[0]
        hem = 1440 - 340
        mid = W // 2 + int(np.argmin((a[hem + 60:hem + 200, W // 2 - 60:W // 2 + 60, 3] > 128).sum(0))) - 60
        for k in (0, 1):
            body = im.copy(); body.paste((0, 0, 0, 0), (0, hem, W, W))
            f = Image.new("RGBA", (W, W))
            for side, box in enumerate([(0, hem - 60, mid, W), (mid, hem - 60, W, W)]):
                leg = im.crop(box)
                f.alpha_composite(leg, (box[0], box[1] - (52 if side == k else 0)))
            up = Image.new("RGBA", (W, W)); up.paste(f.crop((0, hem - 60, W, W)), (0, hem - 60))
            up.alpha_composite(body)
            save(up, f"walk{k}", 640)

sheet = Image.open(src / "face.png")
for i, n in enumerate(["smile", "laugh", "oh", "wink", "think", "talk"]):
    x, y = i % 3 * 512, i // 3 * 512
    im = cut(sheet.crop((x, y, x + 512, y + 512)), (175, 215, 425, 512))
    im = place(im, 512, head_center(im, 330), 512)
    save(im, n, 420)
