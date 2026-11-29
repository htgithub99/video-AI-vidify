import sys, json, numpy as np
from PIL import Image
from scipy import ndimage

src, prefix = sys.argv[1], sys.argv[2]
expect = int(sys.argv[3]) if len(sys.argv) > 3 else 0
im = np.array(Image.open(src).convert("RGBA"))
a = im[:, :, 3] > 0
# Stage 1: sever any thin horizontal floor baseline in the bottom 16% of the sheet so adjacent poses never merge.
if a.any():
    ys_all, _ = np.where(a)
    y_min, y_max = int(ys_all.min()), int(ys_all.max())
    h_span = max(1, y_max - y_min + 1)
    scan_top = max(y_min + 30, y_max - max(36, int(h_span * 0.16)))
    for x in range(a.shape[1]):
        col = a[scan_top:y_max + 1, x]
        if not col.any() or col.sum() > max(16, int(h_span * 0.035)):
            continue
        first_y = scan_top + int(np.where(col)[0].min())
        gap_top = max(y_min, first_y - max(24, int(h_span * 0.05)))
        if not a[gap_top:first_y, x].any():
            a[first_y:y_max + 1, x] = False
            im[first_y:y_max + 1, x, 3] = 0
lab, n = ndimage.label(ndimage.binary_closing(a, iterations=3))
objs = ndimage.find_objects(lab)
sizes = ndimage.sum(a, lab, range(1, n + 1))
box = lambda o: (o[1].start, o[0].start, o[1].stop, o[0].stop)
big = [i for i in range(n) if sizes[i] > a.sum() * 0.004]
small = [i for i in range(n) if a.sum() * 0.0003 < sizes[i] <= a.sum() * 0.004]
parent = {i: i for i in big}


def find(i):
    while parent[i] != i:
        i = parent[i]
    return i


def inter(p, q):
    w = min(p[2], q[2]) - max(p[0], q[0])
    h = min(p[3], q[3]) - max(p[1], q[1])
    return max(w, 0) * max(h, 0)


area = lambda p: (p[2] - p[0]) * (p[3] - p[1])
for x in big:
    for y in big:
        if x < y:
            bx, by = box(objs[x]), box(objs[y])
            if inter(bx, by) > 0.6 * min(area(bx), area(by)):
                parent[find(y)] = find(x)
groups = {}
for i in big:
    groups.setdefault(find(i), []).append(i)
groups = list(groups.values())


def gbox(g):
    bs = [box(objs[i]) for i in g]
    return (min(b[0] for b in bs), min(b[1] for b in bs), max(b[2] for b in bs), max(b[3] for b in bs))


for s in small:
    sb = box(objs[s])
    best = max(groups, key=lambda g: inter(gbox(g), (sb[0] - 8, sb[1] - 8, sb[2] + 8, sb[3] + 8)))
    if inter(gbox(best), (sb[0] - 8, sb[1] - 8, sb[2] + 8, sb[3] + 8)) > 0:
        best.append(s)
garea = lambda g: sum(sizes[i] for i in g)


def gap(p, q):
    dx = max(p[0] - q[2], q[0] - p[2], 0)
    dy = max(p[1] - q[3], q[1] - p[3], 0)
    return max(dx, dy)


while len(groups) > 1:
    med = float(np.median([garea(g) for g in groups]))
    tiny = [g for g in groups if garea(g) < 0.12 * med]
    moved = False
    for g in tiny:
        others = [o for o in groups if o is not g]
        near = min(others, key=lambda o: gap(gbox(g), gbox(o)))
        if gap(gbox(g), gbox(near)) < 40:
            near.extend(g)
            groups.remove(g)
            moved = True
            break
    if not moved:
        break
boxes = [gbox(g) for g in groups]
med_h = float(np.median([b[3] - b[1] for b in boxes]))
order = sorted(range(len(groups)), key=lambda k: (boxes[k][1] + boxes[k][3]) / 2)
rows = []
for k in order:
    cy = (boxes[k][1] + boxes[k][3]) / 2
    if rows and cy - rows[-1][0] < med_h * 0.5:
        rows[-1][1].append(k)
    else:
        rows.append([cy, [k]])
seq = [k for _, ks in rows for k in sorted(ks, key=lambda k: boxes[k][0])]
out = []
edges = []
for idx, k in enumerate(seq):
    m = np.isin(lab, [i + 1 for i in groups[k]]) & a
    ys, xs = np.where(m)
    pad = 4
    y0, y1 = max(0, ys.min() - pad), min(a.shape[0], ys.max() + pad)
    xa, xb = max(0, xs.min() - pad), min(a.shape[1], xs.max() + pad)
    crop = im[y0:y1, xa:xb].copy()
    crop[:, :, 3] = np.where(m[y0:y1, xa:xb], crop[:, :, 3], 0)
    # Stage 2: strip any residual detached horizontal floor baseline sliver at the bottom of each individual crop.
    ca = crop[:, :, 3] > 0
    ch, cw = crop.shape[:2]
    cscan = max(0, ch - 28)
    for cx in range(cw):
        ccol = ca[cscan:ch, cx]
        if 0 < ccol.sum() <= 10:
            cfy = cscan + int(np.where(ccol)[0].min())
            if not ca[max(0, cfy - 18):cfy, cx].any():
                crop[cfy:ch, cx, 3] = 0
    # Stage 3: sever thin boot-toe pinch necks (<7.5% height) leading to low ground mounds, then strip detached dirt/rock islands.
    mid_top, low_top = int(ch * 0.42), int(ch * 0.72)
    if ch >= 120 and cw >= 120:
        ca_now = crop[:, :, 3] > 18
        low_h = ca_now[low_top:ch, :].sum(axis=0)
        mid_any = ca_now[mid_top:low_top, :].any(axis=0)
        pinch_lim = max(20, int(ch * 0.075))
        min_span = int(ch * 0.22)
        right_cands = [px for px in range(int(cw * 0.20), cw - min_span) if 0 < low_h[px] <= pinch_lim and not mid_any[px:].any()]
        if right_cands:
            px = min(right_cands, key=lambda x: int(low_h[x]))
            if int(low_h[px:].max()) > max(float(low_h[px]) * 2.4, ch * 0.16):
                crop[low_top:ch, max(0, px - 2):min(cw, px + 3), 3] = 0
                sole_top = int(ch * 0.88)
                sole_y = None
                for cx in range(max(0, px - int(ch * 0.16)), max(0, px - 2)):
                    ys_col = np.where(ca_now[sole_top:ch, cx])[0]
                    if ys_col.size > 2:
                        gaps = np.where(np.diff(ys_col) > 2)[0]
                        if gaps.size > 0:
                            cut_y = sole_top + int(ys_col[gaps[-1]]) + 2
                            crop[cut_y:ch, cx, 3] = 0
                            sole_y = cut_y
                        elif sole_y is not None:
                            crop[sole_y + 1:ch, cx, 3] = 0
        left_cands = [px for px in range(min_span, int(cw * 0.80)) if 0 < low_h[px] <= pinch_lim and not mid_any[:px + 1].any()]
        if left_cands:
            px = min(left_cands, key=lambda x: int(low_h[x]))
            if int(low_h[:px + 1].max()) > max(float(low_h[px]) * 2.4, ch * 0.16):
                crop[low_top:ch, max(0, px - 2):min(cw, px + 3), 3] = 0
                sole_top = int(ch * 0.88)
                sole_y = None
                for cx in range(min(cw - 1, px + int(ch * 0.16)), min(cw - 1, px + 2), -1):
                    ys_col = np.where(ca_now[sole_top:ch, cx])[0]
                    if ys_col.size > 2:
                        gaps = np.where(np.diff(ys_col) > 2)[0]
                        if gaps.size > 0:
                            cut_y = sole_top + int(ys_col[gaps[-1]]) + 2
                            crop[cut_y:ch, cx, 3] = 0
                            sole_y = cut_y
                        elif sole_y is not None:
                            crop[sole_y + 1:ch, cx, 3] = 0
    ca_strict = crop[:, :, 3] > 18
    clab, cn = ndimage.label(ca_strict)
    if cn > 1:
        csizes = ndimage.sum(ca_strict, clab, range(1, cn + 1))
        main_id = int(np.argmax(csizes)) + 1
        main_area = float(csizes[main_id - 1])
        cobjs = ndimage.find_objects(clab)
        removed_island = False
        for cid in range(1, cn + 1):
            if cid == main_id:
                continue
            cslice = cobjs[cid - 1]
            cy0, cy1 = cslice[0].start, cslice[0].stop
            carea = float(csizes[cid - 1])
            if carea < 0.32 * main_area and cy0 >= ch * 0.46 and cy1 >= ch * 0.76:
                crop[clab == cid, 3] = 0
                removed_island = True
        if removed_island and (crop[:, :, 3] > 0).any():
            rys, rxs = np.where(crop[:, :, 3] > 0)
            ry0, ry1 = max(0, int(rys.min()) - pad), min(ch, int(rys.max()) + 1 + pad)
            rx0, rx1 = max(0, int(rxs.min()) - pad), min(cw, int(rxs.max()) + 1 + pad)
            crop = crop[ry0:ry1, rx0:rx1].copy()
    # Detect border clipping (either touching raw sheet edge or straight vertical guillotine wall near sheet edge).
    tight = m[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    th = max(1, tight.shape[0])
    left_cut = xs.min() <= 6 or (xs.min() <= 18 and int(tight[:, 0].sum()) > th * 0.14)
    right_cut = xs.max() >= a.shape[1] - 7 or (xs.max() >= a.shape[1] - 19 and int(tight[:, -1].sum()) > th * 0.14)
    top_cut = ys.min() <= 2
    bot_cut = ys.max() >= a.shape[0] - 3
    p = f"{prefix}_{idx}.png"
    Image.fromarray(crop, "RGBA").save(p)
    out.append(p)
    edges.append(bool(left_cut or right_cut or top_cut or bot_cut))
print(json.dumps({"count": len(out), "expected": expect, "ok": not expect or expect == len(out), "files": out, "edges": edges}))
