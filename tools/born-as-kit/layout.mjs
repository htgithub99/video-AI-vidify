import fs from "fs";
import { CAM_BOUNDS, SAFE, TAG_AT, VERT } from "./vert.mjs";
const GW = JSON.parse(fs.readFileSync(new URL("./glyph_widths.json", import.meta.url), "utf8"));
const WIDE = /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uff60]/;
export const textW = (s, px, w = 900) => [...s].reduce((a, c) => a + (GW[w][c] ?? (WIDE.test(c) ? 1.02 : 0.56)), 0) * px;
export const LABEL = VERT ? { b: 34, i: 20 } : { b: 36, i: 22 };
export const labelSize = (text, sub) => ({ w: Math.max(textW(text, LABEL.b), textW(sub, LABEL.i, 800) + 6) + 14, h: LABEL.b * 1.2 + (sub ? LABEL.i * 1.15 : 0) + 6 });
export const plateSize = (text, sub, s) => {
  const sc = s * 0.88;
  return { w: Math.max(textW(text, sc), textW(sub, sc * 0.52, 800)) + sc * 1.44 + 8, h: sc * 1.24 + (sub ? sc * 0.62 : 0) + sc * 0.46 + 8 };
};
export const camState = (keys, t0, t) => {
  const rel = t - t0;
  let i = 0;
  while (i + 1 < keys.length && keys[i + 1].t <= rel) i++;
  const A = keys[i], B = keys[Math.min(i + 1, keys.length - 1)], lin = B.t > A.t ? Math.min(1, Math.max(0, (rel - A.t) / (B.t - A.t))) : 0, u = B.ease === "power2.inOut" ? (lin < 0.5 ? 2 * lin * lin : 1 - 2 * (1 - lin) * (1 - lin)) : B.ease === "power2.out" ? 1 - (1 - lin) * (1 - lin) : lin;
  const v = (c) => {
    const minX = CAM_BOUNDS.viewR - c.s * CAM_BOUNDS.imgR;
    const maxX = CAM_BOUNDS.viewL - c.s * CAM_BOUNDS.imgL;
    const x = c.sx - c.s * c.tx, y = c.sy - c.s * c.ty;
    return { s: c.s, x: Math.min(maxX, Math.max(minX, x)), y: Math.min(0, Math.max(1080 - 1080 * c.s, y)) };
  };
  const a = v(A), b = v(B);
  return { s: a.s + (b.s - a.s) * u, x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
};
const area = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
const offscreen = (r) => (r.r - r.l) * (r.b - r.t) - area(r, SAFE);
export const RESERVED = VERT ? { tl: { l: 0, r: 0, t: 0, b: 0 }, tr: { l: 0, r: 0, t: 0, b: 0 } } : { tl: { l: 60, r: 620, t: 70, b: 210 }, tr: { l: 1300, r: 1890, t: 30, b: 210 } };
export const FACE_PAD = 0.3;
const FACE_PAD_MAX = 30;
const TEXT_GAP = 24;
const FACE_W = 40;
const V_STACK = { Y: Array.from({ length: 14 }, (_, i) => 92 + i * 36), X: [960, 785, 1135, 845, 1075], STEP: 90, BODY: 28 };
const HEAD_BAND = { SIDE: 0.2, H: 0.18, W: 40 };
const BUBBLE_MAX = 460;
const TAG_SIZE = VERT ? 36 : 40;
const WIDTH_SLACK = 1.06;
const ROT_PAD = Math.sin((3 * Math.PI) / 180);
const LABEL_POS = { AIM_OUT: 30, AIM_DOWN: 12, DX: VERT ? [-24, 24, -60, 60] : [135, -135, 175, -175, 215, -215, 255, -255], DY: [-95, -125, -155, -185, 70], ARROW_MIN: 125, ARROW_MAX: 260, PER_PX: 6, PATH_N: 6, START: 0.8, SHIFT: 90, VERT_IN: 0.25, VERT_UP: 24, BEND: 0.12 };
export const scoreRect = (r, sprites, extra = [], bodyW = 4) => {
  let sc = offscreen(r) * 400;
  for (const p of sprites) {
    const f0 = p.fb, m = f0 ? Math.min(FACE_PAD_MAX, Math.max(f0.r - f0.l, f0.b - f0.t) * FACE_PAD) : 0;
    const f = f0 ? { l: f0.l - m, r: f0.r + m, t: f0.t - m, b: f0.b + m * 0.3 } : { l: 0, r: 0, t: 0, b: 0 };
    sc += area(r, f) * FACE_W + Math.max(0, area(r, p) - area(r, f)) * (p.soft ? 0.3 : bodyW);
    if (!p.soft && p.fb && p.b - p.t > p.r - p.l) { const w = p.r - p.l, hb = { l: p.l + w * HEAD_BAND.SIDE, r: p.r - w * HEAD_BAND.SIDE, t: p.t, b: p.t + (p.b - p.t) * HEAD_BAND.H }; sc += Math.max(0, area(r, hb) - area(r, f)) * HEAD_BAND.W; }
  }
  for (const e of extra) sc += area(r, e) * 12;
  return sc;
};
const toS = (q, c, o) => q && { l: c.x + c.s * (q.l + o), r: c.x + c.s * (q.r + o), t: c.y + c.s * q.t, b: c.y + c.s * q.b };
const BUST_NAME = /_b(?:_(?:r|l|talk|fierce|shock|smile))?(?:_[rl])?$/;
const bustParts = (b) => (BUST_NAME.test(b.n || "") && b.fb ? [{ ...b, l: b.fb.l - (b.fb.r - b.fb.l) * 0.15, r: b.fb.r + (b.fb.r - b.fb.l) * 0.15, b: b.fb.b }, { ...b, t: b.fb.b, fb: null }] : [b]);
export const spriteRects = (boxes, c, off = () => 0, u) => boxes.filter((b) => u === undefined || !b.vis || (u >= b.vis[0] && u < b.vis[1])).flatMap(bustParts).map((b) => { const o = off(b.grp); return { ...toS(b, c, o), fb: toS(b.fb, c, o), soft: b.soft }; });
export const checkActors = (boxes, id) => {
  const act = boxes.filter((b) => b.actor);
  const errs = [];
  for (let i = 0; i < act.length; i++) for (let j = i + 1; j < act.length; j++) {
    const a = act[i], b = act[j], ov = Math.min(a.r, b.r) - Math.max(a.l, b.l), wmin = Math.min(a.r - a.l, b.r - b.l);
    if (ov > wmin * 0.2 && !(a.allow || b.allow)) errs.push(`${id}: ${a.n} và ${b.n} chồng lên nhau ${Math.round((ov / wmin) * 100)}%`);
  }
  return errs;
};
export const textJs = (s, { camAt, MV, MOVES, hud }) => {
  let js = "";
  const off = (g, u) => { const m = MV[g]; return m ? m.dx * Math.min(1, Math.max(0, (u - m.t) / m.dur)) : 0; };
  const rectsAt = (u) => (s.boxes ? spriteRects(s.boxes, camAt(s, u), (g) => off(g, u), u) : []);
  const placed = [];
  const reserved = [];
  const pad = (r) => ({ l: r.l - TEXT_GAP, r: r.r + TEXT_GAP, t: r.t - TEXT_GAP, b: r.b + TEXT_GAP });
  const vPlaced = [];
  const outOf = (k) => (s.outs || []).find((o) => o[0] === k)?.[1] ?? s.t1;
  const vStack = (sz, t, end, k) => {
    end = Math.min(end, outOf(k));
    const live = vPlaced.filter((p) => p.t < end && t < p.end).map((p) => p.r);
    const at = (x, y) => ({ l: x - sz.w / 2, r: x + sz.w / 2, t: y - sz.h / 2, b: y + sz.h / 2 });
    const xs = [...new Set(V_STACK.X.map((x) => Math.round(Math.min(Math.max(x, SAFE.l + sz.w / 2), SAFE.r - sz.w / 2))))];
    const ys = V_STACK.Y.map((y) => Math.min(Math.max(y, SAFE.t + sz.h / 2), SAFE.b - sz.h / 2));
    const cands = ys.flatMap((y) => xs.map((x) => ({ x, y })));
    const times = Array.from({ length: 4 }, (_, j) => t + 0.2 + ((end - t - 0.25) * j) / 3);
    const free = cands.filter((q) => ![...live, ...placed].some((e) => area(at(q.x, q.y), e) > 0));
    const best = (free.length ? free : cands).map((q) => ({ ...q, sc: times.reduce((n, u) => n + scoreRect(at(q.x, q.y), rectsAt(u), [...live, ...placed], V_STACK.BODY), 0) + ((q.y - ys[0]) / 36) * V_STACK.STEP + Math.abs(q.x - 960) * 0.4 })).sort((p, q) => p.sc - q.sc)[0];
    vPlaced.push({ r: pad(at(best.x, best.y)), t, end });
    return best;
  };
  const tagRect = (corner, w, h) => { const [cx, cy] = TAG_AT[corner] || TAG_AT.tl; return { l: cx - w / 2, r: cx + w / 2, t: cy - h / 2, b: cy + h / 2 }; };
  if (!VERT) {
    for (const g of s.tags || []) {
      const [k, text, sub, t, pref] = g, sz = plateSize(text, sub, TAG_SIZE);
      const cands = [pref, pref === "tl" ? "tr" : "tl"].filter((c) => !(c === "tr" && (s.series || s.contextPill)));
      const best = cands.map((c, i) => ({ c, sc: [0.3, (s.t1 - t) / 2, s.t1 - t - 0.05].reduce((n, u) => n + scoreRect(tagRect(c, sz.w, sz.h), rectsAt(t + u)), 0) + i * 500 })).sort((a, b) => a.sc - b.sc)[0];
      const rr = tagRect(best.c, sz.w, sz.h);
      placed.push({ l: rr.l - TEXT_GAP, r: rr.r + TEXT_GAP, t: rr.t - TEXT_GAP, b: rr.b + TEXT_GAP });
      js += `{const e=BORN.tag(${hud},{id:'${s.id}${k}',text:'${text}',sub:'${sub}',corner:'${best.c}',size:${TAG_SIZE}});BORN.plateIn(tl,e,${t});}`;
    }
  }
  if (s.series || s.contextPill) reserved.push(RESERVED.tr);
  const camEl = `document.getElementById('${s.id}t')`;
  const root = (P, k, follow) => {
    const base = follow ? `(()=>{const f=document.createElement('div');f.className='ba';${camEl}.appendChild(f);${MOVES[follow]}return f;})()` : camEl;
    return `BORN.anchor(${base},${P[0]},${P[1]},${(1 / k).toFixed(4)})`;
  };
  const evalRect = (anchorW, follow, t, end, mk) => {
    let sc = 0;
    for (const u of [t + 0.35, (t + end) / 2, end - 0.05]) {
      const c = camAt(s, u), c0 = camAt(s, t), z = c.s / c0.s;
      const ax = c.x + c.s * (anchorW[0] + (follow ? off(follow, u) : 0)), ay = c.y + c.s * anchorW[1];
      sc += scoreRect(mk(ax, ay, z), rectsAt(u), [...placed, ...reserved]);
    }
    return sc;
  };
  const faceNear = (P) => (s.boxes || []).filter((b) => b.fb && !b.grp?.startsWith?.("x")).map((b) => ({ b, d: Math.hypot(Math.max(b.fb.l - P[0], 0, P[0] - b.fb.r), Math.max(b.fb.t - P[1], 0, P[1] - b.fb.b)) })).filter((q) => q.d < 90).sort((a, c) => a.d - c.d)[0]?.b.fb;
  const GAP = 30;
  const aim = (to, fb, dx, dy) => (!fb ? to : dx > 20 ? [fb.r + LABEL_POS.AIM_OUT, dy > 0 ? fb.t + (fb.b - fb.t) * 0.45 : (fb.top ?? fb.t) + LABEL_POS.AIM_DOWN] : dx < -20 ? [fb.l - LABEL_POS.AIM_OUT, dy > 0 ? fb.t + (fb.b - fb.t) * 0.45 : (fb.top ?? fb.t) + LABEL_POS.AIM_DOWN] : dy < 0 ? (VERT ? [(fb.l + fb.r) / 2, (fb.top ?? fb.t) - LABEL_POS.VERT_UP] : [(fb.l + fb.r) / 2, Math.min(fb.t, fb.top ?? fb.t) - GAP]) : [(fb.l + fb.r) / 2, fb.b + GAP]);
  const startAt = (bx, ex, ey) => { const w = bx.r - bx.l, cx = (bx.l + bx.r) / 2, vert = ey > bx.b || ey < bx.t; return [vert ? (ex > bx.r ? bx.l + w * 0.78 : ex < bx.l ? bx.r - w * 0.78 : Math.min(bx.r - 16, Math.max(bx.l + 16, cx + (ex - cx) * 0.35))) : ex > cx ? bx.r + 8 : bx.l - 8, ey > bx.b ? bx.b + 12 : ey < bx.t ? bx.t - 12 : (bx.t + bx.b) / 2]; };
  for (const [k, text, sub, t, to0, side, follow] of s.labels || []) {
    const hit = typeof to0 === "string" ? (s.boxes || []).find((b) => b.n === to0) : null, ref = hit ? hit.fb || { l: hit.l, r: hit.r, t: hit.t, b: hit.b } : null;
    const own = typeof to0 === "string" ? (s.boxes || []).find((x) => x.n === to0) : (s.boxes || []).find((x) => x.fb === faceNear(to0));
    const fb0 = ref || faceNear(to0), fb = fb0 && own ? { ...fb0, top: own.t } : fb0, to = ref ? [(ref.l + ref.r) / 2, (ref.t + ref.b) / 2] : to0;
    const end = Math.min(outOf(k), s.labelOut || s.t1), sz = labelSize(text, sub), c0 = camAt(s, t);
    const cands = [];
    const zoom = fb && fb.b - fb.t < 220 ? Math.min(3, Math.max(1, ((fb.r - fb.l) * c0.s) / 110)) : 1;
    for (const dx of LABEL_POS.DX) for (const dy of LABEL_POS.DY) cands.push({ dx: Math.round(dx * zoom), dy: Math.round(dy * zoom) });
    const mk = (dx, dy) => (ax, ay, z) => { const X = ax + dx * z, Y = ay + dy * z, w = sz.w * z, h = sz.h * z, l = dx > 20 ? X : dx < -20 ? X - w : X - w / 2, tp = dy > 0 ? Y : Y - h; return { l, r: l + w, t: tp, b: tp + h }; };
    const pref = (q) => (side === "left" && q.dx > 0) || (side === "right" && q.dx < 0) ? 2500 : 0;
    const arrowCost = (q) => {
      const ax = c0.x + c0.s * (q.tp[0] + (follow ? off(follow, t) : 0)), ay = c0.y + c0.s * q.tp[1], bx = mk(q.dx, q.dy)(ax, ay, 1);
      const [sx, sy] = startAt(bx, ax, ay), hook = Math.abs(q.dx) > 20 && sy < ay, cx = sx + (ax - sx) * (hook ? 0.18 : 0.35), cy = sy + (ay - sy) * (hook ? 0.82 : 0.55), rs = rectsAt(t + 0.35);
      const L = Math.hypot(ax - sx, ay - sy);
      let c = L * LABEL_POS.PER_PX + (L < LABEL_POS.ARROW_MIN ? (LABEL_POS.ARROW_MIN - L) * 80 : L > LABEL_POS.ARROW_MAX * zoom ? (L - LABEL_POS.ARROW_MAX * zoom) * 120 : 0);
      for (let k = 1; k <= LABEL_POS.PATH_N; k++) { const u = k / 10, px = (1 - u) * (1 - u) * sx + 2 * u * (1 - u) * cx + u * u * ax, py = (1 - u) * (1 - u) * sy + 2 * u * (1 - u) * cy + u * u * ay; c += scoreRect({ l: px - 9, r: px + 9, t: py - 9, b: py + 9 }, rs) * 2; }
      return c;
    };
    const stop = fb ? 0 : GAP;
    for (const q of cands) q.tp = aim(to, fb, q.dx, q.dy);
    const best = cands.map((q) => ({ ...q, sc: arrowCost(q) + evalRect(q.tp, follow, t, end, mk(q.dx, q.dy)) + (q.dx === 0 && !VERT ? 400 : 0) + (q.dy > 0 ? 700 : 0) + pref(q) })).sort((a, b) => a.sc - b.sc)[0];
    {
      for (const u of [t, (t + end) / 2, Math.max(t, end - 0.05)]) {
        const cu = camAt(s, u), zu = cu.s / c0.s;
        const ax = cu.x + cu.s * (best.tp[0] + (follow ? off(follow, u) : 0)), ay = cu.y + cu.s * best.tp[1];
        const lblRect = mk(best.dx, best.dy)(ax, ay, zu);
        placed.push({ l: Math.min(lblRect.l, ax) - TEXT_GAP, r: Math.max(lblRect.r, ax) + TEXT_GAP, t: Math.min(lblRect.t, ay) - TEXT_GAP, b: Math.max(lblRect.b, ay) + TEXT_GAP });
      }
    }
    js += `{const l=BORN.label(${root(best.tp, c0.s, follow)},{id:'${s.id}${k}',text:'${text}',sub:'${sub}',to:[${best.tp.map(Math.round)}],dx:${best.dx},dy:${best.dy},w:${Math.round(sz.w)},h:${Math.round(sz.h)},stop:${stop}});BORN.labelIn(tl,l,${t});${s.labelOut ? `BORN.out(tl,l,${s.labelOut});` : ""}}`;
  }
  if (VERT) {
    for (const g of s.tags || []) {
      const [k, text, sub, t] = g, sz = plateSize(text, sub, TAG_SIZE), pos = vStack(sz, t, s.t1, k);
      js += `{const e=BORN.plate(${hud},{id:'${s.id}${k}',text:'${text}',sub:'${sub}',x:${Math.round(pos.x)},y:${Math.round(pos.y)},size:${TAG_SIZE},rot:${pos.x <= 960 ? -2 : 2},cls:'bp-tag'});BORN.plateIn(tl,e,${t});}`;
    }
  }
  for (const [k, text, sub, t, P0, T, size0 = 56] of s.plates || []) {
    const size = k === "end" ? Math.max(size0, 72) : size0;
    const c0 = camAt(s, t), sz0 = plateSize(text, sub, size), sz = { w: sz0.w * WIDTH_SLACK + sz0.h * ROT_PAD, h: sz0.h + sz0.w * ROT_PAD }, end = outOf(k);
    if (!T && VERT) { const pos = vStack(sz, t, end, k); js += `{const e=BORN.plate(${hud},{id:'${s.id}${k}',text:'${text}',sub:'${sub}',x:${Math.round(pos.x)},y:${Math.round(pos.y)},size:${size},rot:${pos.x <= 960 ? -2.5 : 2.5}});BORN.plateIn(tl,e,${t});}`; continue; }
    if (!T) {
      const fixedAt = (q) => ({ l: q[0] - sz.w / 2, r: q[0] + sz.w / 2, t: q[1] - sz.h / 2, b: q[1] + sz.h / 2 });
      const P1 = k === "end" ? [Math.min(Math.max(P0[0], SAFE.l + sz.w / 2), SAFE.r - sz.w / 2), s.bust && P0[0] !== 960 ? 440 : Math.max(P0[1], 210)] : [Math.min(Math.max(P0[0], SAFE.l + sz.w / 2), SAFE.r - sz.w / 2), P0[1]];
      const cands = [P1];
      if (size < 100 && k !== "end") for (let x = VERT ? 760 : 240; x <= (VERT ? 1160 : 1680); x += 80) for (let y = VERT ? 260 : 160; y <= (VERT ? 600 : 360); y += 40) cands.push([Math.min(Math.max(x, SAFE.l + sz.w / 2), SAFE.r - sz.w / 2), y]);
      else if (k === "end") for (const dy of [0, -60, 60, -120, 120]) cands.push([P1[0], Math.min(Math.max(P1[1] + dy, SAFE.t + sz.h / 2), SAFE.b - sz.h / 2)]);
      const best = cands.map((q, i) => ({ q, sc: ((n) => Array.from({ length: n }, (_, j) => t + 0.2 + ((end - t - 0.25) * j) / (n - 1)))(Math.max(3, Math.ceil((end - t) / 0.25))).reduce((a, u) => a + scoreRect(fixedAt(q), rectsAt(u), [...placed, ...reserved], 8), 0) + (i ? Math.hypot(q[0] - P1[0], q[1] - P1[1]) * 8 : 0) })).sort((a, b) => a.sc - b.sc)[0].q;
      placed.push(fixedAt(best));
      js += `{const e=BORN.plate(${hud},{id:'${s.id}${k}',text:'${text}',sub:'${sub}',x:${Math.round(best[0])},y:${Math.round(best[1])},size:${size},rot:${best[0] < 960 ? -3 : 3}});BORN.plateIn(tl,e,${t});}`;
      continue;
    }
    const mk = (ax, ay, z) => ({ l: ax - (sz.w * z) / 2, r: ax + (sz.w * z) / 2, t: ay - (sz.h * z) / 2, b: ay + (sz.h * z) / 2 });
    const ps = [c0.x + c0.s * P0[0], c0.y + c0.s * P0[1]];
    const cands = [ps];
    if (size < 100) for (let x = 260; x <= 1660; x += 100) for (let y = 230; y <= (T ? 760 : 420); y += (T ? 70 : 40)) cands.push([x, y]);
    const tS = T ? [c0.x + c0.s * T[0], c0.y + c0.s * T[1]] : null;
    const best = cands.map((q, i) => {
      const W0 = [(q[0] - c0.x) / c0.s, (q[1] - c0.y) / c0.s];
      let sc = evalRect(W0, null, t, end, mk) + (i ? Math.hypot(q[0] - ps[0], q[1] - ps[1]) * 15 : 0);
      if (tS) { const L = Math.hypot(q[0] - tS[0], q[1] - tS[1]); const ux = Math.abs(q[0] - tS[0]) / (L || 1), uy = Math.abs(q[1] - tS[1]) / (L || 1), E = L - Math.min(ux ? sz.w / 2 / ux : 1e9, uy ? sz.h / 2 / uy : 1e9); sc += E < 110 ? (110 - E) * 300 : E > 230 ? (E - 230) * 300 : 0; }
      return { W0, sc };
    }).sort((a, b) => a.sc - b.sc)[0];
    const P = best.W0;
    placed.push(mk(c0.x + c0.s * P[0], c0.y + c0.s * P[1], 1));
    const loc = T ? [Math.round(P[0] + (T[0] - P[0]) * c0.s), Math.round(P[1] + (T[1] - P[1]) * c0.s)] : null;
    js += `{const e=BORN.plate(${root(P, c0.s)},{id:'${s.id}${k}',text:'${text}',sub:'${sub}',x:${Math.round(P[0])},y:${Math.round(P[1])},size:${size},rot:${P[0] < 960 ? -3 : 3}${loc ? `,tail:[${loc}]` : ""}});BORN.plateIn(tl,e,${t});}`;
  }
  for (const [k, text, t, dir, T] of s.bubbles || []) {
    const one = textW(text, 36, 800) + 96, lines = Math.ceil(one / BUBBLE_MAX), c0 = camAt(s, t), w = Math.min(one, BUBBLE_MAX), h = 36 * 1.18 * lines + 36 * 0.65 + 20, end = s.t1;
    const hw = Math.round(w / 2);
    const mk = (dx, dy) => (ax, ay, z) => ({ l: ax + (dx - w / 2) * z, r: ax + (dx + w / 2) * z, t: ay + (dy - h / 2) * z, b: ay + (dy + h / 2) * z });
    const cands = [];
    const bDx = VERT ? [-140, -90, -45, 0, 45, 90, 140] : [-(hw + 260), -(hw + 200), -(hw + 155), -(hw + 118), hw + 118, hw + 155, hw + 200, hw + 260];
    const bDy = VERT ? [-145, -190, -235, -280, -325] : [-95, -135, -175, -225, -275];
    for (const dx of bDx) for (const dy of bDy) cands.push({ dx, dy });
    const tailCost = (q) => { const ax = c0.x + c0.s * T[0], ay = c0.y + c0.s * T[1], rs = rectsAt(t + 0.35); let c = 0; for (let k = 2; k <= 5; k++) { const u = k / 10, px = ax + q.dx * c0.s * (1 - u), py = ay + q.dy * c0.s * (1 - u); c += scoreRect({ l: px - 9, r: px + 9, t: py - 9, b: py + 9 }, rs) * 2; } return c; };
    const sideCost = (q) => ((dir === "r" && q.dx < -20) || (dir === "l" && q.dx > 20) ? 950 : 0);
    const distCost = (q) => Math.hypot(Math.max(0, Math.abs(q.dx) - hw), Math.abs(q.dy)) * 6;
    const best = cands.map((q) => ({ ...q, sc: evalRect(T, null, t, end, mk(q.dx, q.dy)) + tailCost(q) + sideCost(q) + distCost(q) })).sort((a, b) => a.sc - b.sc)[0];
    placed.push(mk(best.dx, best.dy)(c0.x + c0.s * T[0], c0.y + c0.s * T[1], 1));
    js += `{const b=BORN.bubble(${root(T, c0.s)},{id:'${s.id}${k}',text:'${text}',x:${Math.round(T[0] + best.dx)},y:${Math.round(T[1] + best.dy)},tail:[${T.map(Math.round)}],maxW:${Math.round(w)}});BORN.bubbleIn(tl,b,${t});}`;
  }
  return js;
};
