import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage

def face_box(png, meta, top=0.5):
    im = np.asarray(Image.open(png).convert("RGBA")).astype(float) / 255
    x0, y0, w, h = meta["x"], meta["y"], meta["w"], meta["h"]
    full_a = im[y0:y0 + h, x0:x0 + w, 3] > 0.5
    opaque_rows = np.where(full_a.any(1))[0]
    yt = int(opaque_rows.min()) if len(opaque_rows) else 0
    head_lim = min(h, yt + int(h * (0.65 if top > 0.6 else 0.30)))
    sub = im[y0:y0 + head_lim, x0:x0 + w]
    r, g, b, a = sub[..., 0], sub[..., 1], sub[..., 2], sub[..., 3]
    mx, mn = sub[..., :3].max(-1), sub[..., :3].min(-1)
    sat = (mx - mn) / np.maximum(mx, 1e-3)
    hue = np.where(mx == r, ((g - b) / np.maximum(mx - mn, 1e-3)) * 60, 0)
    skin = (a > 0.5) & (mx == r) & (mx > 0.58) & (sat > 0.14) & (sat < 0.60) & (hue > 6) & (hue < 44)
    lab, n = ndimage.label(ndimage.binary_opening(skin, iterations=1))
    sizes = ndimage.sum(skin, lab, range(1, n + 1)) if n else []
    max_top = yt + int(h * (0.48 if top > 0.6 else 0.22))
    big = [
        i + 1
        for i in range(n)
        if sizes[i] >= max(sizes) * 0.25
        and sizes[i] > 30
        and np.where(lab == i + 1)[0].min() <= max_top
    ] if n else []
    if not big:
        crown_b = min(h, yt + max(4, int(h * (0.42 if top > 0.6 else 0.16))))
        cols = np.where(im[y0 + yt:y0 + crown_b, x0:x0 + w, 3].max(0) > 0.5)[0]
        if len(cols):
            fl, fr = float(cols.min()), float(cols.max())
            c = (fl + fr) / 2.0
            hw = min((fr - fl) / 2.0, h * (0.24 if top > 0.6 else 0.09))
        else:
            c, hw = w / 2.0, h * 0.07
        return {
            "l": round(max(0.0, (c - hw) / w), 4),
            "r": round(min(1.0, (c + hw) / w), 4),
            "t": round(yt / h, 4),
            "b": round(crown_b / h, 4),
        }
    body = im[y0 + int(h * 0.25):y0 + int(h * 0.6), x0:x0 + w, 3] > 0.5
    bx = np.median(np.where(body)[1]) if body.any() else w / 2
    k = min(big, key=lambda i: abs(np.where(lab == i)[1].mean() - bx) / w + np.where(lab == i)[0].min() / max(1, head_lim) * 0.35)
    ys, xs = np.where(lab == k)
    fl, fr, ft, fb = int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())
    max_fh = int(h * (0.48 if top > 0.6 else 0.18))
    if fb - ft > max_fh:
        fb = ft + max_fh
    fw, fh = max(4, fr - fl), max(4, fb - ft)
    col = (sub[..., 3] > 0.5)
    hx0, hx1 = max(0, int(fl - fw * 0.15)), min(w, int(fr + fw * 0.15))
    rows = np.where(col[:ft + 1, hx0:hx1].any(1))[0]
    ht = int(rows.min()) if len(rows) else ft
    ht = max(ht, int(ft - fh * 1.1))
    return {
        "l": round(max(0.0, float(fl - fw * 0.12) / w), 4),
        "r": round(min(1.0, float(fr + fw * 0.12) / w), 4),
        "t": round(max(0.0, ht / h), 4),
        "b": round(min(1.0, float(fb) / h), 4),
    }

if __name__ == "__main__":
    root, out = sys.argv[1], sys.argv[2]
    res = {}
    for n in sys.argv[3:]:
        j = next((q for q in (f"{root}/{n}.json", f"{root}/pose/{n}.json") if os.path.exists(q)), None)
        if j:
            png = f"{root}/pose/{n}.png" if os.path.exists(f"{root}/pose/{n}.png") else f"{root}/key/{n}.png"
            meta = json.load(open(j))["meta"]
        else:
            png = f"{root}/png/{n}.png"
            w, h = Image.open(png).size
            meta = {"x": 0, "y": 0, "w": w, "h": h}
        res[n] = face_box(png, meta, 0.8 if n.startswith("bust") else 0.5)
    json.dump(res, open(out, "w"), indent=0)
    print(json.dumps(res))
