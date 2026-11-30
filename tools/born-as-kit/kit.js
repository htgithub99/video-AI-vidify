gsap.registerPlugin(DrawSVGPlugin, MorphSVGPlugin, MotionPathPlugin, SplitText, CustomEase, CustomWiggle);
const BORN = {
  W: 1920,
  LABEL_TILT: 3,
  LABEL_ORIGIN: 0.4,
  LEAN_SHARE: 0.85,
  H: 1080,
  CAM_BOUNDS: { imgL: 0, imgR: 1920, viewL: 0, viewR: 1920 },
  cam(S, tx, ty, sx = 960, sy = 540) {
    const B = BORN.CAM_BOUNDS || { imgL: 0, imgR: 1920, viewL: 0, viewR: 1920 };
    const minX = B.viewR - S * B.imgR, maxX = B.viewL - S * B.imgL;
    let x = sx - S * tx, y = sy - S * ty;
    x = Math.min(maxX, Math.max(minX, x));
    y = Math.min(0, Math.max(1080 - 1080 * S, y));
    return { scale: S, x, y };
  },
  camPath(tl, sel, keys) {
    gsap.set(sel, { transformOrigin: "0 0", ...keys[0].v });
    for (let i = 1; i < keys.length; i++) {
      const a = keys[i - 1], b = keys[i];
      tl.to(sel, { ...b.v, duration: b.t - a.t, ease: b.ease || "none" }, a.t);
    }
  },
  anchor(root, x, y, k = 1) {
    const el = document.createElement("div");
    el.className = "ba";
    el.style.transform = `translate(${x}px,${y}px) scale(${k}) translate(${-x}px,${-y}px)`;
    root.appendChild(el);
    return el;
  },
  curve(sx, sy, ex, ey, cut = 0, hook = false) {
    const cx = sx + (ex - sx) * (hook ? 0.18 : 0.35), cy = sy + (ey - sy) * (hook ? 0.82 : 0.55);
    const ang = Math.atan2(ey - cy, ex - cx), L = Math.hypot(ex - cx, ey - cy);
    const k = Math.min(cut, Math.max(0, L - 30)), hx = ex - Math.cos(ang) * k, hy = ey - Math.sin(ang) * k;
    return { d: `M${sx} ${sy} Q${cx} ${cy} ${hx} ${hy}`, ang, hx, hy };
  },
  arrowStart(box, ex, ey, pad = 12) {
    const w = box.r - box.l, cx = (box.l + box.r) / 2, vert = ey > box.b || ey < box.t;
    const x = vert ? (ex > box.r ? box.l + w * 0.78 : ex < box.l ? box.r - w * 0.78 : Math.min(box.r - 16, Math.max(box.l + 16, cx + (ex - cx) * 0.35))) : ex > cx ? box.r + pad * 0.6 : box.l - pad * 0.6;
    const y = ey > box.b ? box.b + pad : ey < box.t ? box.t - pad : (box.t + box.b) / 2;
    return [x, y];
  },
  label(root, { id, text, sub = "", to, dx = 140, dy = -100, w = 300, h = 90, stop = 0 }) {
    const wrap = document.createElement("div");
    wrap.className = "bl";
    wrap.id = id;
    wrap.innerHTML = `<div class="bl-t"><b>${text}</b>${sub ? `<i>${sub}</i>` : ""}</div><svg class="bl-a" width="1920" height="1080" viewBox="0 0 1920 1080"><path class="o"/><path class="w"/><g class="h"><path class="o"/><path class="w"/></g></svg>`;
    root.appendChild(wrap);
    const t = wrap.querySelector(".bl-t");
    const [ex, ey] = to;
    const dir = dx > 20 ? 1 : dx < -20 ? -1 : 0, below = dy > 0;
    const ax = ex + dx, ay = ey + dy;
    t.style.left = ax + "px";
    t.style.top = ay + "px";
    gsap.set(t, { xPercent: dir === 1 ? 0 : dir === -1 ? -100 : -50, yPercent: below ? 0 : -100 });
    const l = dir === 1 ? ax : dir === -1 ? ax - w : ax - w / 2, tp = below ? ay : ay - h;
    const [sx, sy0] = BORN.arrowStart({ l, r: l + w, t: tp, b: tp + h }, ex, ey);
    const lean = !dir ? 0 : (sx - (l + w * BORN.LABEL_ORIGIN)) * Math.sin((BORN.LABEL_TILT * -(dir || 1) * Math.PI) / 180), sy = sy0 > tp + h ? sy0 + Math.max(0, lean) * BORN.LEAN_SHARE : sy0 < tp ? sy0 + Math.min(0, lean) * BORN.LEAN_SHARE : sy0;
    const a = BORN.curve(sx, sy, ex, ey, stop, dir !== 0 && sy < ey), hx = a.hx, hy = a.hy;
    wrap.querySelectorAll(".bl-a > path").forEach((p) => p.setAttribute("d", a.d));
    const hl = 18, sp = 0.55;
    const hd = `M${hx - hl * Math.cos(a.ang - sp)} ${hy - hl * Math.sin(a.ang - sp)} L${hx} ${hy} L${hx - hl * Math.cos(a.ang + sp)} ${hy - hl * Math.sin(a.ang + sp)}`;
    wrap.querySelectorAll(".h path").forEach((p) => p.setAttribute("d", hd));
    return { wrap, ex: hx, ey: hy, dir };
  },
  labelIn(tl, lab, t) {
    const w = lab.wrap;
    tl.fromTo(w.querySelector(".bl-t"), { scale: 0.2, rotation: -8, opacity: 0 }, { scale: 1, rotation: -BORN.LABEL_TILT * 0.5 * (lab.dir || 1), opacity: 1, duration: 0.22, ease: "back.out(2.2)" }, t);
    tl.fromTo(w.querySelectorAll(".bl-a > path"), { drawSVG: "0%" }, { drawSVG: "100%", duration: 0.3, ease: "power2.out" }, t + 0.2);
    tl.fromTo(w.querySelector(".h"), { opacity: 0, scale: 0.3, svgOrigin: `${lab.ex} ${lab.ey}` }, { opacity: 1, scale: 1, duration: 0.14, ease: "back.out(3)", svgOrigin: `${lab.ex} ${lab.ey}` }, t + 0.48);
  },
  out(tl, el, t) { tl.to(el.wrap || el, { opacity: 0, duration: 0.25 }, t); },
  plate(root, { id, text, sub = "", x, y, size = 50, rot = -2, tail, cls = "" }) {
    const wrap = document.createElement("div");
    wrap.className = "bp " + cls;
    wrap.id = id;
    const scSize = Math.round(size * 0.88);
    const tl2 = tail ? BORN.curve(x, y, tail[0], tail[1]) : null;
    wrap.innerHTML = (tl2 ? `<svg class="bl-a" width="1920" height="1080" viewBox="0 0 1920 1080"><path class="o" d="${tl2.d}"/><path class="w" d="${tl2.d}"/></svg>` : "") + `<div class="bp-p" style="left:${x}px;top:${y}px;font-size:${scSize}px"><b>${text}</b>${sub ? `<i>${sub}</i>` : ""}</div>`;
    root.appendChild(wrap);
    const p = wrap.querySelector(".bp-p");
    gsap.set(p, { xPercent: -50, yPercent: -50, rotation: rot });
    return { wrap, p, rot, tail: !!tl2 };
  },
  plateIn(tl, pl, t) {
    tl.fromTo(pl.p, { scale: 0.3, opacity: 0, rotation: pl.rot - 6 }, { scale: 1, opacity: 1, rotation: pl.rot, duration: 0.24, ease: "back.out(2.1)" }, t);
    if (pl.tail) tl.fromTo(pl.wrap.querySelectorAll(".bl-a path"), { drawSVG: "0%" }, { drawSVG: "100%", duration: 0.28, ease: "power2.out" }, t + 0.18);
  },
  tag(root, { id, text, sub = "", corner = "tr", size = 40 }) {
    const at = BORN.TAG_AT || { tl: [220, 92], tr: [1700, 92] }, x = (at[corner] || at.tr)[0], y = at[corner] ? at[corner][1] : corner[0] === "b" ? 950 : at.tr[1];
    return BORN.plate(root, { id, text, sub, x, y, size, rot: corner === "tl" ? -1.5 : 1.5, cls: "bp-tag" });
  },
  bubble(root, { id, text, x, y, tail, size = 36, maxW = 460 }) {
    const wrap = document.createElement("div");
    wrap.className = "bb";
    wrap.id = id;
    const [tx, ty] = tail;
    wrap.innerHTML = `<svg class="bb-a" width="1920" height="1080" viewBox="0 0 1920 1080"><path/></svg><div class="bb-p" style="left:${x}px;top:${y}px;font-size:${size}px;max-width:${maxW}px">${text}</div>`;
    root.appendChild(wrap);
    const p = wrap.querySelector(".bb-p");
    const bw = p.offsetWidth || Math.min(maxW, 380), bh = p.offsetHeight || 110;
    const dx = tx - x, dy = ty - y, dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist, uy = dy / dist;
    const edgeDist = Math.min((bw * 0.44) / Math.max(0.15, Math.abs(ux)), (bh * 0.48) / Math.max(0.15, Math.abs(uy)));
    const baseDist = Math.max(10, edgeDist - 8);
    const tipDist = Math.max(edgeDist + 16, Math.min(dist - 44, edgeDist + 34));
    const bx = x + ux * baseDist, by = y + uy * baseDist;
    const px = Math.round(x + ux * tipDist), py = Math.round(y + uy * tipDist);
    const nx = -uy * 14, ny = ux * 14;
    wrap.querySelector(".bb-a path").setAttribute("d", `M${Math.round(bx - nx)} ${Math.round(by - ny)} L${px} ${py} L${Math.round(bx + nx)} ${Math.round(by + ny)}Z`);
    gsap.set(p, { xPercent: -50, yPercent: -50 });
    return { wrap, p, tx, ty };
  },
  bubbleIn(tl, b, t) {
    tl.fromTo(b.wrap.querySelector(".bb-a"), { opacity: 0 }, { opacity: 1, duration: 0.1 }, t);
    tl.fromTo(b.p, { scale: 0.2, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.24, ease: "back.out(2.6)" }, t);
  },
  series(root, { id, text }) {
    const el = document.createElement("div");
    el.className = "bsr";
    el.id = id;
    el.innerHTML = text;
    root.appendChild(el);
    return el;
  },
  pill(root, { id, text }) {
    const el = document.createElement("div");
    el.className = "bpill";
    el.id = id;
    el.innerHTML = text;
    root.appendChild(el);
    return el;
  },
  rubber(root, { id, text, x, y, size = 120, rot = -8 }) {
    const el = document.createElement("div");
    el.className = "brb";
    el.id = id;
    el.style.left = x + "px";
    el.style.top = y + "px";
    el.style.fontSize = size + "px";
    el.innerHTML = text;
    root.appendChild(el);
    gsap.set(el, { xPercent: -50, yPercent: -50, rotation: rot });
    return { el, rot };
  },
  rubberIn(tl, r, t) { tl.fromTo(r.el, { opacity: 0, scale: 2.2, rotation: r.rot - 10 }, { opacity: 0.94, scale: 1, rotation: r.rot, duration: 0.24, ease: "power4.in" }, t); },
  focus(root, id, x, y, inner = 170, outer = 620, dark = 0.7) {
    const el = document.createElement("div");
    el.className = "bf";
    el.id = id;
    el.style.background = `radial-gradient(circle at ${x}px ${y}px, rgba(0,0,0,0) ${inner}px, rgba(12,5,18,${dark}) ${outer}px)`;
    root.appendChild(el);
    return el;
  },
  glow(root, id, x, y, r = 260, color = "255,200,120", a = 0.5) {
    const el = document.createElement("div");
    el.className = "bg";
    el.id = id;
    el.style.left = x - r + "px";
    el.style.top = y - r + "px";
    el.style.width = el.style.height = r * 2 + "px";
    el.style.background = `radial-gradient(closest-side, rgba(${color},${a}), rgba(${color},0))`;
    root.appendChild(el);
    return el;
  },
  fadeIn(tl, el, t, d = 0.8, to = 1) { tl.fromTo(el, { opacity: 0 }, { opacity: to, duration: d, ease: "power2.inOut" }, t); },
  fadeOut(tl, el, t, d = 0.8) { tl.to(el, { opacity: 0, duration: d, ease: "power2.inOut" }, t); },
  sway(tl, nodes, dur, amp = 3, period = 1.05) { nodes.forEach((n, i) => { for (let k = 0; k * period < dur; k++) tl.to(n, { rotation: k % 2 ? -amp : amp, duration: period, ease: "sine.inOut", svgOrigin: n.dataset.o }, k * period + i * 0.15); }); },
  rise(tl, nodes, dur, dy = -60) { nodes.forEach((n, i) => tl.fromTo(n, { y: 0, x: 0 }, { y: dy, x: 20 + i * 8, duration: dur, ease: "none" }, 0)); },
  blink(tl, sel, t, origin) { tl.fromTo(sel, { scaleY: 1, svgOrigin: origin }, { scaleY: 0.1, duration: 0.07, yoyo: true, repeat: 1, svgOrigin: origin }, t); },
  bob(tl, sel, dur, amp = 2.5, period = 0.6) { tl.fromTo(sel, { y: 0 }, { y: -amp, duration: period, yoyo: true, repeat: Math.max(1, Math.floor(dur / period) - 1), ease: "sine.inOut" }, 0); },
  shake(tl, sel, t, dur = 0.5, strength = 14, wiggles = 8) {
    const ease = CustomWiggle.create("bw" + Math.round(t * 1000), { wiggles, type: "easeOut" });
    tl.to(sel, { x: strength, y: strength * 0.5, duration: dur, ease }, t);
  },
  noise: (seed) => BORN_NOISE(seed),
  flicker(tl, el, from, dur, { seed = "f", base = 0.85, amp = 0.15, step = 0.1, speed = 2.2 } = {}) {
    const n = BORN_NOISE(seed);
    for (let k = 0; k * step < dur; k++) tl.to(el, { opacity: base + amp * n(k * step * speed, 0), duration: step, ease: "none" }, from + k * step);
  },
  drift(tl, el, from, dur, { seed = "d", amp = 18, step = 0.2, speed = 0.6 } = {}) {
    const n = BORN_NOISE(seed);
    for (let k = 0; k * step < dur; k++) tl.to(el, { x: amp * n(k * step * speed, 1), y: amp * 0.6 * n(k * step * speed, 7), duration: step, ease: "none" }, from + k * step);
  },
  flash(root, id) { const el = document.createElement("div"); el.className = "bw"; el.id = id; root.appendChild(el); return el; },
  flashAt(tl, el, t) { tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.08 }, t); tl.to(el, { opacity: 0, duration: 0.14 }, t + 0.1); },
};
const BORN_CSS = `
.ba{position:absolute;left:0;top:0;width:1920px;height:1080px;transform-origin:0 0;pointer-events:none}
.bl,.bp,.bb{position:absolute;inset:0;pointer-events:none}.bl-t{position:absolute;transform-origin:40% 70%;white-space:nowrap;font-variant-numeric:lining-nums}.bl-t b{display:block;font-family:'Alegreya Sans';font-weight:900;font-size:36px;letter-spacing:.03em;color:#fff;-webkit-text-stroke:6px #16100c;paint-order:stroke fill;line-height:1.12;padding-top:.12em}.bl-t i{display:block;margin:-.08em 0 0 2px;font-family:'Alegreya Sans';font-style:normal;font-weight:800;font-size:21px;color:#f3e3bf;-webkit-text-stroke:4.5px #16100c;paint-order:stroke fill;line-height:1.18;padding-top:.08em}
.bl-a{position:absolute;inset:0;overflow:visible}.bl-a path{fill:none;stroke-linecap:round;stroke-linejoin:round}.bl-a path.o{stroke:#16100c;stroke-width:9}.bl-a path.w{stroke:#fff;stroke-width:4.5}
.icn{position:absolute;text-align:center;transform-origin:50% 60%;filter:drop-shadow(.06em .1em 0 rgba(8,5,3,.55))}.icn img{display:block}.icn svg{position:absolute;left:0;top:0;overflow:visible}.icn .xo{stroke:#16100c;stroke-width:34;stroke-linecap:round;fill:none}.icn .xi{stroke:#d3261c;stroke-width:20;stroke-linecap:round;fill:none}.icn b{display:inline-block;margin-top:14px;font:900 38px 'Alegreya Sans';color:#fff;-webkit-text-stroke:7px #16100c;paint-order:stroke fill;letter-spacing:.01em;white-space:nowrap}.bp-p{position:absolute;white-space:nowrap;font-variant-numeric:lining-nums;text-align:center;background:#f4eee0;border:.085em solid #16100c;border-radius:.28em;padding:.08em .54em .13em;box-shadow:.08em .1em 0 rgba(8,5,3,.58);transform-origin:50% 60%}.bp-tag .bp-p{border-radius:.2em;padding:.07em .48em .11em}.bp-p b{display:block;font-family:'Alegreya Sans';font-weight:900;color:#16100c;line-height:1.1;padding-top:.1em}.bp-p i{display:block;font-family:'Alegreya Sans';font-style:normal;font-weight:800;font-size:.52em;color:#6e4526;line-height:1.1;margin-top:-.06em;padding-bottom:.06em}
.bb-a{position:absolute;inset:0;overflow:visible}.bb-a path{fill:#fff;stroke:#16100c;stroke-width:4.5;stroke-linejoin:round}.bb-p{position:absolute;font-variant-numeric:lining-nums;max-width:460px;text-align:center;background:#fff;border:4.5px solid #16100c;border-radius:26px;padding:.26em .72em .3em;font-family:'Alegreya Sans';font-weight:800;color:#16100c;line-height:1.16;box-shadow:0 6px 16px rgba(0,0,0,.35)}
.bsr{position:absolute;right:48px;top:40px;opacity:0;background:rgba(20,14,10,.88);border:2.5px solid #c7a15a;border-radius:8px;padding:6px 18px 7px;font-family:'Alegreya Sans',sans-serif;font-weight:800;font-size:21px;letter-spacing:3.5px;text-transform:uppercase;color:#ead9ae;line-height:1.2}
.brb{position:absolute;white-space:nowrap;font-variant-numeric:lining-nums;font-family:'Alegreya Sans';font-weight:900;color:#b8231a;border:.09em solid #b8231a;border-radius:.14em;padding:.08em .32em 0;letter-spacing:.04em;line-height:1.15;mix-blend-mode:multiply}
.bf{position:absolute;inset:0;opacity:0;pointer-events:none}.bg{position:absolute;border-radius:50%;mix-blend-mode:soft-light;opacity:0;pointer-events:none}.bw{position:absolute;inset:0;background:#fff;opacity:0}
`;
