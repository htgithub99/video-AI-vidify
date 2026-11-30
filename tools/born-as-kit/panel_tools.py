import json
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps

KIT_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, KIT_DIR)
import annotate


def load_alpha_key():
    from rembg import new_session
    src = open(os.path.join(KIT_DIR, "alpha_key.py"), encoding="utf-8").read()
    ns = {}
    exec(src.split("\nobjects = ")[0], ns)
    return ns["key"], new_session("isnet-general-use")


def find_valley_1d(profile, lo_frac=0.38, hi_frac=0.62):
    n = len(profile)
    lo = max(1, int(n * lo_frac))
    hi = min(n - 1, int(n * hi_frac))
    kernel = np.ones(11) / 11.0
    smooth = np.convolve(profile.astype(float), kernel, mode="same")
    return lo + int(np.argmin(smooth[lo:hi]))


def crop_tight_rgba(arr, min_alpha=18):
    a = arr[..., 3] >= min_alpha
    ys = np.where(a.any(1))[0]
    xs = np.where(a.any(0))[0]
    if not len(ys) or not len(xs):
        return Image.fromarray(arr, "RGBA")
    sub = arr[int(ys.min()):int(ys.max()) + 1, int(xs.min()):int(xs.max()) + 1].copy()
    sub[sub[..., 3] < 16, 3] = 0
    return Image.fromarray(sub, "RGBA")


def extract_four_islands(arr):
    """Extract 4 whole character RGBA crops using connected components when no 2x2 black grid line is present."""
    from scipy import ndimage

    h, w = arr.shape[:2]
    mask = arr[..., 3] >= 24
    # Bridge tiny internal line gaps without merging separate characters
    struct = np.ones((9, 9), dtype=bool)
    dilated = ndimage.binary_dilation(mask, structure=struct)
    labeled, num_feat = ndimage.label(dilated)
    comps = []
    min_area = max(400, int(h * w * 0.003))
    for lbl in range(1, num_feat + 1):
        ys, xs = np.where((labeled == lbl) & mask)
        if len(ys) < min_area:
            continue
        y0, y1 = int(ys.min()), int(ys.max()) + 1
        x0, x1 = int(xs.min()), int(xs.max()) + 1
        comps.append({
            "lbl": lbl,
            "area": len(ys),
            "x0": x0,
            "x1": x1,
            "y0": y0,
            "y1": y1,
            "cx": 0.5 * (x0 + x1),
            "cy": 0.5 * (y0 + y1),
        })

    if len(comps) < 4:
        return None

    # Keep the 4 largest character islands
    comps.sort(key=lambda c: c["area"], reverse=True)
    top4 = comps[:4]
    cy_span = max(c["cy"] for c in top4) - min(c["cy"] for c in top4)
    if cy_span < h * 0.28:
        # 1x4 horizontal row layout: sort strictly left-to-right
        top4.sort(key=lambda c: c["cx"])
    else:
        # 2x2 unlined layout: sort top-two left-to-right, then bottom-two left-to-right
        top4.sort(key=lambda c: c["cy"])
        upper = sorted(top4[:2], key=lambda c: c["cx"])
        lower = sorted(top4[2:], key=lambda c: c["cx"])
        top4 = upper + lower

    crops = []
    for c in top4:
        iso = arr[c["y0"]:c["y1"], c["x0"]:c["x1"]].copy()
        sub_lbl = labeled[c["y0"]:c["y1"], c["x0"]:c["x1"]]
        iso[sub_lbl != c["lbl"], 3] = 0
        iso[iso[..., 3] < 16, 3] = 0
        crops.append(Image.fromarray(iso, "RGBA"))
    return crops


def slice_bible(src_sheet, out_png_dir):
    """Key a Character Bible sheet (2x2 black-grid OR unlined 1x4 / 2x2) and extract 4 clean whole portraits + mirrored iconic."""
    os.makedirs(out_png_dir, exist_ok=True)
    key_fn, session = load_alpha_key()

    raw_rgb = trim_uniform_outer_border(np.asarray(Image.open(src_sheet).convert("RGB")), max_frac=0.03)
    rh, rw = raw_rgb.shape[:2]
    gray = raw_rgb.mean(axis=2)
    mid_y = find_grid_seam(gray, axis=0)
    mid_x = find_grid_seam(gray, axis=1)
    has_black_cross = float(gray[mid_y].mean()) < 48.0 and float(gray[:, mid_x].mean()) < 48.0

    specs = [
        ("hero_baby", "person", 0.65),
        ("hero_child", "bust", 0.85),
        ("hero_prime", "bust", 0.88),
        ("hero_iconic", "bust", 0.88),
    ]
    crops = None

    if has_black_cross:
        ins_x = max(6, int(rw * 0.008))
        ins_y = max(6, int(rh * 0.010))
        quads = [
            raw_rgb[ins_y:mid_y - ins_y, ins_x:mid_x - ins_x],
            raw_rgb[ins_y:mid_y - ins_y, mid_x + ins_x:rw - ins_x],
            raw_rgb[mid_y + ins_y:rh - ins_y, ins_x:mid_x - ins_x],
            raw_rgb[mid_y + ins_y:rh - ins_y, mid_x + ins_x:rw - ins_x],
        ]
        crops = []
        for qi, q_rgb in enumerate(quads):
            q_src = os.path.join(out_png_dir, f"_q{qi}_src.png")
            q_key = os.path.join(out_png_dir, f"_q{qi}_key.png")
            Image.fromarray(q_rgb, "RGB").save(q_src)
            key_fn(q_src, q_key, session, False, True)
            q_arr = np.asarray(Image.open(q_key).convert("RGBA"))
            crops.append(crop_tight_rgba(q_arr))
            for tmp_p in (q_src, q_key):
                try:
                    os.remove(tmp_p)
                except OSError:
                    pass
    else:
        keyed_tmp = os.path.join(out_png_dir, "_bible_keyed.png")
        key_fn(src_sheet, keyed_tmp, session, False, True)
        arr = np.asarray(Image.open(keyed_tmp).convert("RGBA"))
        try:
            os.remove(keyed_tmp)
        except OSError:
            pass
        crops = extract_four_islands(arr)
        if not crops:
            row_cut = find_valley_1d((arr[..., 3] > 20).sum(axis=1), 0.38, 0.62)
            top_col = find_valley_1d((arr[:row_cut, :, 3] > 20).sum(axis=0), 0.38, 0.62)
            bot_col = find_valley_1d((arr[row_cut:, :, 3] > 20).sum(axis=0), 0.38, 0.62)
            crops = [
                crop_tight_rgba(arr[:row_cut, :top_col]),
                crop_tight_rgba(arr[:row_cut, top_col:]),
                crop_tight_rgba(arr[row_cut:, :bot_col]),
                crop_tight_rgba(arr[row_cut:, bot_col:]),
            ]

    out_meta = {}
    for (name, kind, hm), im in zip(specs, crops):
        dst = os.path.join(out_png_dir, f"{name}.png")
        im.save(dst)
        m = annotate.measure_one({"name": name, "png": dst, "kind": kind})
        out_meta[name] = {
            "name": name,
            "kind": kind,
            "heightM": hm,
            "facing": "r",
            "aspect": m.get("aspect", round(im.width / max(1, im.height), 4)),
            "foot": m.get("foot", 0.5),
            "pad": m.get("pad", 0.0),
            "face": m.get("face"),
            "mouth": m.get("mouth"),
            "px": [im.width, im.height],
        }
        if name == "hero_iconic":
            mir_im = ImageOps.mirror(im)
            mir_dst = os.path.join(out_png_dir, "hero_iconic_l.png")
            mir_im.save(mir_dst)
            m2 = annotate.measure_one({"name": "hero_iconic_l", "png": mir_dst, "kind": "bust"})
            out_meta["hero_iconic_l"] = {
                "name": "hero_iconic_l",
                "kind": "bust",
                "heightM": hm,
                "facing": "l",
                "aspect": m2.get("aspect", round(mir_im.width / max(1, mir_im.height), 4)),
                "foot": m2.get("foot", 0.5),
                "pad": m2.get("pad", 0.0),
                "face": m2.get("face"),
                "mouth": m2.get("mouth"),
                "px": [mir_im.width, mir_im.height],
            }
    print(json.dumps(out_meta))


def trim_uniform_outer_border(rgb_arr, max_frac=0.03):
    """Trim uniform solid black or solid white outer letterbox borders if present."""
    h, w = rgb_arr.shape[:2]
    gray = rgb_arr.mean(axis=2)
    max_y = max(2, int(h * max_frac))
    max_x = max(2, int(w * max_frac))

    def is_border_line(vals):
        std = float(np.std(vals))
        mean = float(np.mean(vals))
        return std < 8.5 and (mean < 22.0 or mean > 236.0)

    top = 0
    while top < max_y and is_border_line(gray[top]):
        top += 1
    bot = h
    while h - bot < max_y and bot > top + 20 and is_border_line(gray[bot - 1]):
        bot -= 1
    left = 0
    while left < max_x and is_border_line(gray[:, left]):
        left += 1
    right = w
    while w - right < max_x and right > left + 20 and is_border_line(gray[:, right - 1]):
        right -= 1
    return rgb_arr[top:bot, left:right]


def find_grid_seam(gray_2d, axis):
    """
    Find exact 50% divider seam along axis (0 = horizontal seam y, 1 = vertical seam x).
    Looks in [0.475..0.525] for the line with lowest pixel variance (uniform black/white divider).
    """
    n = gray_2d.shape[axis]
    lo = max(4, int(n * 0.475))
    hi = min(n - 4, int(n * 0.525))
    stds = np.std(gray_2d, axis=1 - axis)[lo:hi]
    best = lo + int(np.argmin(stds))
    if float(np.min(stds)) > 24.0:
        return n // 2
    return best


def slice_grid(args):
    """args: [src_grid, out_w, out_h, dst1, dst2, dst3, dst4]"""
    src_grid = args[0]
    out_w, out_h = int(args[1]), int(args[2])
    dsts = args[3:7]

    im = Image.open(src_grid).convert("RGB")
    arr = trim_uniform_outer_border(np.asarray(im))
    h, w = arr.shape[:2]
    gray = arr.mean(axis=2)

    mid_x = find_grid_seam(gray, axis=1)
    mid_y = find_grid_seam(gray, axis=0)

    # Inset slightly past the center divider & outer rim so zero gutter line remains
    pad_in_x = max(5, int(w * 0.0055))
    pad_in_y = max(5, int(h * 0.0055))
    pad_out_x = max(2, int(w * 0.002))
    pad_out_y = max(2, int(h * 0.002))

    quads = [
        arr[pad_out_y:mid_y - pad_in_y, pad_out_x:mid_x - pad_in_x],
        arr[pad_out_y:mid_y - pad_in_y, mid_x + pad_in_x:w - pad_out_x],
        arr[mid_y + pad_in_y:h - pad_out_y, pad_out_x:mid_x - pad_in_x],
        arr[mid_y + pad_in_y:h - pad_out_y, mid_x + pad_in_x:w - pad_out_x],
    ]

    saved = []
    target_ratio = out_w / max(1.0, float(out_h))
    for q_arr, dst in zip(quads, dsts):
        if not dst or dst == "-":
            continue
        qh, qw = q_arr.shape[:2]
        # Center-crop subtly if aspect differs slightly from target_ratio so nothing stretches
        cur_ratio = qw / max(1.0, float(qh))
        if cur_ratio > target_ratio * 1.02:
            want_w = int(round(qh * target_ratio))
            x0 = max(0, (qw - want_w) // 2)
            q_arr = q_arr[:, x0:x0 + want_w]
        elif cur_ratio < target_ratio * 0.98:
            want_h = int(round(qw / target_ratio))
            y0 = max(0, (qh - want_h) // 2)
            q_arr = q_arr[y0:y0 + want_h, :]

        q_im = Image.fromarray(q_arr, "RGB").resize((out_w, out_h), Image.Resampling.LANCZOS)
        q_im = q_im.filter(ImageFilter.UnsharpMask(radius=0.9, percent=38, threshold=3))
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        q_im.save(dst, quality=93)
        saved.append(dst)

    print(json.dumps({"saved": saved, "mid": [mid_x, mid_y], "size": [w, h]}))


def anchor_sheets(manifest, prefix):
    """Build 3x3 numbered contact sheets of panels for Vision anchor measurement."""
    items = json.load(open(manifest, encoding="utf-8"))
    cols, rows = 3, 3
    per = cols * rows
    sample = Image.open(items[0]["file"]) if items else None
    is_vert = bool(sample and sample.height > sample.width)
    tw, th = (360, 640) if is_vert else (640, 360)
    band = 38
    lab = annotate.font(28)
    out = []
    for s in range(0, len(items), per):
        part = items[s:s + per]
        r_cnt = (len(part) + cols - 1) // cols
        sheet = Image.new("RGB", (cols * tw, r_cnt * (th + band)), (18, 18, 22))
        d = ImageDraw.Draw(sheet)
        for i, it in enumerate(part):
            x = (i % cols) * tw
            y = (i // cols) * (th + band)
            im = Image.open(it["file"]).convert("RGB").resize((tw - 8, th - 8), Image.Resampling.LANCZOS)
            sheet.paste(im, (x + 4, y + 4))
            d.rectangle([x + 2, y + 2, x + tw - 2, y + th - 2], outline=(90, 95, 110), width=2)
            d.text((x + 12, y + th + 4), f"#{s + i + 1} ({it['id']})", fill=(255, 228, 60), font=lab)
        f = f"{prefix}_{s // per + 1}.jpg"
        sheet.save(f, quality=86)
        out.append({"file": f, "start": s + 1, "count": len(part)})
    print(json.dumps(out))


if __name__ == "__main__":
    mode = sys.argv[1]
    if mode == "bible":
        slice_bible(sys.argv[2], sys.argv[3])
    elif mode == "slice_grid":
        slice_grid(sys.argv[2:])
    elif mode == "anchors":
        anchor_sheets(sys.argv[2], sys.argv[3])
