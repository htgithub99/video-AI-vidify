import fs from "fs";
import { execFileSync } from "child_process";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";
const KIT = path.dirname(fileURLToPath(import.meta.url));
const [planFile, jobDir] = process.argv.slice(2);
const { sp, box, spriteDefs, takeBoxes, tagBox, markGroup, FACEMAP, pngUsed, load } = await import(pathToFileURL(path.join(KIT, "sprites.mjs")).href);
const { camState, textJs, checkActors, plateSize, textW } = await import(pathToFileURL(path.join(KIT, "layout.mjs")).href);
const plan = JSON.parse(fs.readFileSync(planFile, "utf8"));
const { direct } = await import(pathToFileURL(path.join(KIT, "born_direct.mjs")).href);
const { VERT, NATIVE_VERT, CAM_BOUNDS, VIEW, TAG_AT, SAFE, OUT_W, OUT_H } = await import(pathToFileURL(path.join(KIT, "vert.mjs")).href);
const { lookEvents, punchCam, AMB } = await import(pathToFileURL(path.join(KIT, "looks.mjs")).href);
const VERT_CSS = `#root{width:${OUT_W}px!important;height:${OUT_H}px!important;--natv-l:${VIEW.l}px;--natv-w:${VIEW.r - VIEW.l}px}#stage{position:absolute;left:0;top:0;width:1920px;height:1080px;overflow:hidden;transform-origin:0 0;transform:translateX(${-((VIEW.l + VIEW.r) / 2) * VIEW.k + OUT_W / 2}px) scale(${VIEW.k})}#ovl,#ovt{position:absolute;left:0;top:0;width:${OUT_W}px;height:${OUT_H}px;z-index:60;pointer-events:none}.bl-t b{font-size:34px!important;-webkit-text-stroke:6px #16100c!important}.bl-t i{font-size:20px!important}.chap.chap-v0 .chap-inner,.chap.chap-v2 .chap-inner{margin-left:0!important;max-width:560px!important}.bsub-layer{left:4%!important;right:4%!important;bottom:140px!important}.bsub{font-size:38px!important;max-width:960px!important}.press{width:520px!important;padding:18px 20px 84px!important}.press-mast{font-size:32px!important}.press-hl{font-size:38px!important}.press-body{flex-direction:column!important;align-items:center!important}.press-pic{width:220px!important;height:190px!important}.doss{width:520px!important;flex-direction:column!important;padding:22px 22px 84px!important;gap:16px!important;min-height:auto!important}.doss-left{width:220px!important}.doss-photo{width:200px!important;height:210px!important}.doss-name{font-size:38px!important}.doss-row{font-size:24px!important}.doss-seal{display:none!important}.mttl b{font-size:36px!important}.brdc-ttl{font-size:24px!important;padding:6px 18px!important}.pdesk-ttl{font-size:22px!important;padding:6px 18px!important;top:88px!important}.pdesk-row{flex-direction:column!important;gap:16px!important;margin-top:44px!important}.pdesk-card{width:430px!important;padding:12px 12px 50px!important}.pdesk-img{height:196px!important}.pdesk-cap{font-size:24px!important;bottom:11px!important}.bnote{left:960px!important;margin-left:-235px!important;top:116px!important;width:470px!important;padding:16px 18px 18px 38px!important}.bnote-q{font-size:25px!important}.btoast{display:none!important}.eyes-slit{width:540px!important;height:190px!important}.tv-box{width:550px!important;height:640px!important;border-width:14px!important}.tv-hl{font-size:28px!important;white-space:normal!important}.tv-sub{font-size:18px!important}.com-lis{left:800px!important;height:560px!important}.com-mon{right:auto!important;left:960px!important;transform:translateX(-50%)!important;top:95px!important;width:520px!important;height:430px!important}.com-bub{right:auto!important;left:960px!important;transform:translateX(-50%)!important;bottom:235px!important;max-width:480px!important;font-size:24px!important}.rec-hdr,.rec-cards{width:540px!important}.rec-hdr b{font-size:24px!important}.rec-hdr span{font-size:16px!important}.rec-cards{grid-template-columns:1fr!important;gap:14px!important}.rcard{padding:12px 14px!important;gap:14px!important}.rcard-pic{width:92px!important;height:102px!important}.rcard-nm{font-size:24px!important}.rcard-stamp{font-size:28px!important;right:14px!important}.splt-l{left:656px!important;width:304px!important}.splt-r{left:960px!important;width:304px!important}.splt-sp{height:680px!important}.splt-lbl{right:676px!important;top:110px!important;font-size:24px!important}.bcnt{right:auto!important;left:960px!important;transform:translateX(-50%)!important;top:125px!important;text-align:center!important}.bcnt b{font-size:66px!important}.bmem{left:960px!important;top:118px!important;width:270px!important;padding:10px 10px 42px!important;margin-left:-135px!important}.bmem-f{width:250px!important;height:170px!important}.brul{left:695px!important;top:210px!important;width:88px!important;height:540px!important}.mpoll{right:auto!important;left:960px!important;margin-left:-250px!important;top:110px!important;width:500px!important;padding:16px 18px!important}.fshd{width:460px!important;height:540px!important}.cmc-box{width:544px!important;height:860px!important;grid-template-columns:1fr!important;grid-template-rows:1fr 1fr 1.24fr!important;padding:12px!important;gap:10px!important}.cmc-col{display:contents!important}.cmc-cap{left:22px!important;right:22px!important;bottom:22px!important;font-size:24px!important;text-align:center!important}.lbook-candle,.lbook-slot{display:none!important}.lbook{margin-left:0!important;width:548px!important;height:880px!important;flex-direction:column!important;padding:12px!important;gap:6px!important}.lbook-page{padding:14px 16px!important;border-radius:6px!important;box-shadow:inset 0 0 22px rgba(42,24,10,.14)!important}.lbook-page.lp{flex:1.42!important}.lbook-page.rp{flex:.88!important}.lbook-in{padding:12px 14px!important;justify-content:space-evenly!important;gap:6px!important}.lbook-kicker{font-size:16px!important;letter-spacing:.16em!important}.lbook-q{font-size:23px!important;line-height:1.14!important;max-width:480px!important}.lbook-rule{width:180px!important;height:2px!important}.lbook-pbox{padding:10px 12px!important;border-radius:10px!important}.lbook-inbar{font-size:16px!important;padding:5px 12px!important;margin-bottom:7px!important;border-width:2.5px!important}.lbook-inbar:before{font-size:16px!important}.lbook-phd{font-size:14px!important;margin-bottom:5px!important}.lbook-ul{gap:5px!important}.lbook-li{font-size:16px!important;gap:8px!important}.lbook-ck{width:20px!important;height:20px;font-size:14px!important;border-width:2.5px!important}.lbook-sub{gap:6px!important}.lbook-crest{width:52px!important;height:52px!important;font-size:26px!important;border-width:3px!important}.lbook-handle{font-size:20px!important}.lbook-at{font-size:15px!important}.lbook-btn{font-size:17px!important;padding:6px 22px!important}`;
const FIXRAW = process.env.BORN_FIX ? JSON.parse(fs.readFileSync(process.env.BORN_FIX, "utf8")) : {};
const FIX = new Map(Array.isArray(FIXRAW) ? FIXRAW.map((id) => [id, ["tag", "wide"]]) : Object.entries(FIXRAW));
const sameScene = (a, b) => a.kind === "scene" && b.kind === "scene" && !a.roll && !b.roll && !a.endCard && !b.endCard && !a.ruler && !b.ruler && !a.poll && !b.poll && !a.counter && !b.counter && !a.memory && !b.memory && a.bg === b.bg && !!a.bust === !!b.bust && !!a.waist === !!b.waist && a.fg === b.fg && a.silhouette === b.silhouette && !!a.blur === !!b.blur && !!a.warm === !!b.warm && (a.actors || []).length === (b.actors || []).length && (a.actors || []).every((x, i) => x.sprite === b.actors[i].sprite && !x.shift && !b.actors[i].shift && !x.enter && !b.actors[i].enter && Math.abs(x.h - b.actors[i].h) < 1);
const joinMove = (m, n) => (!m ? n : !n ? m : { ...m, dx: m.dx + n.dx, dur: n.t + n.dur - m.t });
const TEXT_T = { tags: 3, labels: 3, plates: 3, bubbles: 2 };
const mergeRuns = (list) => {
  const out = [];
  for (const s of list) {
    const a = out.at(-1);
    if (!a || !sameScene(a, s)) { out.push({ ...s, actors: (s.actors || []).map((x) => ({ ...x })) }); continue; }
    a.actors.forEach((x, i) => { x.move = joinMove(x.move, s.actors[i].move); });
    a.part = (a.part || 0) + 1;
    const rename = new Map();
    for (const [k, ti] of Object.entries(TEXT_T)) {
      const add = (s[k] || []).map((x, j) => { rename.set(x[0], `${x[0]}${a.part}${j}`); return [`${x[0]}${a.part}${j}`, ...x.slice(1)]; });
      if (add.length) a.outs = [...(a.outs || []), ...(a[k] || []).map((x) => [x[0], add[0][ti]])];
      a[k] = [...(a[k] || []), ...add];
    }
    for (const k of ["icons", "swaps"]) a[k] = [...(a[k] || []), ...(s[k] || [])];
    if (s.outs?.length) a.outs = [...(a.outs || []), ...s.outs.map(([k, t]) => [rename.get(k) ?? k, t])];
    for (const k of ["focusOn", "flash", "glowAt", "smoke"]) if (a[k] === undefined && s[k] !== undefined) a[k] = s[k];
    if ((s.dark || 0) !== (a.darkSteps?.at(-1)?.[1] ?? a.dark ?? 0)) a.darkSteps = [...(a.darkSteps || [[a.t0, a.dark || 0]]), [s.t0, s.dark || 0]];
    a.merged = true;
  }
  return Object.assign(out, { report: list.report });
};
const BUST_LIFT = 110;
const lift = (a, n) => (box(n, a.x, a.y, a.h).b <= VIEW.b ? { ...a, y: a.y - BUST_LIFT } : a);
const liftBust = (s) => (VERT && s.bust && !s.blur && !(s.plates || []).some((p) => p[5]) ? { ...s, actors: (s.actors || []).map((a) => lift(a, a.sprite)), swaps: (s.swaps || []).map((w) => lift(w, w.to)) } : s);
const merged = mergeRuns(plan.beats ? direct(plan) : plan.shots);
const planShots = Object.assign(merged.map(liftBust), { report: merged.report });
const CAST = {};
const TOTAL = plan.total;
const safe = (s) => String(s ?? "").replace(/'/g, "’").replace(/[\\`$]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\s+/g, " ").trim();
const up = (s) => safe(String(s ?? "").toLocaleUpperCase("vi"));
const PAPER_W = VERT ? 540 : 1640;
const OVT_OUT = 2.6;
const OVT_CLEAR = OVT_OUT + 0.4;
const afterTitle = (t) => (VERT && t < OVT_CLEAR ? OVT_CLEAR : t);
const LAYER = { BG: [0.25, 0.25] };
const STEP = { ZOOM: 0.1, ZOOM2: 0.05, WIDE: 0.7, PULL: 0.6, PULL_MAX: 0, DUR: 0.8, MIN_DUR: 0.45, MIN_LEAD: 0.2, MIN_TAIL: 0.3, EARLY: 0.75, GAP: 0.9, HOLD: 0.15, DEFAULT_AT: 0.3, CENTER: 1, SY: VERT ? 640 : 520, FACE_DROP: 40, GROUP_Y: 0.35, LINE_EPS: 0.3, MID: 540, S_MAX: 1.4, EASE: "power2.inOut" };
const VERT_TITLE_END = 2.8;
const END_Y = { VERT: 240, WIDE: 190 };
const END_SIZE = 64;
const ICON = { H: 220, W: 380, GAP: 80, HAIR: 0.55, LIFT: 95, Y: 470, RAIL: 0.38 };
const VISIT = { AHEAD: VERT ? 40 : 130, DUR_IN: 1.0, DUR_OUT: 0.6, LEAD: 0.45, DUR: 0.7, HOLD: 1.6, AFTER: 0.3, LABEL_HOLD: 1.1, LABEL_Z: VERT ? 1.12 : 1.35, ICON_Z: VERT ? 1.25 : 1.55, FACE_DROP: 60, OUT: 0.25, STEP: 1 / 15 };
const DRIFT = { DARK_FADE: 0.8, RATE: 0.012, PUNCH: 0.03, PEAK: 0.16, BACK: 0.5, MIN_TAIL: 0.3, IN: "power2.out" };
const r3 = (v) => Math.round(v * 1000) / 1000;
const EVENT = { FLAP: 0.15, FADE: 0.12, SLIDE: 140, ROT: 6, SLIDE_DUR: 0.18 };
const SOFT = { SIGMA: 9, DIM: 0.88 };
const FX = {
  dust: { n: 26, size: [2, 5], color: "rgba(235,220,190,.55)", dx: [-60, 60], dy: [-40, -120], dur: [7, 12], blur: 0.4 },
  embers: { n: 18, size: [2, 4], color: "rgba(255,150,70,.6)", dx: [-40, 40], dy: [-220, -420], dur: [5, 9], blur: 0.6 },
  motes: { n: 22, size: [3, 6], color: "rgba(255,226,160,.45)", dx: [-30, 30], dy: [-60, -140], dur: [8, 14], blur: 1.5 },
  petals: { n: 12, size: [8, 12], color: "rgba(246,190,205,.7)", dx: [120, 260], dy: [260, 520], dur: [7, 11], blur: 0, petal: true },
  fog: { n: 5, size: [520, 820], color: "radial-gradient(closest-side,rgba(210,215,225,.12),rgba(210,215,225,0))", dx: [180, 320], dy: [-20, 20], dur: [20, 30], blur: 0, fog: true },
  ash: { n: 24, size: [2, 4], color: "rgba(205,205,205,.45)", dx: [-50, 50], dy: [60, 160], dur: [8, 13], blur: 0.5 },
};
const PAPER_BIG = 1.6;
const PAPER_OPTICAL = 0.92;
const PAPER_STAMP_GAP = 150;
const PAPER_LEAD = 0.15;
const DEFS = `<defs>
<radialGradient id="shd"><stop offset="0" stop-color="#120a06" stop-opacity=".48"/><stop offset=".55" stop-color="#120a06" stop-opacity=".32"/><stop offset="1" stop-color="#120a06" stop-opacity="0"/></radialGradient>
<linearGradient id="desk-top" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6e472b"/><stop offset=".18" stop-color="#4e301b"/><stop offset="1" stop-color="#2a170c"/></linearGradient>
<linearGradient id="desk-front" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#26140a"/><stop offset="1" stop-color="#140a05"/></linearGradient>
<linearGradient id="bar-iron" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#111419"/><stop offset=".32" stop-color="#353d47"/><stop offset=".58" stop-color="#1c2128"/><stop offset="1" stop-color="#0b0d11"/></linearGradient>
<linearGradient id="fire-glow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff7a18" stop-opacity="0"/><stop offset=".55" stop-color="#ff6a14" stop-opacity=".22"/><stop offset="1" stop-color="#ff3b0a" stop-opacity=".52"/></linearGradient>
<filter id="sil-warm" x="-15%" y="-15%" width="130%" height="130%"><feColorMatrix type="matrix" values="0 0 0 0 0.055  0 0 0 0 0.038  0 0 0 0 0.045  0 0 0 1 0"/><feDropShadow dx="0" dy="-3" stdDeviation="6" flood-color="#ffaa52" flood-opacity=".82"/></filter>
<filter id="sil-cool" x="-15%" y="-15%" width="130%" height="130%"><feColorMatrix type="matrix" values="0 0 0 0 0.04  0 0 0 0 0.05  0 0 0 0 0.075  0 0 0 1 0"/><feDropShadow dx="0" dy="-3" stdDeviation="6" flood-color="#84bcff" flood-opacity=".78"/></filter>
<filter id="sil-fire" x="-15%" y="-15%" width="130%" height="130%"><feColorMatrix type="matrix" values="0 0 0 0 0.06  0 0 0 0 0.03  0 0 0 0 0.025  0 0 0 1 0"/><feDropShadow dx="0" dy="-4" stdDeviation="8" flood-color="#ff6a26" flood-opacity=".9"/></filter>
<filter id="rim-warm" x="-5%" y="-5%" width="110%" height="110%"><feColorMatrix type="matrix" values="1.03 0 0 0 0.015  0 0.99 0 0 0.005  0 0 0.93 0 0  0 0 0 1 0"/></filter>
<filter id="rim-cool" x="-5%" y="-5%" width="110%" height="110%"><feColorMatrix type="matrix" values="0.88 0 0 0 0  0 0.91 0 0 0.01  0 0 0.98 0 0.025  0 0 0 1 0"/></filter>
<filter id="ots-blur" x="-15%" y="-15%" width="130%" height="130%"><feGaussianBlur stdDeviation="5.5"/></filter>
</defs>`;
const fgSvg = (fg, id) => {
  if (fg === "desk") {
    return `<g class="fg-desk"><rect x="-120" y="852" width="2160" height="28" fill="url(#desk-top)" stroke="#160c06" stroke-width="4"/><line x1="-120" y1="856" x2="2040" y2="856" stroke="#9e6d45" stroke-width="2" opacity=".65"/><rect x="-120" y="880" width="2160" height="240" fill="url(#desk-front)" stroke="#120904" stroke-width="4"/><rect x="180" y="906" width="680" height="170" rx="4" fill="none" stroke="#3c2212" stroke-width="3" opacity=".6"/><rect x="1060" y="906" width="680" height="170" rx="4" fill="none" stroke="#3c2212" stroke-width="3" opacity=".6"/><path d="M290 852 L430 838 L450 852 Z" fill="#dfd2b5" stroke="#23160d" stroke-width="3"/><rect x="1510" y="834" width="165" height="18" rx="2" fill="#5e241b" stroke="#1e0f0a" stroke-width="3"/></g>`;
  }
  if (fg === "bars") {
    const xs = [130, 365, 600, 835, 1085, 1320, 1555, 1790];
    return `<g class="fg-bars"><rect x="-80" y="-40" width="2080" height="90" fill="#090b0f"/><rect x="-80" y="165" width="2080" height="26" fill="url(#bar-iron)" stroke="#07090c" stroke-width="3"/><rect x="-80" y="925" width="2080" height="30" fill="url(#bar-iron)" stroke="#07090c" stroke-width="3"/>${xs.map((x) => `<rect x="${x - 12}" y="-40" width="24" height="1160" fill="url(#bar-iron)" stroke="#07090c" stroke-width="3"/><circle cx="${x}" cy="178" r="5" fill="#4f5a68"/><circle cx="${x}" cy="940" r="5" fill="#4f5a68"/>`).join("")}</g>`;
  }
  if (fg === "fire") {
    return `<g class="fg-fire"><rect x="-80" y="760" width="2080" height="360" fill="url(#fire-glow)"/><path id="${id}fb" d="M-80 1120 L-80 900 Q35 785 135 905 Q240 770 355 900 Q475 755 595 895 Q710 780 830 905 Q955 745 1080 895 Q1205 775 1330 905 Q1460 760 1585 900 Q1710 785 1835 895 Q1920 805 2000 905 L2000 1120 Z" fill="#c92e12" opacity=".9"/><path id="${id}ff" d="M-80 1120 L-80 945 Q65 840 180 945 Q300 825 425 948 Q550 815 680 942 Q810 835 940 948 Q1070 810 1200 944 Q1330 835 1460 948 Q1600 825 1730 944 Q1865 850 2000 945 L2000 1120 Z" fill="#ff9424" opacity=".88"/><path d="M-80 1120 L-80 985 Q95 910 220 988 Q360 898 500 990 Q640 905 780 988 Q920 895 1060 990 Q1200 905 1340 988 Q1490 900 1640 990 Q1800 915 2000 988 L2000 1120 Z" fill="#ffd257" opacity=".76"/></g>`;
  }
  if (fg === "ots") {
    const ox = VERT ? 510 : 0, sc = VERT ? 0.68 : 1;
    return `<g class="fg-ots" filter="url(#ots-blur)" transform="translate(${ox} ${Math.round(1080 * (1 - sc))}) scale(${sc})"><path d="M-90 1120 L-90 820 Q40 725 185 715 L205 655 Q165 610 168 515 Q172 375 292 365 Q412 372 418 510 Q424 598 386 655 L408 716 Q565 734 655 860 L690 1120 Z" fill="#0d0a09" stroke="#3c2f26" stroke-width="5"/><path d="M398 445 Q436 525 388 648 L412 715 Q555 736 638 855" fill="none" stroke="rgba(255,205,145,.32)" stroke-width="7" stroke-linecap="round"/></g>`;
  }
  return "";
};
const TAG_MAX_W = 600;
const fitPlate = (text, sub, size) => {
  let z = size;
  while (z > 32 && plateSize(text, sub, z).w > (VERT ? 520 : 860)) z -= 2;
  return z;
};
const shots = [];
const warns = [];
const MV = {};
const MOVES = {};
const groupOf = (inner, id) => {
  markGroup(id);
  return `<g id="${id}">${inner}</g>`;
};
const mvJs = (id, dx, dur, t, bob) => {
  MV[id] = { dx, dur, t };
  MOVES[id] = `tl.fromTo(f,{x:0},{x:${dx},duration:${dur},ease:'none'},${t});`;
  return `tl.fromTo('#${id}',{x:0},{x:${dx},duration:${dur.toFixed(3)},ease:'none'},${t.toFixed(3)});` + (bob ? `tl.fromTo('#${id}',{y:0},{y:${-bob},duration:.18,yoyo:true,repeat:${Math.max(1, Math.floor(dur / 0.18))},ease:'sine.inOut'},${t.toFixed(3)});` : "");
};
const spread = (actors) => {
  const solid = actors.filter((a) => !a.crowd && !a.allow && !a.noBox);
  const width = (a) => {
    const b = box(a.sprite, a.x, a.y, a.h);
    return b.r - b.l;
  };
  solid.sort((a, b) => a.x - b.x);
  for (let i = 1; i < solid.length; i++) {
    const a = solid[i - 1], b = solid[i];
    const need = (width(a) + width(b)) / 2 - Math.min(width(a), width(b)) * 0.15;
    if (b.x - a.x < need) b.x = a.x + need;
  }
  const over = solid.length ? Math.max(0, ...solid.map((a) => a.x + width(a) / 2 - 1880)) : 0;
  if (over) for (const a of solid) a.x = Math.max(40 + width(a) / 2, a.x - over);
};
for (const s of planShots) {
  const o = { outs: s.outs || [], actorMoves: Object.fromEntries((s.actors || []).filter((a) => a.move?.dx).map((a) => [a.sprite, a.move])), darkSteps: s.darkSteps, merged: !!s.merged, icons: (s.icons || []).map((x) => [x[0], x[1], x[2], up(x[3]), x[4]]), id: s.id, t0: s.t0, kind: s.kind || "scene", bg: s.bg, panelB: s.panelB, flipT: s.flipT, foreshadow: s.foreshadow, weather: s.weather, note: s.note, mark: s.mark, subToast: s.subToast, polaroids: s.polaroids, contextPill: s.contextPill ? safe(s.contextPill) : "", boxes: s.panelBoxes || [], blur: !!s.blur, bust: !!s.bust, waist: !!s.waist, fg: s.fg, silhouette: s.silhouette, soft: !!s.soft, subject: s.subject || null, shiftT: (s.actors || []).find((x) => x.shift)?.shift.t, mover: (s.actors || []).find((x) => x.move?.dx && (x.sprite === s.subject || !s.subject))?.move, cam: (s.cam?.length ? s.cam : [{ t: 0, s: 1, x: 960, y: 540 }]).map((c) => ({ t: c.t, s: c.s, tx: c.x, ty: c.y, sx: c.sx ?? 960, sy: c.sy ?? 540, ease: c.ease })), tags: (s.tags || []).map((g) => [g[0], up(g[1]), up(g[2]), afterTitle(g[3]), g[4]]), labels: (s.labels || []).filter((l) => !VERT || l[3] >= VERT_TITLE_END).map((l) => [l[0], up(l[1]), up(l[2]), l[3], l[4], l[5]]), plates: s.endCard ? [] : (s.plates || []).map((p) => [p[0], up(p[1]), up(p[2]), p[5] ? p[3] : afterTitle(p[3]), p[4], p[5] ?? null, fitPlate(up(p[1]), up(p[2]), p[6] || 48)]), roll: s.roll, bubbles: (s.bubbles || []).map((b) => [b[0], safe(b[1]), b[2], b[3] ?? null, b[4]]), glowAt: s.glowAt, focusOn: s.focusOn, labelOut: s.labelOut, dark: s.dark, warm: s.warm, cool: s.cool, smoke: s.smoke, focusAt: s.focus, flashAt: s.flash, bar: s.bar, counter: s.counter, memory: s.memory, poll: s.poll, ruler: s.ruler, series: s.series && plan.series ? safe(plan.series) : "", rew: s.rew, eyes: s.eyes, paper: s.paper, map: s.map, board: s.board, tv: s.tv, comms: s.comms, records: s.records, split: s.split, comic: s.comic, montage: s.montage, chapter: s.chapter, endCard: s.endCard, moves: "" };
  const wide = o.tags.filter((g) => plateSize(g[1], g[2], VERT ? 36 : 40).w > TAG_MAX_W);
  if (wide.length) {
    o.tags = o.tags.filter((g) => !wide.includes(g));
    o.plates.push(...wide.map((g) => [g[0], g[1], g[2], g[3], [960, 150], null, fitPlate(g[1], g[2], 44)]));
  }
  if (FIX.has(o.id)) {
    const acts = FIX.get(o.id);
    if (acts.includes("tag")) {
      const short = o.labels.filter((l) => l[1].length <= 18);
      o.tags.push(...short.map((l) => [l[0], l[1], l[2], l[3], o.tags.some((g) => g[4] === "tl") ? "tr" : "tl"]));
      o.plates.push(...o.labels.filter((l) => l[1].length > 18).map((l) => [l[0], l[1], l[2], l[3], [960, 200], null, fitPlate(l[1], l[2], 50)]));
      o.labels = [];
      o.plates = o.plates.map((p) => [...p.slice(0, 5), null, p[6]]);
    }
    if (acts.includes("drop_text")) {
      o.labels = [];
      o.plates = [];
      o.bubbles = [];
    }
    if (acts.includes("wide")) {
      o.cam = [{ t: 0, s: 1, tx: 960, ty: 540, sx: 960, sy: 540 }, { t: 4, s: 1.06, tx: 960, ty: 520, sx: 960, sy: 540 }];
      o.focusOn = null;
    }
    const keep = (s.actors || []).filter((a) => !a.crowd), drop = s.blur || s.bust || keep.length < 2 ? [] : acts.filter((a) => a.startsWith("drop:")).map((a) => a.slice(5)).filter((n) => n !== s.subject);
    if (drop.length) {
      o.plates = o.plates.map((p) => [...p.slice(0, 5), null, p[6]]);
      s.actors = (s.actors || []).filter((a) => !drop.includes(a.sprite));
      const lost = o.labels.filter((l) => drop.includes(l[4]));
      o.tags.push(...lost.map((l) => [l[0], l[1], l[2], l[3], o.tags.some((g) => g[4] === "tl") ? "tr" : "tl"]));
      o.labels = o.labels.filter((l) => !drop.includes(l[4]));
      if (o.focusOn && drop.includes(o.focusOn.sprite)) o.focusOn = null;
    }
    const flip = acts.filter((a) => a.startsWith("flip:")).map((a) => a.slice(5));
    s.actors = (s.actors || []).map((a) => (flip.includes(a.sprite) ? { ...a, dir: a.dir === "l" ? "r" : "l", move: undefined } : a));
    if (acts.includes("apart")) s.apart = true;
  }

  if (o.kind === "scene") {
    const actors = (s.actors || []).map((a) => ({ ...a }));
    if (!plan.beats || s.apart) spread(actors);
    CAST[s.id] = [...actors].sort((a, b) => a.x - b.x).map((a) => a.sprite);
    let svg = "";
    actors.forEach((a, i) => {
      const dir = a.move?.dx ? (a.move.dx > 0 ? "r" : "l") : a.dir;
      const swaps = (s.swaps || []).filter((w) => w.from === a.sprite);
      let one = sp(a.sprite, a.x, a.y, a.h, { ...(dir ? { dir } : {}), crowd: !!a.crowd, allow: !!a.allow, noBox: !!a.noBox, shadow: a.shadow !== false, anchorX: a.anchorX ?? 0.5 });
      if (o.ruler && o.ruler.toSprite === a.sprite && o.ruler.fromSprite && plan.sprites?.[o.ruler.fromSprite]) {
        const chH = r3(a.h * 0.68);
        const chHtml = sp(o.ruler.fromSprite, a.x, a.y, chH, { ...(dir ? { dir } : {}), allow: true, noBox: true, shadow: a.shadow !== false, anchorX: a.anchorX ?? 0.5 });
        const rt = o.ruler.t.toFixed(3);
        one = `<g id="${s.id}a${i}rc">${chHtml}</g><g id="${s.id}a${i}ra" style="opacity:0">${one}</g>`;
        o.moves += `tl.to('#${s.id}a${i}rc',{opacity:0,scaleY:1.18,svgOrigin:'${a.x} ${a.y}',duration:.18,ease:'power2.in',immediateRender:false},${rt});tl.fromTo('#${s.id}a${i}ra',{opacity:0,scaleY:.72,svgOrigin:'${a.x} ${a.y}'},{opacity:1,scaleY:1,duration:.28,ease:'back.out(2)',immediateRender:false},${rt});`;
        o.rulerActor = { x: a.x, y: a.y, h: a.h };
      } else if (swaps.length) {
        if (!a.noBox) tagBox({ vis: [-Infinity, swaps[0].t] });
        one = `<g id="${s.id}a${i}p">${one}</g>` + swaps.map((w, k) => { const html = sp(w.to, w.x, w.y, w.h, { ...(dir ? { dir } : {}), allow: true, shadow: false, anchorX: w.anchorX ?? 0.5 }); tagBox({ vis: [w.t, swaps[k + 1]?.t ?? Infinity] }); return `<g id="${s.id}a${i}w${k}" style="opacity:0">${html}</g>`; }).join("");
        o.moves += swaps.map((w, k) => `tl.set('#${s.id}a${i}${k ? `w${k - 1}` : "p"}',{opacity:0},${w.t});tl.set('#${s.id}a${i}w${k}',{opacity:1},${w.t});tl.fromTo('#${s.id}a${i}w${k}',{y:14},{y:0,duration:.25,ease:'back.out(2)',immediateRender:false},${w.t});`).join("");
      }
      if (a.ghost) {
        const ghId = `${s.id}a${i}gh`;
        one = `<g id="${ghId}" class="ghost-holo">${one}</g>`;
        o.moves += `tl.fromTo('#${ghId}',{opacity:.42},{opacity:.88,duration:.75,yoyo:true,repeat:8,ease:'sine.inOut'},${s.t0.toFixed(3)});`;
      }
      if (a.talk) {
        const alt = sp(a.talk.alt, a.x, a.y, a.h, { ...(dir ? { dir } : {}), allow: true, noBox: true, shadow: false, anchorX: a.anchorX ?? 0.5 });
        one = `<g id="${s.id}a${i}t0">${one}</g><g id="${s.id}a${i}t1" style="opacity:0">${alt}</g>`;
        for (let t = a.talk.from, k = 0; t < a.talk.to; t += EVENT.FLAP, k++) o.moves += `tl.set('#${s.id}a${i}t0',{opacity:${k % 2 ? 1 : 0}},${t.toFixed(3)});tl.set('#${s.id}a${i}t1',{opacity:${k % 2 ? 0 : 1}},${t.toFixed(3)});`;
        o.moves += `tl.set('#${s.id}a${i}t0',{opacity:1},${a.talk.to.toFixed(3)});tl.set('#${s.id}a${i}t1',{opacity:0},${a.talk.to.toFixed(3)});`;
      }
      if (a.enter) {
        const gid = `${s.id}a${i}e`;
        one = `<g id="${gid}" style="opacity:0">${one}</g>`;
        const t = a.enter.t.toFixed(3);
        o.moves += a.enter.kind === "slide" ? `tl.fromTo('#${gid}',{opacity:0,x:${EVENT.SLIDE * (a.enter.from || 1)},rotation:${EVENT.ROT}},{opacity:1,x:0,rotation:0,duration:${EVENT.SLIDE_DUR},ease:'back.out(1.6)',svgOrigin:'${a.x} ${a.y - a.h / 2}',immediateRender:false},${t});tl.set('#${gid}',{opacity:0},${s.t0});` : `tl.fromTo('#${gid}',{opacity:0},{opacity:1,duration:${EVENT.FADE},ease:'none',immediateRender:false},${t});tl.set('#${gid}',{opacity:0},${s.t0});`
      }
      if (a.shift) {
        const gid = `${s.id}a${i}s`;
        one = groupOf(one, gid);
        MV[gid] = { dx: a.shift.dx, dur: a.shift.dur, t: a.shift.t };
        MOVES[gid] = `tl.fromTo(f,{x:0},{x:${a.shift.dx},duration:${a.shift.dur},ease:'power2.inOut'},${a.shift.t.toFixed(3)});`;
        o.moves += `tl.fromTo('#${gid}',{x:0},{x:${a.shift.dx},duration:${a.shift.dur},ease:'power2.inOut',immediateRender:false},${a.shift.t.toFixed(3)});`;
        o.labels = o.labels.map((l) => (l[4] === a.sprite ? [...l.slice(0, 6), gid] : l));
      }
      if (a.move?.dx) {
        const gid = `${s.id}a${i}m`;
        svg += groupOf(one, gid);
        o.moves += mvJs(gid, a.move.dx, a.move.dur, a.move.t, a.move.bob ?? 5);
        o.labels = o.labels.map((l) => (l[4] === a.sprite ? [...l.slice(0, 6), gid] : l));
      } else svg += one;
    });
    o.svg = svg;
    o.boxes = takeBoxes();
    warns.push(...checkActors(o.boxes, s.id));
  }
  shots.push(o);
}
for (let i = 0; i < shots.length; i++) shots[i].t1 = i + 1 < shots.length ? shots[i + 1].t0 : TOTAL;
const LOOK = lookEvents(plan, shots);
const layerKeys = (keys, [k, p], b = keys[0]) => keys.map((c) => ({ ...c, s: b.s * Math.pow(c.s / b.s, k), tx: b.tx + (c.tx - b.tx) * p, ty: b.ty + (c.ty - b.ty) * p }));
const focusOf = (s, name) => {
  const people = (s.boxes || []).filter((x) => x.fb && !x.soft && !x.crowd);
  if (!s.bust && people.length > 1) {
    const l = Math.min(...people.map((x) => x.l)), r = Math.max(...people.map((x) => x.r)), t = Math.min(...people.map((x) => x.t)), b = Math.max(...people.map((x) => x.b));
    return [(l + r) / 2, t + (b - t) * STEP.GROUP_Y];
  }
  const b = (s.boxes || []).find((x) => x.n === name) || (s.boxes || []).find((x) => x.actor) || (s.boxes || [])[0];
  if (!b) return null;
  return b.fb ? [(b.fb.l + b.fb.r) / 2, (b.fb.t + b.fb.b) / 2 + STEP.FACE_DROP] : [(b.l + b.r) / 2, (b.t + b.b) / 2];
};
const syOf = (s) => ((s.boxes || []).some((b) => b.fb && !b.soft) ? STEP.SY : STEP.MID);
const stepKeys = (s) => {
  const d = s.t1 - s.t0, f0 = VERT && !s.cont ? focusOf(s, s.subject) : null, k0 = f0 ? { ...s.cam[0], tx: f0[0], ty: f0[1], sx: 960, sy: syOf(s) } : s.cam[0], pull = s.cam[s.cam.length - 1].s < k0.s - 1e-3;
  const marks = [...(s.labels || []).map((l) => [l[3], typeof l[4] === "string" ? l[4] : null]), ...(s.focusOn ? [[s.focusOn.t, s.focusOn.sprite]] : []), ...(s.plates || []).map((p) => [p[3], null]), ...(s.tags || []).map((g) => [g[3], null])]
    .filter(([t]) => t > s.t0 + STEP.MIN_LEAD && t < Math.min(s.t1 - STEP.MIN_TAIL, (s.shiftT ?? Infinity) - STEP.DUR))
    .sort((a, b) => a[0] - b[0]);
  const first = marks[0] || [Math.min(s.t0 + d * STEP.DEFAULT_AT, (s.shiftT ?? Infinity) - STEP.DUR), null];
  const keys = [{ ...k0, t: 0, ease: undefined }];
  let cur = k0, at = Math.max(STEP.MIN_LEAD, first[0] - s.t0 - STEP.EARLY);
  const steps = [first];
  steps.forEach(([, name], n) => {
    const f = focusOf(s, name || s.subject) || [cur.tx, cur.ty];
    const dur = Math.max(STEP.MIN_DUR, Math.min(STEP.DUR, d - at - STEP.MIN_TAIL));
    if (dur <= STEP.MIN_DUR * 0.5) return;
    const z = (n || s.cont ? STEP.ZOOM2 : STEP.ZOOM) * (pull ? -STEP.PULL : 1) * (s.bust ? 1 : STEP.WIDE);
    keys.push({ ...cur, t: r3(at), ease: undefined });
    cur = { ...cur, t: r3(at + dur), s: r3(Math.min(Math.max(cur.s, STEP.S_MAX), cur.s * (1 + z))), tx: r3(cur.tx + (f[0] - cur.tx) * STEP.CENTER), ty: r3(cur.ty + (f[1] - cur.ty) * STEP.CENTER), sx: 960, sy: syOf(s), ease: STEP.EASE };
    keys.push(cur);
    at = Math.max(at + dur + STEP.HOLD, (steps[n + 1]?.[0] ?? 0) - s.t0 - STEP.EARLY);
  });
  keys.push({ ...cur, t: r3(d), ease: undefined });
  return keys.filter((k, i) => i === 0 || k.t > keys[i - 1].t - 1e-6);
};
const trackKeys = (s, m) => {
  const k0 = s.cam[0], f = focusOf(s, s.subject) || [k0.tx, k0.ty], d = s.t1 - s.t0, a = Math.max(0, m.t - s.t0), e = Math.min(d, a + m.dur);
  const start = { ...k0, t: 0, tx: f[0], ty: f[1], sx: 960, sy: syOf(s), ease: undefined };
  const keys = [start, { ...start, t: r3(a) }, { ...start, t: r3(e), tx: r3(f[0] + m.dx * ((e - a) / m.dur)), s: r3(s.cont ? k0.s : k0.s * (1 + STEP.ZOOM2)), ease: "none" }];
  if (e < d) keys.push({ ...keys[2], t: r3(d), ease: undefined });
  return keys.filter((k, i) => i === 0 || k.t > keys[i - 1].t);
};
const lineStarts = (plan.words || []).map((w) => w[0]?.[0] ?? 0);
const lineOf = (t) => lineStarts.reduce((n, a, i) => (t >= a - STEP.LINE_EPS ? i : n), -1);
const movedLines = new Set();
const holdKeys = (s) => { const k = s.cont ? s.cam[0] : stepKeys(s).at(-1); return [{ ...k, t: 0, ease: undefined }, { ...k, t: r3(s.t1 - s.t0), ease: undefined }]; };
const sceneKey = (s) => `${s.bg}|${s.bust}|${(s.boxes || []).map((b) => b.n).sort().join(",")}`;
const camShot = (s) => s.kind === "scene" && s.cam?.length && !s.roll;
shots.forEach((s, i) => { const n = shots[i + 1]; s.runNext = !!(n && camShot(s) && camShot(n) && sceneKey(s) === sceneKey(n) && !s.mover && !n.mover); });
const beatsOf = (s) => [...(s.icons || []).map((x) => x[1]), ...(s.plates || []).map((p) => p[3]), ...(s.labels || []).map((l) => l[3]), ...(s.tags || []).map((g) => g[3])].filter((t) => t > s.t0 && t < s.t1 - DRIFT.MIN_TAIL).sort((a, b) => a - b);
const driftKeys = (s) => {
  const d = s.t1 - s.t0, f = focusOf(s, s.subject), k0 = s.cont ? s.cam[0] : { ...s.cam[0], tx: f?.[0] ?? s.cam[0].tx, ty: f?.[1] ?? s.cam[0].ty, sx: 960, sy: syOf(s) };
  const at = (t) => ({ ...k0, t: r3(t), s: r3(Math.min(STEP.S_MAX, k0.s * (1 + DRIFT.RATE * t))), ease: undefined });
  const keys = [at(0)];
  for (const te of beatsOf(s)) {
    const u = te - s.t0;
    if (u <= keys.at(-1).t + DRIFT.PEAK) continue;
    keys.push(at(u), { ...at(u + DRIFT.PEAK), s: r3(at(u + DRIFT.PEAK).s * (1 + DRIFT.PUNCH)), ease: DRIFT.IN });
    keys.push({ ...at(Math.min(d, u + DRIFT.PEAK + DRIFT.BACK)), ease: STEP.EASE });
  }
  if (keys.at(-1).t < d) keys.push(at(d));
  return keys.filter((k, i) => i === 0 || k.t > keys[i - 1].t);
};
const lineEnds = (plan.words || []).map((w) => w.at(-1)?.[1] ?? 0);
const lineEndAt = (t) => { const i = lineOf(t); return i >= 0 ? lineEnds[i] : t + VISIT.HOLD; };
const ease2 = (p) => (p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p));
const placeIcons = (s) => {
  const list = s.icons || [], sb = (s.boxes || []).find((b) => b.n === s.subject) || (s.boxes || [])[0];
  const fb = sb?.fb || { l: 900, r: 1020 }, top = sb ? sb.t + (sb.b - sb.t) * ICON.RAIL : ICON.Y;
  s.iconBoxes = list.map(([n, t, side, , cross, held], k) => {
    const { meta } = load(n), sc = Math.min(ICON.H / meta.h, ICON.W / meta.w), w = Math.round(meta.w * sc), h = Math.round(meta.h * sc);
    const nx = list[k + 1]?.[1], end = Math.min(s.t1, nx !== undefined ? nx - VISIT.LEAD : lineEndAt(t) + VISIT.AFTER);
    return { n, t, side, cross, held, w, h, end, x: side === "r" ? fb.r + (fb.r - fb.l) * ICON.HAIR + ICON.GAP + w / 2 : fb.l - (fb.r - fb.l) * ICON.HAIR - ICON.GAP - w / 2, y: top - ICON.LIFT - h / 2 };
  });
};
const movedAt = (s, name, u) => { const m = s.actorMoves?.[name]; return m ? m.dx * Math.min(1, Math.max(0, (s.t0 + u - m.t) / m.dur)) : 0; };
const visitsOf = (s) => {
  const v = (s.iconBoxes || []).filter((b) => !b.held).map((b) => ({ a: b.t - s.t0 - VISIT.LEAD, b: b.end - s.t0, z: VISIT.ICON_Z, pt: () => [b.x, b.y] }));
  if (!s.bust) for (const l of s.labels || []) {
    const box = typeof l[4] === "string" && (s.boxes || []).find((b) => b.n === l[4] && b.fb);
    if (!box) continue;
    const a = l[3] - s.t0 - VISIT.LEAD;
    v.push({ moving: !!s.actorMoves?.[box.n], a, b: Math.min(s.t1 - s.t0, l[3] - s.t0 + VISIT.LABEL_HOLD), z: VISIT.LABEL_Z, pt: (u) => [(box.fb.l + box.fb.r) / 2 + movedAt(s, box.n, u), (box.fb.t + box.fb.b) / 2 + VISIT.FACE_DROP] });
  }
  return v.filter((x) => x.b > x.a + VISIT.DUR).sort((p, q) => p.a - q.a);
};
const easeSine = (p) => (1 - Math.cos(Math.PI * p)) / 2;
const visitKeys = (s, visits) => {
  const d = s.t1 - s.t0, f = focusOf(s, s.subject) || [s.cam[0].tx, s.cam[0].ty], s0 = s.cam[0].s, m = s.mover;
  const lead = visits.find((v) => v.moving), dir = Math.sign(m?.dx || 0);
  const ahead = (u) => (lead ? dir * VISIT.AHEAD * easeSine(Math.min(1, Math.max(0, (u - lead.a) / VISIT.DUR_IN))) : 0);
  const base = (u) => ({ s: m ? s0 : s0 * (1 + DRIFT.RATE * u), tx: (lead ? lead.pt(u)[0] : f[0] + (m ? m.dx * Math.min(1, Math.max(0, (s.t0 + u - m.t) / m.dur)) : 0)) + ahead(u), ty: f[1] });
  const way = [{ at: 0, W: base }];
  visits.forEach((v, i) => {
    const from = way.at(-1), dur = from.W === base ? VISIT.DUR_IN : VISIT.DUR, fn = from.W === base ? easeSine : ease2;
    way.push({ at: Math.max(from.at + from.dur || 0, v.a), dur, fn, W: (u) => { const [x, y] = v.pt(u); return { s: base(u).s * v.z, tx: x + ahead(u), ty: y }; } });
    const nx = visits[i + 1];
    if (!nx || nx.a > v.b + VISIT.DUR) way.push({ at: Math.max(way.at(-1).at + way.at(-1).dur, v.b), dur: VISIT.DUR_OUT, fn: ease2, W: base });
  });
  const at = (u) => {
    let i = 0;
    while (i + 1 < way.length && way[i + 1].at <= u) i++;
    const cur = way[i].W(u);
    if (i === 0 || u >= way[i].at + way[i].dur) return cur;
    const p = way[i].fn((u - way[i].at) / way[i].dur), prv = way[i - 1].W(u);
    return { s: prv.s * Math.pow(cur.s / prv.s, p), tx: prv.tx + (cur.tx - prv.tx) * p, ty: prv.ty + (cur.ty - prv.ty) * p };
  };
  const keys = [];
  for (let u = 0; u < d; u += VISIT.STEP) { const c = at(u); keys.push({ ...s.cam[0], t: r3(u), s: r3(c.s), tx: r3(c.tx), ty: r3(c.ty), sx: 960, sy: syOf(s), ease: undefined }); }
  const c = at(d);
  keys.push({ ...s.cam[0], t: r3(d), s: r3(c.s), tx: r3(c.tx), ty: r3(c.ty), sx: 960, sy: syOf(s), ease: undefined });
  return keys;
};
let prevShot = null;
for (const s of shots) {
  if (!camShot(s)) { if (s.cam?.length > 1) movedLines.add(lineOf(s.t0)); prevShot = null; continue; }
  if (prevShot && prevShot.runNext && Math.abs(prevShot.t1 - s.t0) < 1e-3) {
    const e = prevShot.cam.at(-1);
    s.cam = [{ ...s.cam[0], s: e.s, tx: e.tx, ty: e.ty, sx: e.sx, sy: e.sy }, ...s.cam.slice(1)];
    s.cont = true;
  }
  const prior = prevShot;
  prevShot = s;
  const line = lineOf(s.t0), moved = movedLines.has(line);
  placeIcons(s);
  const visits = visitsOf(s);
  if (visits.length) s.focusOn = null;
  s.cam = visits.length ? visitKeys(s, visits) : s.mover ? trackKeys(s, s.mover) : s.cont || s.runNext || s.merged ? driftKeys(s) : moved ? holdKeys(s) : stepKeys(s);
  if (moved) s.accent = s.accent && { ...s.accent, still: true };
  else movedLines.add(line);
  s.layerBase = s.cont && prior?.layerBase ? prior.layerBase : s.cam[0];
  if ((s.bust || s.waist) && s.svg) s.bgCam = layerKeys(s.cam, LAYER.BG, s.layerBase);
}
for (const s of shots) if (s.accent && !s.accent.still && !s.roll) s.cam = punchCam(s.cam, s.t0, s.t1, s.accent);
const cover = (d) => Math.cos((Math.abs(d) * Math.PI) / 180) + (16 / 9) * Math.sin((Math.abs(d) * Math.PI) / 180);
const FIT = { LABEL: 200, BOTTOM: 230, EDGE: 20, HAIR: 20, TOP_Y: 170, TAG: 40, STACK_GAP: 36, GAP: 30, DT: 0.1 };
const textBottom = (s) => {
  const end = (k) => (s.outs || []).find((o) => o[0] === k)?.[1] ?? s.t1;
  const items = [...(s.tags || []).map((g) => ({ k: g[0], t: g[3], h: plateSize(g[1], g[2], FIT.TAG).h })), ...(s.plates || []).filter((p) => !p[5]).map((p) => ({ k: p[0], t: p[3], h: plateSize(p[1], p[2], p[6]).h }))];
  let m = 0;
  for (let t = s.t0; t < s.t1; t += FIT.DT) {
    const live = items.filter((x) => t >= x.t - FIT.DT && t < end(x.k));
    if (live.length) m = Math.max(m, Math.max(FIT.TOP_Y - live[0].h / 2, SAFE.t) + live.reduce((a, x) => a + x.h, 0) + (live.length - 1) * FIT.STACK_GAP);
  }
  return m;
};
const fitVert = (s) => {
  if (!VERT || s.kind !== "scene" || s.waist || !s.cam?.length || s.blur || s.mover || s.iconBoxes?.length || (s.plates || []).some((p) => p[5])) return;
  const people = (s.boxes || []).filter((b) => b.fb && !b.soft && !b.crowd && (!s.bust || b.b <= VIEW.b));
  if (!people.length) return;
  const F = Math.max(...people.map((b) => b.b)), H = Math.min(...people.map((b) => b.fb.t)) - FIT.HAIR, T = Math.max(textBottom(s), SAFE.t) + FIT.GAP + ((s.labels || []).length || (s.bubbles || []).length ? FIT.LABEL : 0);
  const want = VIEW.b - FIT.BOTTOM, sCap = s.bust ? Infinity : Math.max(1, (want - T) / (F - H));
  const keys = s.cam.map((c) => ({ ...c, s: Math.min(c.s, sCap) })), sMin = Math.min(...keys.map((c) => c.s)), sKey = Math.max(...keys.map((c) => c.s));
  const B = Math.min(VIEW.b - FIT.EDGE, Math.max(want, T + (F - H) * sKey, VIEW.b - sMin * (VIEW.b - F)));
  const lead = people.find((b) => b.n === s.subject) || people.find((b) => b.actor) || people[0], cx = (lead.fb.l + lead.fb.r) / 2;
  s.cam = keys.map((c) => ({ ...c, s: r3(Math.max(c.s, (VIEW.b - B) / (VIEW.b - F))), tx: r3(cx), ty: r3(F), sx: 960, sy: r3(B) }));
};
for (const s of shots) fitVert(s);
shots.forEach((s, i) => { const p = shots[i - 1]; if (s.cont && p?.icons?.length) { const own = new Set(s.icons.map((x) => x[2])); s.icons = [...p.icons.filter((x) => !own.has(x[2])).map((x) => [x[0], s.t0, x[2], x[3], x[4], true]), ...s.icons]; } });
const ICON_PNG = new Set(
  [
    ...shots.flatMap((s) => (s.icons || []).map((x) => x[0])),
    ...shots.flatMap((s) => (s.paper?.portrait ? [s.paper.portrait] : [])),
    ...shots.flatMap((s) => (s.board?.nodes || []).map((nd) => nd.sprite)),
    ...shots.flatMap((s) => (s.eyes?.sprite ? [s.eyes.sprite] : [])),
    ...shots.flatMap((s) => (s.tv?.sprite ? [s.tv.sprite] : [])),
    ...shots.flatMap((s) => (s.comms ? [s.comms.caller, ...(s.comms.listener ? [s.comms.listener] : [])] : [])),
    ...shots.flatMap((s) => (s.records?.cards || []).map((cd) => cd.sprite)),
    ...shots.flatMap((s) => (s.split ? [s.split.leftSprite, s.split.rightSprite] : [])),
    ...shots.flatMap((s) => (s.memory?.sprite ? [s.memory.sprite] : [])),
    ...shots.flatMap((s) => (s.ruler ? [s.ruler.fromSprite, s.ruler.toSprite] : [])),
    ...shots.flatMap((s) => (s.foreshadow ? [s.foreshadow] : [])),
  ].filter(Boolean),
);
const iconJs = (s) => (s.iconBoxes || []).map(({ n, t, x, y, w, h, cross, end, held, side }, k) => {
  const id = `${s.id}i${k}`;
  const el = `{const e=document.createElement('div');e.className='icn';e.id='${id}';e.style.cssText='left:${r3(x - w / 2)}px;top:${r3(y - h / 2)}px;width:${w}px';e.innerHTML='<img src="png/${n}.png" style="width:${w}px;height:${h}px">${cross ? `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><path class="xo" d="M${w * 0.12} ${h * 0.12}L${w * 0.88} ${h * 0.88}M${w * 0.88} ${h * 0.12}L${w * 0.12} ${h * 0.88}"/><path class="xi" d="M${w * 0.12} ${h * 0.12}L${w * 0.88} ${h * 0.88}M${w * 0.88} ${h * 0.12}L${w * 0.12} ${h * 0.88}"/></svg>` : ""}';document.getElementById('${s.id}t').appendChild(e);`;
  const anim = held ? "" : `tl.fromTo(e,{scale:.3,opacity:0,rotation:${side === "r" ? 8 : -8}},{scale:1,opacity:1,rotation:${side === "r" ? 3 : -3},duration:.28,ease:'back.out(2.2)'},${t.toFixed(3)});${cross ? `tl.fromTo(e.querySelectorAll('svg path'),{drawSVG:'0%'},{drawSVG:'100%',duration:.22,ease:'power2.out'},${(t + 0.3).toFixed(3)});` : ""}`;
  return el + anim + (end < s.t1 - 0.05 ? `tl.to(e,{opacity:0,scale:.7,duration:${VISIT.OUT},ease:'power2.in'},${end.toFixed(3)});` : "") + "}";
}).join("");
const camAt = (s, t) => camState(s.cam, s.t0, t);
const FFMPEG = process.env.FFMPEG || "ffmpeg";
const SEPIA = "colorchannelmixer=rr=.6965:rg=.3845:rb=.0945:gr=.1745:gg=.843:gb=.084:br=.136:bg=.267:bb=.5655";
const GRADES = {
  old: `${SEPIA},eq=saturation=0.68:contrast=1.06:brightness=-0.015`,
  war: "eq=saturation=0.74:contrast=1.08:brightness=-0.02,colorbalance=rs=-0.03:bs=0.05:rm=-0.02:bm=0.03",
  warm: "eq=saturation=1.04:contrast=1.04,colorbalance=rm=0.05:gm=0.02:bm=-0.05:rh=0.03:bh=-0.03",
  anime: "eq=saturation=1.08:contrast=1.03:brightness=0.01",
  silk: "eq=saturation=1.05:contrast=1.03,colorbalance=rh=0.02:bh=-0.02",
  gaslight: "eq=saturation=0.8:contrast=1.08:brightness=-0.03,colorbalance=rs=-0.04:gs=-0.01:bs=0.07:rh=0.05:gh=0.02:bh=-0.04",
  stone: "eq=saturation=0.84:contrast=1.06:brightness=-0.01,colorbalance=bs=0.03:bm=0.02",
};
const GRADE = GRADES[LOOK.grade] || "";
const BG_Q = "3";
const BLUR = { W: 1920, SIGMA: 18, DIM: 0.7 };
const ff = (args) => execFileSync(FFMPEG, ["-y", "-loglevel", "error", ...args], { windowsHide: true });
const chain = (...f) => f.filter(Boolean).join(",") || "null";
const baked = new Set();
const bakeBg = (k) => {
  if (!k) return false;
  const src = path.join(jobDir, `${k}.png`), dst = path.join(jobDir, `${k}.jpg`);
  if (!baked.has(k) && fs.existsSync(src)) {
    ff(["-i", src, "-vf", chain(GRADE), "-q:v", BG_Q, dst]);
    fs.rmSync(src);
    baked.add(k);
  }
  return fs.existsSync(dst);
};
const BG = (k) => (bakeBg(k) ? `${k}.jpg` : `${k}.png`);
const BG_BLUR = (k) => {
  if (!bakeBg(k)) return `${k}.png`;
  const blurDst = path.join(jobDir, `${k}_blur.jpg`);
  if (!fs.existsSync(blurDst)) {
    ff(["-i", path.join(jobDir, `${k}.jpg`), "-vf", chain(`scale=${BLUR.W}:-2`, `gblur=sigma=${BLUR.SIGMA}`, `colorchannelmixer=rr=${BLUR.DIM}:gg=${BLUR.DIM}:bb=${BLUR.DIM}`), "-q:v", BG_Q, blurDst]);
  }
  return `${k}_blur.jpg`;
};
const BG_SOFT = (k) => {
  if (!bakeBg(k)) return `${k}.png`;
  const softDst = path.join(jobDir, `${k}_soft.jpg`);
  if (!fs.existsSync(softDst)) {
    ff(["-i", path.join(jobDir, `${k}.jpg`), "-vf", chain(`gblur=sigma=${SOFT.SIGMA}`, `colorchannelmixer=rr=${SOFT.DIM}:gg=${SOFT.DIM}:bb=${SOFT.DIM}`), "-q:v", BG_Q, softDst]);
  }
  return `${k}_soft.jpg`;
};
const TEXTEV = [];
let html = "", js = "";
const camJs = (s, layers = ["c", "t"]) => layers.map((k) => `BORN.camPath(tl,'#${s.id}${k}',[${s.cam.map((c) => `{t:${(s.t0 + c.t).toFixed(3)},v:BORN.cam(${c.s},${c.tx},${c.ty},${c.sx},${c.sy})${c.ease ? `,ease:'${c.ease}'` : ""}}`).join(",")}]);`).join("");
const breath = (s) => `tl.fromTo('#${s.id} .cam > svg > g.actors-g',{scaleY:1,transformOrigin:'50% 100%'},{scaleY:1.008,duration:.9,yoyo:true,repeat:${Math.max(1, Math.floor((s.t1 - s.t0) / 0.9))},ease:'sine.inOut'},${s.t0});`;
const impactJs = (s, ov) => {
  const t = s.impact.t.toFixed(3), k = `#${s.id}k`;
  let o = `{const e=document.createElement('div');e.className='bw';${ov}.appendChild(e);tl.fromTo(e,{opacity:${s.impact.speed ? 0.85 : 0.6}},{opacity:0,duration:${s.impact.speed ? 0.22 : 0.35},immediateRender:false},${t});}`;
  if (!s.roll) o += `tl.to('${k}',{scale:1.035,duration:.06,ease:'none'},${t});BORN.shake(tl,'${k}',${t},.45,${s.impact.speed ? 16 : 11},7);tl.to('${k}',{x:0,y:0,scale:1,duration:.3,ease:'sine.out'},${(s.impact.t + 0.5).toFixed(3)});`;
  if (s.impact.kind === "slash") o += `{const e=document.createElement('div');e.className='slash';${ov}.appendChild(e);tl.fromTo(e,{scaleX:0,opacity:1},{scaleX:1,duration:.12,ease:'power2.out',immediateRender:false},${t});tl.to(e,{opacity:0,duration:.25},${(s.impact.t + 0.14).toFixed(3)});}`;
  if (s.impact.speed) o += `{const e=document.createElement('div');e.className='speedl';${ov}.appendChild(e);tl.fromTo(e,{opacity:0,rotation:0},{keyframes:[{opacity:.9,rotation:4,duration:.08},{opacity:.7,rotation:-3,duration:.12},{opacity:0,rotation:2,duration:.3}],ease:'none',immediateRender:false},${t});}`;
  return o;
};
const bar = (s) => `{const h=document.getElementById('${s.id}h');const e=document.createElement('div');e.className='sbar';e.innerHTML='<div class="sbl">${safe(s.bar.label)}</div><div class="sbt"><div class="sbf" id="${s.id}bf"></div></div><div class="sbv" id="${s.id}bv">${s.bar.from}%</div>';h.appendChild(e);tl.fromTo(e,{opacity:0,y:-30},{opacity:1,y:0,duration:.3},${s.bar.t});tl.fromTo('#${s.id}bf',{width:'${s.bar.from}%'},{width:'${s.bar.to}%',duration:.8,ease:'power2.out'},${s.bar.t + 0.4});const o={v:${s.bar.from}};tl.to(o,{v:${s.bar.to},duration:.8,ease:'power2.out',onUpdate:()=>{document.getElementById('${s.id}bv').textContent=Math.round(o.v)+'%'}},${s.bar.t + 0.4});}`;
const counterJs = (s) => {
  const raw = String(s.counter.value || "");
  const m = raw.match(/^(.*?)(\d[\d,]*)(.*)$/);
  const numVal = m ? parseInt(m[2].replace(/,/g, ""), 10) : NaN;
  const hasComma = m ? m[2].includes(",") : false;
  const pre = (m ? safe(m[1]) : "") + (m && /\s$/.test(m[1]) ? " " : "");
  const suf = (m && /^\s/.test(m[3]) ? " " : "") + (m ? safe(m[3]) : "");
  const sub = s.counter.sub ? `<i>${safe(s.counter.sub)}</i>` : "";
  const t = Math.max(s.t0, s.counter.t || s.t0).toFixed(3);
  const animNum = Number.isFinite(numVal) && numVal >= 2
    ? `const o={v:0};tl.to(o,{v:${numVal},duration:.75,ease:'power2.out',onUpdate:()=>{const n=Math.round(o.v);document.getElementById('${s.id}cv').textContent='${pre}'+(${hasComma}?n.toLocaleString('en-US'):String(n))+'${suf}';}},${t});`
    : "";
  return `{const h=document.getElementById('${s.id}h');if(h){const e=document.createElement('div');e.className='bcnt';e.innerHTML='<b id="${s.id}cv">${safe(raw)}</b>${sub}';h.appendChild(e);tl.fromTo(e,{opacity:0,scale:.4,y:-20},{opacity:1,scale:1,y:0,duration:.28,ease:'back.out(2)'},${t});${animNum}}}`;
};
const memoryJs = (s) => {
  const mem = s.memory;
  const refBox = (s.boxes || [])[0];
  const onLeft = !refBox || (refBox.l + refBox.r) / 2 <= 960;
  const lx = onLeft ? 1370 : 190, rot = onLeft ? 4 : -4;
  const bgPart = mem.bg ? `<img class="bmem-bg" src="${BG(mem.bg)}">` : "";
  const spPart = mem.sprite ? `<img class="bmem-sp" src="png/${mem.sprite}.png">` : "";
  const capPart = mem.caption ? `<div class="bmem-c">${safe(mem.caption)}</div>` : "";
  const t = Math.max(s.t0, mem.t || s.t0).toFixed(3);
  return `{const h=document.getElementById('${s.id}h');if(h){const e=document.createElement('div');e.className='bmem';e.style.left='${lx}px';e.innerHTML='<div class="bmem-clip"></div><div class="bmem-f">${bgPart}${spPart}</div>${capPart}';h.appendChild(e);tl.fromTo(e,{opacity:0,scale:.45,y:50,rotation:${rot * 2.2}},{opacity:1,scale:1,y:0,rotation:${rot},duration:.36,ease:'back.out(1.7)'},${t});}}`;
};
const rulerJs = (s) => {
  const rx = VERT ? 695 : Math.max(90, Math.min(1520, Math.round((s.rulerActor?.x ?? 960) - 290)));
  const rt = Math.max(s.t0 + 0.15, s.ruler.t || s.t0 + 0.5).toFixed(3);
  const fLbl = safe(s.ruler.fromLabel || "AGE 8"), tLbl = safe(s.ruler.toLabel || "AGE 18");
  return `{const h=document.getElementById('${s.id}h');if(h){const e=document.createElement('div');e.className='brul';e.style.left='${rx}px';e.innerHTML='<div class="brul-nums"><span>190</span><span>160</span><span>130</span><span>100</span></div><div class="brul-ticks"></div><div class="brul-bar" id="${s.id}rb" style="top:420px"><div class="brul-tag" id="${s.id}rt">${fLbl}</div></div>';h.appendChild(e);tl.fromTo(e,{opacity:0,x:-28},{opacity:1,x:0,duration:.25,ease:'power2.out'},${s.t0.toFixed(3)});tl.fromTo('#${s.id}rb',{y:0},{y:-285,duration:.34,ease:'back.out(1.8)',immediateRender:false,onStart:()=>{const tg=document.getElementById('${s.id}rt');if(tg)tg.textContent='${tLbl}';}},${rt});}}`;
};
const pollJs = (s) => {
  const p = s.poll, items = p.items || p.ITEMS || [];
  const qTxt = p.question || p.QUESTION || "";
  const phTxt = p.placeholder || p.PLACEHOLDER || "";
  const supTxt = p.support || p.SUPPORT || "";
  const t = Math.max(s.t0, p.t || s.t0).toFixed(3);
  const tOut = Math.min(s.t1 - 0.08, parseFloat(t) + (p.dur || 4.0)).toFixed(3);
  const lis = items.map((it, idx) => `<div class="mpoll-li"><span class="mpoll-ck" id="${s.id}pk${idx}"></span><span>${safe(it)}</span></div>`).join("");
  const ticks = items.map((_, idx) => `tl.to('#${s.id}pk${idx}',{backgroundColor:'#e8f8ee',borderColor:'#1b8a3d',duration:.15,onStart:()=>{const el=document.getElementById('${s.id}pk${idx}');if(el)el.textContent='✓';}},${(parseFloat(t) + 0.45 + idx * 0.5).toFixed(3)});`).join("");
  return `{const h=document.getElementById('${s.id}h');if(h){const e=document.createElement('div');e.className='mpoll';e.innerHTML='<div class="mpoll-q">${safe(qTxt)}</div><div class="mpoll-in">${safe(phTxt)}</div><div class="mpoll-hd">${safe(supTxt)}</div><div class="mpoll-ul">${lis}</div>';h.appendChild(e);tl.fromTo(e,{opacity:0,y:-28,scale:.9},{opacity:1,y:0,scale:1,duration:.32,ease:'back.out(1.6)'},${t});${ticks}${parseFloat(tOut) > parseFloat(t) + 0.8 ? `tl.to(e,{opacity:0,y:-16,duration:.28,ease:'power2.in'},${tOut});` : ""}}}`;
};
const noteJs = (s) => {
  const nt = s.note;
  const onRight = nt.side === "r";
  const lx = onRight ? 1396 : 88;
  const rot = onRight ? 2.5 : -2.5;
  const tNum = Math.max(s.t0 + 0.08, nt.t || s.t0 + 0.16);
  const t = tNum.toFixed(3);
  const ulT = Math.min(s.t1 - 0.25, tNum + 0.36).toFixed(3);
  const subHtml = nt.sub ? `<div class="bnote-sub">${safe(nt.sub)}</div>` : "";
  return `{const h=document.getElementById('${s.id}h');if(h){const e=document.createElement('div');e.className='bnote';e.style.left='${lx}px';e.innerHTML='<div class="bnote-clip"></div><div class="bnote-hd">${safe(nt.header || "ARCHIVE FIELD NOTE")}</div><div class="bnote-q">“${safe(nt.quote)}”</div>${subHtml}<svg class="bnote-ul" viewBox="0 0 340 18"><path id="${s.id}nul" d="M4 12 Q165 4 332 13" fill="none" stroke="#c81e14" stroke-width="5.5" stroke-linecap="round"/></svg>';h.appendChild(e);tl.fromTo(e,{opacity:0,x:${onRight ? 80 : -80},rotation:${rot * 2.2}},{opacity:1,x:0,rotation:${rot},duration:.34,ease:'back.out(1.5)'},${t});tl.fromTo('#${s.id}nul',{drawSVG:'0%'},{drawSVG:'100%',duration:.34,ease:'power2.out'},${ulT});}}`;
};
const markJs = (s) => {
  const mk = s.mark;
  const cx = Math.round(mk.x || 960), cy = Math.round(mk.y || 520), rx = Math.round((mk.r || 84) * 1.15), ry = Math.round((mk.r || 84) * 0.88);
  const dPath = `M${cx - rx * 0.85} ${cy - ry * 0.48} C${cx - rx * 0.3} ${cy - ry * 1.18},${cx + rx * 1.05} ${cy - ry * 0.92},${cx + rx * 0.98} ${cy + ry * 0.08} C${cx + rx * 0.92} ${cy + ry * 1.05},${cx - rx * 0.96} ${cy + ry * 1.08},${cx - rx * 0.98} ${cy - ry * 0.08} C${cx - rx} ${cy - ry * 0.72},${cx - rx * 0.25} ${cy - ry * 0.95},${cx + rx * 0.35} ${cy - ry * 0.82}`;
  const tNum = Math.max(s.t0 + 0.12, mk.t || s.t0 + 0.3);
  const t = tNum.toFixed(3);
  const outT = Math.min(s.t1 - 0.08, tNum + 2.2).toFixed(3);
  return `{const root=document.getElementById('${s.id}t')||document.getElementById('${s.id}h');if(root){const sv=document.createElementNS('http://www.w3.org/2000/svg','svg');sv.setAttribute('class','bmark');sv.setAttribute('viewBox','0 0 1920 1080');sv.innerHTML='<path id="${s.id}mko" d="${dPath}" fill="none" stroke="#160d09" stroke-width="13" stroke-linecap="round"/><path id="${s.id}mki" d="${dPath}" fill="none" stroke="#e02216" stroke-width="7" stroke-linecap="round"/>';root.appendChild(sv);tl.fromTo(['#${s.id}mko','#${s.id}mki'],{drawSVG:'0%',opacity:1},{drawSVG:'100%',duration:.38,ease:'power2.out'},${t});${parseFloat(outT) > tNum + 0.8 ? `tl.to(sv,{opacity:0,duration:.25},${outT});` : ""}}}`;
};
const subToastJs = (s) => {
  const chName = safe(plan.channelName || "Born in Lore");
  const init = safe((plan.channelName || "B").trim().charAt(0).toUpperCase() || "B");
  const tNum = Math.max(s.t0 + 0.18, s.subToast.t || s.t0 + 0.25);
  const t = tNum.toFixed(3);
  const outT = Math.min(s.t1 - 0.1, tNum + 3.2).toFixed(3);
  return `{const h=document.getElementById('${s.id}h');if(h){const e=document.createElement('div');e.className='btoast';e.innerHTML='<div class="btoast-ic">${init}</div><div class="btoast-bd"><div class="btoast-nm">${chName}</div><div class="btoast-sb">Subscribe for the next life</div></div><div class="btoast-pill" id="${s.id}tbp">SUBSCRIBE</div>';h.appendChild(e);tl.fromTo(e,{opacity:0,x:60,scale:.9},{opacity:1,x:0,scale:1,duration:.3,ease:'back.out(1.6)'},${t});tl.to('#${s.id}tbp',{backgroundColor:'#266e3a',duration:.18,onStart:()=>{const b=document.getElementById('${s.id}tbp');if(b)b.textContent='SUBSCRIBED ✓';}},${(tNum + 0.85).toFixed(3)});${parseFloat(outT) > tNum + 1.1 ? `tl.to(e,{opacity:0,y:-16,duration:.25},${outT});` : ""}}}`;
};
const weatherBlock = (s, durNum) => {
  const kind = s.weather;
  if (!kind) return { html: "", js: "" };
  const cfg =
    kind === "snow"
      ? { n: 26, w: [4, 9], h: [4, 9], col: "rgba(242,248,255,.78)", dx: [-160, -60], dy: [240, 460], blur: 0.6 }
      : kind === "embers"
        ? { n: 22, w: [3, 7], h: [3, 7], col: "rgba(255,146,48,.86)", dx: [-55, 75], dy: [-260, -480], blur: 0.7 }
        : { n: 16, w: [3, 6], h: [3, 6], col: "rgba(255,232,182,.42)", dx: [-35, 45], dy: [-50, -130], blur: 1.1 };
  let seed = (parseInt(s.id.replace(/\D/g, ""), 10) || 1) * 977;
  const next = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const val = (a, b) => a + (b - a) * next();
  let wHtml = `<div class="wfx">`, wJs = "";
  for (let i = 0; i < cfg.n; i++) {
    const x = Math.round(val(20, 1900)), y = Math.round(val(20, 1040)), sz = val(cfg.w[0], cfg.w[1]).toFixed(1);
    const dx = Math.round(val(cfg.dx[0], cfg.dx[1])), dy = Math.round(val(cfg.dy[0], cfg.dy[1]));
    const pDur = Math.max(1.1, Math.min(durNum, val(1.6, 3.2))).toFixed(2);
    wHtml += `<i id="${s.id}wx${i}" style="left:${x}px;top:${y}px;width:${sz}px;height:${sz}px;border-radius:50%;background:${cfg.col};filter:blur(${cfg.blur}px)"></i>`;
    wJs += `tl.fromTo('#${s.id}wx${i}',{x:0,y:0,opacity:0},{keyframes:[{opacity:.9,duration:${(parseFloat(pDur) * 0.25).toFixed(2)}},{opacity:.85,duration:${(parseFloat(pDur) * 0.5).toFixed(2)}},{opacity:0,duration:${(parseFloat(pDur) * 0.25).toFixed(2)}}],x:${dx},y:${dy},ease:'none',repeat:${Math.max(0, Math.floor(durNum / parseFloat(pDur)))}},${s.t0.toFixed(3)});`;
  }
  return { html: wHtml + "</div>", js: wJs };
};
const loreBookJs = (s) => {
  const bt = plan.bookText || { HEADER: "ARCHIVES", NEXT: "THE NEXT LIFE", COMMENT: "Tell us which character should be born next in the comments", SUB: "SUBSCRIBE" };
  const pt = plan.pollText || { QUESTION: "Which character should be born next?", PLACEHOLDER: "Add a comment…", SUPPORT: "Keep the lore going", ITEMS: ["Comment who is next", "Like the video", "Subscribe for the next life"] };
  const qText = safe(s.endCard.question || plan.endQuestion || pt.QUESTION || s.endCard.sub || "");
  const chName = safe(plan.channelName || "Born in Lore");
  const initial = safe((plan.channelName || "B").trim().charAt(0).toUpperCase() || "B");
  const handle = "@" + safe((plan.channelName || "borninlore").toLowerCase().replace(/[^a-z0-9]+/g, "") || "borninlore");
  const rawT = Math.max(s.t0, s.endCard.t || s.t0);
  const fullBeat = rawT - s.t0 <= 0.65;
  const tNum = fullBeat ? s.t0 : rawT;
  const t = tNum.toFixed(3);
  const dur = Math.max(0.8, s.t1 - tNum).toFixed(3);
  const items = Array.isArray(pt.ITEMS) && pt.ITEMS.length ? pt.ITEMS : ["Comment who is next", "Like the video", "Subscribe for the next life"];
  const lis = items.map((it, idx) => `<div class="lbook-li"><span class="lbook-ck" id="${s.id}lbk${idx}"></span><span>${safe(it)}</span></div>`).join("");
  const ticks = items.map((_, idx) => `tl.to('#${s.id}lbk${idx}',{backgroundColor:'#e8f8ee',borderColor:'#1b8a3d',duration:.16,onStart:()=>{const el=document.getElementById('${s.id}lbk${idx}');if(el)el.textContent='✓';}},${(tNum + 0.55 + idx * 0.5).toFixed(3)});`).join("");
  const candleSvg = `<svg class="lbook-candle" viewBox="0 0 160 460"><defs><radialGradient id="${s.id}cg2"><stop offset="0" stop-color="#ffd27a" stop-opacity=".85"/><stop offset=".5" stop-color="#ff9933" stop-opacity=".28"/><stop offset="1" stop-color="#ff8018" stop-opacity="0"/></radialGradient></defs><circle cx="80" cy="112" r="78" fill="url(#${s.id}cg2)"/><g id="${s.id}cfl"><path d="M80 42 Q104 88 94 122 Q80 142 66 122 Q56 88 80 42 Z" fill="#ff9e2c"/><path d="M80 64 Q94 94 88 118 Q80 130 72 118 Q66 94 80 64 Z" fill="#fff3b0"/></g><rect x="77" y="126" width="6" height="18" rx="2" fill="#23160e"/><rect x="46" y="142" width="68" height="276" rx="10" fill="#f3ead8" stroke="#26170e" stroke-width="5"/><path d="M48 156 Q62 195 58 212 Q54 222 50 205 Z M96 152 Q104 205 98 228 Q92 214 92 178 Z" fill="#fffaf0" opacity=".88"/><ellipse cx="80" cy="420" rx="58" ry="16" fill="#8b6234" stroke="#24140a" stroke-width="5"/></svg>`;
  const bookHtml = `${candleSvg}<div class="lbook" id="${s.id}lb"><div class="lbook-page lp"><div class="lbook-in"><div class="lbook-kicker">${safe(bt.HEADER)}</div><div class="lbook-q">${qText}</div><div class="lbook-rule"></div><div class="lbook-pbox"><div class="lbook-inbar">${safe(pt.PLACEHOLDER)}</div><div class="lbook-phd">${safe(pt.SUPPORT)}</div><div class="lbook-ul">${lis}</div></div></div></div><div class="lbook-page rp"><div class="lbook-in"><div class="lbook-kicker">${safe(bt.NEXT)}</div><div class="lbook-slot">${safe(bt.NEXT)}</div><div class="lbook-sub"><div class="lbook-crest">${initial}</div><div class="lbook-handle">${chName}</div><div class="lbook-at">${handle}</div><div class="lbook-btn">${safe(bt.SUB)}</div></div></div></div></div>`;
  const hideBg = fullBeat
    ? `if(document.getElementById('${s.id}k'))tl.set('#${s.id}k',{opacity:0},${t});if(document.getElementById('${s.id}o'))tl.set('#${s.id}o',{opacity:0},${t});if(document.getElementById('${s.id}t'))tl.set('#${s.id}t',{opacity:0},${t});tl.set(e,{opacity:1},${t});`
    : `if(document.getElementById('${s.id}k'))tl.to('#${s.id}k',{opacity:0,duration:.22,ease:'power1.out'},${t});if(document.getElementById('${s.id}o'))tl.to('#${s.id}o',{opacity:0,duration:.22},${t});if(document.getElementById('${s.id}t'))tl.to('#${s.id}t',{opacity:0,duration:.22},${t});tl.fromTo(e,{opacity:0},{opacity:1,duration:.28,ease:'power2.out'},${t});`;
  return `{const h=document.getElementById('${s.id}h');if(h){const e=document.createElement('div');e.className='lbook-wrap';e.innerHTML='${bookHtml}';h.appendChild(e);${hideBg}tl.fromTo('#${s.id}lb',{scale:.9,y:28},{scale:1,y:0,duration:.46,ease:'back.out(1.28)'},${t});${ticks}BORN.flicker(tl,'#${s.id}cfl',${t},${dur},{seed:'${s.id}cf',base:.86,amp:.14,step:.08,speed:4.4});}}`;
};
const PRESS_MAST = { ww: "WAR DISPATCH", vietnam: "DAILY DISPATCH", wildwest: "FRONTIER GAZETTE", modern: "THE NATIONAL HERALD", game: "GLOBAL HERALD", world: "THE CHRONICLE" };
for (const s of shots) {
  const d = (s.t1 - s.t0).toFixed(3);
  let inner = "";
  if (s.kind === "rew" && s.rew?.length) {
    const rwStyle = NATIVE_VERT ? ` style="left:${VIEW.l}px;width:${VIEW.r - VIEW.l}px;height:1080px;object-fit:cover"` : ' style="object-fit:cover"';
    const frame = (f, i) => {
      if (typeof f === "string") return `<img class="rwi" id="${s.id}rw${i}" src="${BG(f)}"${rwStyle}>`;
      const svg = (f.actors || []).map((a) => sp(a.sprite, a.x, a.y, a.h, { ...(a.dir ? { dir: a.dir } : {}), crowd: !!a.crowd, allow: true, noBox: true, anchorX: a.anchorX ?? 0.5 })).join("");
      takeBoxes();
      return `<div class="rwi" id="${s.id}rw${i}"><img src="${BG(f.bg)}" width="1920" height="1080"><svg width="1920" height="1080" viewBox="0 0 1920 1080" xmlns="http://www.w3.org/2000/svg" style="position:absolute;inset:0"><g>${svg}</g></svg></div>`;
    };
    inner = `<div class="rew">${s.rew.map(frame).join("")}<div class="scan"></div><div class="rwt">◀◀ REW</div></div>`;
    const step = (s.t1 - s.t0) / s.rew.length;
    js += s.rew.map((_, i) => `tl.set('#${s.id}rw${i}',{opacity:1},${(s.t0 + i * step).toFixed(3)});tl.fromTo('#${s.id}rw${i}',{scale:1.22},{scale:1.04,duration:${step.toFixed(3)},ease:'none'},${(s.t0 + i * step).toFixed(3)});${i < s.rew.length - 1 ? `tl.set('#${s.id}rw${i}',{opacity:0},${(s.t0 + (i + 1) * step).toFixed(3)});` : ""}`).join("");
    js += `tl.fromTo('#${s.id} .rwt',{opacity:0},{opacity:1,duration:.05,yoyo:true,repeat:7},${s.t0});`;
  } else if (s.kind === "eyes" && s.eyes) {
    const ey = s.eyes, tone = ey.tone || "cool";
    const swW = VERT ? 540 : 1240, swH = VERT ? 190 : 236;
    const spName = ey.sprite && plan.sprites?.[ey.sprite] ? ey.sprite : null;
    const fb = spName ? plan.sprites[spName]?.ann?.face : null;
    let eyeContent = "";
    if (spName && fb && fb.b - fb.t > 0.04) {
      const m = load(spName).meta;
      const imgH = Math.round((swH * 0.82) / Math.max(0.08, (fb.b - fb.t) * 0.38));
      const imgW = Math.round(imgH * (m.w / m.h));
      const fx = (fb.l + fb.r) / 2, fy = fb.t + (fb.b - fb.t) * 0.42;
      eyeContent = `<img id="${s.id}eyi" src="png/${spName}.png" style="position:absolute;left:${Math.round(swW / 2 - fx * imgW)}px;top:${Math.round(swH / 2 - fy * imgH)}px;width:${imgW}px;height:${imgH}px;filter:contrast(1.18) brightness(.94)">`;
    } else {
      eyeContent = `<svg width="${swW}" height="${swH}" viewBox="0 0 ${swW} ${swH}"><g transform="translate(${swW / 2} ${swH / 2})"><path d="M-210 6 Q-130 -54 -52 4 Q-130 48 -210 6 Z" fill="#eef4ff" stroke="#0c0e14" stroke-width="8"/><circle cx="-126" cy="4" r="24" fill="#1e2a3a"/><circle cx="-126" cy="4" r="11" fill="#05070a"/><circle cx="-134" cy="-4" r="6" fill="#fff"/><path d="M52 4 Q130 -54 210 6 Q130 48 52 4 Z" fill="#eef4ff" stroke="#0c0e14" stroke-width="8"/><circle cx="126" cy="4" r="24" fill="#1e2a3a"/><circle cx="126" cy="4" r="11" fill="#05070a"/><circle cx="118" cy="-4" r="6" fill="#fff"/></g></svg>`;
    }
    inner = `<div class="eyes-wrap"><div class="eyes-slit tone-${tone}" id="${s.id}eys">${eyeContent}<div class="eyes-vig"></div>${ey.sweat ? `<div class="eyes-sweat" id="${s.id}eyw"></div>` : ""}<div class="eyes-lid" id="${s.id}eyl"></div></div></div><div class="hud" id="${s.id}h"></div>`;
    js += `tl.fromTo('#${s.id}eys',{scaleY:.02,opacity:.4},{scaleY:1,opacity:1,duration:.32,ease:'power3.out'},${s.t0.toFixed(3)});tl.to('#${s.id}eys',{scale:1.05,duration:${Math.max(0.2, +d - 0.32).toFixed(3)},ease:'none'},${(s.t0 + 0.32).toFixed(3)});`;
    if (+d >= 1.4) js += `tl.to('#${s.id}eyl',{opacity:1,duration:.06,yoyo:true,repeat:1},${(s.t0 + Math.min(+d * 0.48, 1.15)).toFixed(3)});`;
    if (ey.sweat) js += `tl.fromTo('#${s.id}eyw',{opacity:0,y:-10},{opacity:.92,y:16,duration:${Math.min(1.6, +d * 0.7).toFixed(3)},ease:'power1.in'},${(s.t0 + 0.35).toFixed(3)});`;
  } else if (s.kind === "tv" && s.tv) {
    const tv = s.tv;
    const bgTag = tv.bg ? `<img class="tv-bg" id="${s.id}tvb" src="${BG(tv.bg)}">` : "";
    const spTag = tv.sprite ? `<img class="tv-sp" src="png/${tv.sprite}.png">` : "";
    inner = `<div class="tv-wrap"><div class="tv-box${tv.modern === false ? " crt" : ""}" id="${s.id}tvx"><div class="tv-scr">${bgTag}${spTag}<div class="tv-live" id="${s.id}tvl">LIVE</div><div class="tv-bar" id="${s.id}tvr"><div class="tv-row"><span class="tv-tag">${safe(tv.channel || "BREAKING")}</span><span class="tv-hl">${safe(tv.headline)}</span></div>${tv.sub ? `<div class="tv-sub">${safe(tv.sub)}</div>` : ""}</div><div class="tv-scan"></div></div></div></div><div class="hud" id="${s.id}h"></div>`;
    js += `tl.fromTo('#${s.id}tvx',{scale:.86,opacity:0},{scale:1,opacity:1,duration:.36,ease:'power2.out'},${s.t0.toFixed(3)});tl.to('#${s.id}tvx',{scale:1.03,duration:${Math.max(0.2, +d - 0.36).toFixed(3)},ease:'none'},${(s.t0 + 0.36).toFixed(3)});${tv.bg ? `tl.fromTo('#${s.id}tvb',{scale:1.02},{scale:1.12,duration:${d},ease:'none'},${s.t0.toFixed(3)});` : ""}tl.fromTo('#${s.id}tvl',{opacity:1},{opacity:.35,duration:.45,yoyo:true,repeat:${Math.max(1, Math.floor(+d / 0.45))}},${s.t0.toFixed(3)});tl.fromTo('#${s.id}tvr',{y:90,opacity:0},{y:0,opacity:1,duration:.32,ease:'power2.out'},${(s.t0 + 0.18).toFixed(3)});`;
  } else if (s.kind === "comms" && s.comms) {
    const cm = s.comms;
    const bgTag = cm.bg ? `<img class="com-bg" src="${BG_SOFT(cm.bg)}">` : "";
    const lisTag = cm.listener ? `<img class="com-lis" id="${s.id}cml" src="png/${cm.listener}.png">` : "";
    const barsHtml = [16, 34, 24, 40, 18, 30, 14].map((bh, bi) => `<i id="${s.id}cw${bi}" style="height:${bh}px"></i>`).join("");
    const bubHtml = cm.bubble ? `<div class="com-bub" id="${s.id}cmb">${safe(cm.bubble)}</div>` : "";
    inner = `<div class="com-wrap">${bgTag}${lisTag}<div class="com-mon" id="${s.id}cmm"><div class="com-top"><span>SECURE LINK // CH-04</span><span>● ENCRYPTED</span></div><div class="com-body"><img src="png/${cm.caller}.png"><div class="com-wave">${barsHtml}</div><div class="com-lbl">${safe(cm.callerLabel)}</div><div class="tv-scan"></div></div></div>${bubHtml}</div><div class="hud" id="${s.id}h"></div>`;
    js += `tl.fromTo('#${s.id}cmm',{scaleY:.05,opacity:0},{scaleY:1,opacity:1,duration:.3,ease:'back.out(1.5)'},${s.t0.toFixed(3)});${cm.listener ? `tl.fromTo('#${s.id}cml',{x:-40,opacity:0},{x:0,opacity:1,duration:.35,ease:'power2.out'},${s.t0.toFixed(3)});` : ""}${[0, 1, 2, 3, 4, 5, 6].map((bi) => `tl.to('#${s.id}cw${bi}',{scaleY:.3,transformOrigin:'50% 100%',duration:${(0.14 + (bi % 3) * 0.05).toFixed(2)},yoyo:true,repeat:${Math.max(2, Math.floor(+d / 0.18))}},${s.t0.toFixed(3)});`).join("")}${cm.bubble ? `tl.fromTo('#${s.id}cmb',{scale:.3,opacity:0},{scale:1,opacity:1,duration:.26,ease:'back.out(2.1)'},${(s.t0 + 0.38).toFixed(3)});` : ""}`;
  } else if (s.kind === "records" && s.records) {
    const rc = s.records, cards = rc.cards || [];
    const cardsHtml = cards.map((cd, idx) => {
      const stUp = String(cd.status || "ACTIVE").toUpperCase();
      const cls = /KIA|DEAD|DELETED|PURGED|EXECUTED|WANTED/.test(stUp) ? "st-bad" : /CAPTURED|MISSING|ARRESTED/.test(stUp) ? "st-warn" : "st-ok";
      const stmp = cd.stamp || (/st-bad/.test(cls) && stUp !== "ACTIVE" ? stUp : "");
      return `<div class="rcard" id="${s.id}rc${idx}"><div class="rcard-pic"><img src="png/${cd.sprite}.png"></div><div class="rcard-info"><div class="rcard-nm">${safe(cd.name)}</div><div class="rcard-st ${cls}">${safe(stUp)}</div></div>${stmp ? `<div class="rcard-stamp" id="${s.id}rs${idx}">${safe(stmp)}</div>` : ""}</div>`;
    }).join("");
    inner = `<div class="rec-wrap"><div class="rec-grid-bg"></div><div class="rec-hdr"><b>${safe(rc.title || "PERSONNEL RECORDS")}</b><span>● ARCHIVE DATABASE</span></div><div class="rec-cards">${cardsHtml}</div></div><div class="hud" id="${s.id}h"></div>`;
    cards.forEach((cd, idx) => {
      const tIn = Math.max(s.t0 + idx * 0.14, Math.min(s.t1 - 0.5, cd.t || s.t0)).toFixed(3);
      js += `tl.fromTo('#${s.id}rc${idx}',{opacity:0,y:26,scale:.92},{opacity:1,y:0,scale:1,duration:.26,ease:'power2.out'},${tIn});`;
      const stUp = String(cd.status || "ACTIVE").toUpperCase();
      const hasStamp = !!(cd.stamp || (/KIA|DEAD|DELETED|PURGED|EXECUTED|WANTED/.test(stUp) && stUp !== "ACTIVE"));
      if (hasStamp) js += `tl.fromTo('#${s.id}rs${idx}',{opacity:0,scale:2.1},{opacity:.95,scale:1,duration:.22,ease:'power4.in'},${Math.min(s.t1 - 0.2, parseFloat(tIn) + 0.36).toFixed(3)});`;
    });
  } else if (s.kind === "split" && s.split) {
    const sp2 = s.split;
    const sp0Html = sp2.leftSprite ? `<img class="splt-sp" id="${s.id}sps0" src="png/${sp2.leftSprite}.png">` : "";
    const sp1Html = sp2.rightSprite ? `<img class="splt-sp" id="${s.id}sps1" src="png/${sp2.rightSprite}.png">` : "";
    inner = `<div class="splt"><div class="splt-half splt-l" id="${s.id}spl"><img class="splt-bg" id="${s.id}spb0" src="${BG(sp2.leftBg)}"><div class="splt-tint t-${sp2.leftTone || "warm"}"></div>${sp0Html}</div><div class="splt-half splt-r" id="${s.id}spr"><img class="splt-bg" id="${s.id}spb1" src="${BG(sp2.rightBg)}"><div class="splt-tint t-${sp2.rightTone || "cool"}"></div>${sp1Html}${sp2.rightLabel ? `<div class="splt-lbl" id="${s.id}splb">${safe(sp2.rightLabel)}</div>` : ""}</div><div class="splt-div" id="${s.id}spd"></div></div><div class="hud" id="${s.id}h"></div>`;
    js += `tl.fromTo('#${s.id}spl',{x:-80,opacity:0},{x:0,opacity:1,duration:.32,ease:'power2.out'},${s.t0.toFixed(3)});tl.fromTo('#${s.id}spr',{x:80,opacity:0},{x:0,opacity:1,duration:.32,ease:'power2.out'},${(s.t0 + 0.08).toFixed(3)});tl.fromTo('#${s.id}spd',{scaleY:0},{scaleY:1,duration:.28,ease:'power2.out'},${s.t0.toFixed(3)});tl.to('#${s.id}spb0',{scale:1.07,duration:${d},ease:'none'},${s.t0.toFixed(3)});tl.to('#${s.id}spb1',{scale:1.07,duration:${d},ease:'none'},${s.t0.toFixed(3)});${sp2.leftSprite ? `tl.to('#${s.id}sps0',{scale:1.04,duration:${d},ease:'none'},${s.t0.toFixed(3)});` : ""}${sp2.rightSprite ? `tl.to('#${s.id}sps1',{scale:1.04,duration:${d},ease:'none'},${s.t0.toFixed(3)});` : ""}${sp2.rightLabel ? `tl.fromTo('#${s.id}splb',{scale:.3,opacity:0},{scale:1,opacity:1,duration:.25,ease:'back.out(2)'},${(s.t0 + 0.35).toFixed(3)});` : ""}`;
  } else if (s.kind === "comic" && s.comic) {
    const cm = s.comic, ps = [...(cm.panels || [])];
    while (ps.length < 3 && ps[0]) ps.push(ps[ps.length - 1]);
    inner = `<div class="cmc-wrap"><div class="cmc-box" id="${s.id}cmx"><div class="cmc-col"><div class="cmc-p" id="${s.id}cmp0"><img id="${s.id}cmi0" src="${BG(ps[0])}"></div><div class="cmc-p" id="${s.id}cmp1"><img id="${s.id}cmi1" src="${BG(ps[1])}"></div></div><div class="cmc-p" id="${s.id}cmp2"><img id="${s.id}cmi2" src="${BG(ps[2])}"></div>${cm.caption ? `<div class="cmc-cap" id="${s.id}cmc">${safe(cm.caption)}</div>` : ""}</div></div><div class="hud" id="${s.id}h"></div>`;
    js += `tl.fromTo('#${s.id}cmx',{scale:.94,opacity:0},{scale:1,opacity:1,duration:.28,ease:'power2.out'},${s.t0.toFixed(3)});`;
    [0, 1, 2].forEach((pi) => {
      const pt = Math.min(s.t1 - 0.35, s.t0 + pi * 0.34).toFixed(3);
      js += `tl.fromTo('#${s.id}cmp${pi}',{opacity:0,scale:.95},{opacity:1,scale:1,duration:.24,ease:'power2.out'},${pt});tl.fromTo('#${s.id}cmi${pi}',{scale:1.02},{scale:1.09,duration:${Math.max(0.4, +d - pi * 0.34).toFixed(3)},ease:'none'},${pt});`;
    });
    if (cm.caption) js += `tl.fromTo('#${s.id}cmc',{scale:.3,opacity:0},{scale:1,opacity:1,duration:.24,ease:'back.out(2.1)'},${Math.min(s.t1 - 0.3, s.t0 + 0.72).toFixed(3)});`;
  } else if (s.kind === "paper" && s.paper) {
    const lines = s.paper.lines || [];
    const pVar = s.paper.variant || "decree";
    const pic = s.paper.portrait;
    if (pVar === "press" && pic) {
      const mast = PRESS_MAST[plan.look] || "THE CHRONICLE";
      const hlLine = lines.find((l) => l.size === "n") || lines[0] || { text: "BREAKING DISPATCH" };
      const subs = lines.filter((l) => l !== hlLine);
      inner = `<div class="press-wrap" id="${s.id}p"><div class="press" id="${s.id}pr"><div class="press-mast">${safe(mast)}</div><div class="press-hl">${safe(hlLine.text)}</div><div class="press-body"><div class="press-pic"><img src="png/${pic}.png"></div><div class="press-col">${subs.map((l) => `<div class="press-sub">${safe(l.text)}</div>`).join("")}<div class="press-lines"></div></div></div></div></div>`;
      js += `tl.fromTo('#${s.id}pr',{scale:.82,rotation:-6,opacity:0},{scale:1,rotation:-2,opacity:1,duration:.32,ease:'back.out(1.2)'},${s.t0.toFixed(3)});tl.to('#${s.id}pr',{scale:1.04,duration:${d},ease:'none'},${s.t0.toFixed(3)});`;
      if (s.paper.stamp) js += `{const r=BORN.rubber(document.getElementById('${s.id}p'),{id:'${s.id}st',text:'${safe(s.paper.stamp.text)}',x:${VERT ? 960 : 1210},y:${VERT ? 765 : 695},size:${VERT ? 64 : 88},rot:-8});BORN.rubberIn(tl,r,${s.paper.stamp.t});}`;
    } else if (pVar === "dossier" && pic) {
      const hdr = lines.find((l) => l.size === "h")?.text || "OFFICIAL ARCHIVE RECORD";
      const nm = lines.find((l) => l.size === "n")?.text || lines[0]?.text || "CLASSIFIED";
      const rest = lines.filter((l) => l.text !== hdr && l.text !== nm);
      const sealInit = safe((plan.channelName || "B").trim().charAt(0).toUpperCase() || "B");
      const sealAt = safe(plan.channelHandle || "@archives");
      inner = `<div class="doss-wrap" id="${s.id}p"><div class="doss" id="${s.id}ds"><div class="doss-left"><div class="doss-clip"></div><div class="doss-photo"><img src="png/${pic}.png"></div></div><div class="doss-right"><div class="doss-hdr" id="${s.id}dh">${safe(hdr)}</div><div class="doss-name" id="${s.id}dn">${safe(nm)}</div>${rest.map((l, i) => `<div class="doss-row" id="${s.id}dr${i}">${safe(l.text)}</div>`).join("")}</div><div class="doss-seal"><div class="doss-wax">${sealInit}</div><div class="doss-arch">FROM THE ARCHIVES OF ${sealAt}</div></div></div></div>`;
      js += `tl.fromTo('#${s.id}ds',{scale:.88,opacity:0,y:40},{scale:1,opacity:1,y:0,duration:.36,ease:'power2.out'},${s.t0.toFixed(3)});`;
      rest.forEach((l, i) => { js += `tl.fromTo('#${s.id}dr${i}',{opacity:0,x:-18},{opacity:1,x:0,duration:.24},${Math.max(s.t0 + 0.22 + i * 0.18, l.t).toFixed(3)});`; });
      if (s.paper.stamp) {
        const stT = Math.min(s.t1 - 0.45, Math.max(s.t0 + 0.5, s.paper.stamp.t));
        js += `{const r=BORN.rubber(document.getElementById('${s.id}p'),{id:'${s.id}st',text:'${safe(s.paper.stamp.text)}',x:${VERT ? 960 : 1210},y:${VERT ? 755 : 700},size:${VERT ? 64 : 88},rot:-7});BORN.rubberIn(tl,r,${stT.toFixed(3)});}`;
        if (!VERT && s.t1 - stT >= 0.7) {
          js += `tl.to('#${s.id}p',{scale:1.15,x:-120,y:-70,duration:.42,ease:'power2.inOut'},${(stT + 0.18).toFixed(3)});`;
        }
      } else {
        js += `tl.to('#${s.id}ds',{scale:1.04,duration:${d},ease:'none'},${s.t0.toFixed(3)});`;
      }
    } else {
      const tops = { h: [92, "#2a1a10", 900], n: [210, "#8a1c10", 900], l: [64, "#5a3a22", 800], s: [58, "#5a3a22", 800] };
      const big = lines.length <= 2 ? PAPER_BIG : 1;
      const sizes = lines.map((l) => { const [full, , w] = tops[l.size] || tops.l; return Math.min(Math.round(full * big), Math.floor(PAPER_W / Math.max(0.01, textW(safe(l.text), 1, w)))); });
      const block = sizes.reduce((n, z) => n + Math.round(z * 1.35) + 24, -24) + (s.paper.stamp ? PAPER_STAMP_GAP : 0);
      let y = Math.max(60, Math.round(540 * PAPER_OPTICAL - block / 2));
      inner = `<div class="paper" id="${s.id}p">${lines.map((l, i) => { const [, col, w] = tops[l.size] || tops.l, size = sizes[i]; const el = `<div class="pl" id="${s.id}p${i}" style="top:${y}px;font:${w} ${size}px 'Alegreya Sans';color:${col}">${safe(l.text)}</div>`; y += Math.round(size * 1.35) + 24; return el; }).join("")}</div>`;
      js += lines.map((l, i) => `tl.fromTo('#${s.id}p${i}',{opacity:0,y:-20},{opacity:1,y:0,duration:.3},${(i ? l.t : Math.min(l.t, s.t0 + PAPER_LEAD)).toFixed(3)});`).join("");
      if (s.paper.stamp) js += `{const r=BORN.rubber(document.getElementById('${s.id}p'),{id:'${s.id}st',text:'${safe(s.paper.stamp.text)}',x:960,y:${Math.min(960, y + 90)},size:104,rot:-6});BORN.rubberIn(tl,r,${s.paper.stamp.t});}`;
    }
  } else if (s.kind === "polaroids" && s.polaroids) {
    const pd = s.polaroids, cards = (pd.cards || []).slice(0, 3);
    const rots = cards.length === 2 ? [-5.5, 4.5] : [-6, 1.5, 5.5];
    const cardsHtml = cards.map((cd, idx) => {
      const xSvg = cd.crossed ? `<svg viewBox="0 0 390 276" style="position:absolute;inset:0;width:100%;height:100%"><path id="${s.id}px${idx}" d="M28 24 L362 252 M362 24 L28 252" stroke="#cc1e14" stroke-width="20" stroke-linecap="round" fill="none"/></svg>` : "";
      return `<div class="pdesk-card" id="${s.id}pc${idx}"><div class="pdesk-clip"></div><div class="pdesk-img"><img src="${BG(cd.bg)}">${xSvg}</div><div class="pdesk-cap">${safe(cd.caption)}</div></div>`;
    }).join("");
    inner = `<div class="pdesk-wrap" id="${s.id}pw">${pd.title ? `<div class="pdesk-ttl">${safe(pd.title)}</div>` : ""}<div class="pdesk-row">${cardsHtml}</div></div><div class="hud" id="${s.id}h"></div>`;
    cards.forEach((cd, idx) => {
      const tIn = Math.max(s.t0 + idx * 0.34, Math.min(s.t1 - 0.55, cd.t || s.t0 + idx * 0.34));
      js += `tl.fromTo('#${s.id}pc${idx}',{opacity:0,scale:1.48,y:-70,rotation:${rots[idx] * 2.4}},{opacity:1,scale:1,y:0,rotation:${rots[idx]},duration:.3,ease:'back.out(1.6)'},${tIn.toFixed(3)});`;
      if (cd.crossed) js += `tl.fromTo('#${s.id}px${idx}',{drawSVG:'0%'},{drawSVG:'100%',duration:.26,ease:'power2.out'},${Math.min(s.t1 - 0.25, tIn + 0.32).toFixed(3)});`;
    });
    if (pd.stamp) {
      const stT = Math.min(s.t1 - 0.3, s.t0 + Math.max(0.65, cards.length * 0.34 + 0.18));
      js += `{const r=BORN.rubber(document.getElementById('${s.id}pw'),{id:'${s.id}pst',text:'${safe(pd.stamp)}',x:960,y:${VERT ? 780 : 760},size:${VERT ? 72 : 96},rot:-7});BORN.rubberIn(tl,r,${stT.toFixed(3)});}`;
    }
    js += `tl.fromTo('#${s.id}pw',{scale:1},{scale:1.04,duration:${d},ease:'none'},${s.t0.toFixed(3)});`;
  } else if (s.kind === "map" && s.map) {
    const mp = s.map, hasTo = !!mp.to;
    const [fx, fy] = VERT ? (hasTo ? [790, 670] : [960, 560]) : (hasTo ? [520, 650] : [960, 560]);
    const [tx, ty] = VERT ? [1120, 420] : [1360, 430];
    const grid = [240, 480, 720, 960, 1200, 1440, 1680].map((x) => `<line x1="${x}" y1="0" x2="${x}" y2="1080" stroke="rgba(68,46,24,.13)" stroke-width="1.5"/>`).join("") + [200, 400, 600, 800].map((y) => `<line x1="0" y1="${y}" x2="1920" y2="${y}" stroke="rgba(68,46,24,.13)" stroke-width="1.5"/>`).join("");
    const landmasses = `<path d="M-40 160 L520 120 L740 240 L690 470 L840 610 L720 890 L260 980 L-40 860 Z" fill="rgba(182,158,108,.48)" stroke="rgba(86,58,30,.55)" stroke-width="3.5"/><path d="M980 80 L1960 60 L1960 960 L1380 990 L1180 790 L1060 560 L1140 340 Z" fill="rgba(168,144,96,.44)" stroke="rgba(86,58,30,.55)" stroke-width="3.5"/><path d="M720 240 L1090 360 L1040 620 L790 780" fill="none" stroke="rgba(128,42,28,.45)" stroke-width="3" stroke-dasharray="12 10"/><g transform="translate(${VERT ? 960 : 1710} ${VERT ? 850 : 195})" opacity=".52"><circle r="50" fill="none" stroke="#4a2e16" stroke-width="3"/><path d="M0 -60 L11 -11 L60 0 L11 11 L0 60 L-11 11 L-60 0 L-11 -11 Z" fill="#4a2e16"/></g>`;
    const midX = Math.round((fx + tx) / 2), midY = Math.min(fy, ty) - 145;
    const routeSvg = hasTo
      ? `<path id="${s.id}mr" d="M${fx} ${fy} Q${midX} ${midY} ${tx} ${ty}" fill="none" stroke="#c42016" stroke-width="8.5" stroke-dasharray="22 14" stroke-linecap="round"/><circle cx="${fx}" cy="${fy}" r="13" fill="#24160d" stroke="#f6ebd2" stroke-width="4"/><circle id="${s.id}mt" cx="${tx}" cy="${ty}" r="15" fill="#c42016" stroke="#f6ebd2" stroke-width="4"/>`
      : `<circle id="${s.id}mc" cx="${fx}" cy="${fy}" r="165" fill="rgba(196,32,22,.11)" stroke="#c42016" stroke-width="7.5" stroke-dasharray="22 14"/><circle cx="${fx}" cy="${fy}" r="12" fill="#c42016"/>`;
    const pinPol = !VERT && mp.pinBg ? `<div class="mp-pol" id="${s.id}mpp" style="left:${tx}px;top:${ty - 24}px;opacity:0"><img src="${BG(mp.pinBg)}"><b>${safe(mp.to || mp.from)}</b></div>` : "";
    const calls = (mp.callouts || []).slice(0, 2);
    const callHtml = calls.map((c, idx) => `<div class="mp-call" id="${s.id}mpc${idx}" style="left:${idx === 0 ? midX - 40 : tx - 140}px;top:${idx === 0 ? midY + 55 : ty + 88}px">${safe(c.text)}</div>`).join("");
    inner = `<div class="mapc" id="${s.id}mp"><svg class="map-svg" viewBox="0 0 1920 1080">${grid}${landmasses}${routeSvg}</svg>${mp.title ? `<div class="mttl" id="${s.id}mtt"><b>${safe(mp.title)}</b>${mp.sub ? `<i>${safe(mp.sub)}</i>` : ""}</div>` : ""}<div class="mpin" id="${s.id}mp0" style="left:${fx}px;top:${fy + 48}px">${safe(mp.from)}</div>${hasTo ? `<div class="mpin" id="${s.id}mp1" style="left:${tx}px;top:${ty + 48}px">${safe(mp.to)}</div>` : ""}${pinPol}${callHtml}</div>`;
    js += `tl.fromTo('#${s.id}mp',{scale:1.02},{scale:1.1,x:${hasTo && !VERT ? -90 : 0},y:${hasTo && !VERT ? 25 : 0},duration:${d},ease:'power1.inOut'},${s.t0.toFixed(3)});tl.fromTo('#${s.id}mp0',{scale:0,opacity:0},{scale:1,opacity:1,duration:.26,ease:'back.out(2)'},${(s.t0 + 0.1).toFixed(3)});`;
    if (hasTo) {
      js += `tl.fromTo('#${s.id}mr',{drawSVG:'0%'},{drawSVG:'100%',duration:.78,ease:'power2.inOut'},${(s.t0 + 0.22).toFixed(3)});tl.fromTo('#${s.id}mp1',{scale:0,opacity:0},{scale:1,opacity:1,duration:.26,ease:'back.out(2)'},${(s.t0 + 0.86).toFixed(3)});`;
      if (!VERT && mp.pinBg) js += `tl.fromTo('#${s.id}mpp',{scale:.3,opacity:0},{scale:1,opacity:1,duration:.3,ease:'back.out(1.7)'},${(s.t0 + 0.96).toFixed(3)});`;
    } else {
      js += `tl.fromTo('#${s.id}mc',{drawSVG:'0%',scale:.8,svgOrigin:'${fx} ${fy}'},{drawSVG:'100%',scale:1,duration:.65,ease:'power2.out'},${(s.t0 + 0.2).toFixed(3)});`;
    }
    calls.forEach((c, idx) => {
      const ct = Math.min(s.t1 - 0.35, Math.max(s.t0 + 0.55 + idx * 0.42, c.t || s.t0 + 0.55 + idx * 0.42));
      js += `tl.fromTo('#${s.id}mpc${idx}',{opacity:0,scale:.35},{opacity:1,scale:1,duration:.25,ease:'back.out(2)'},${ct.toFixed(3)});`;
    });
    if (mp.stamp) js += `{const r=BORN.rubber(document.getElementById('${s.id}mp'),{id:'${s.id}mst',text:'${safe(mp.stamp)}',x:960,y:${VERT ? 740 : 790},size:${VERT ? 78 : 96},rot:-8});BORN.rubberIn(tl,r,${Math.min(s.t1 - 0.3, s.t0 + 1.05).toFixed(3)});}`;
  } else if (s.kind === "board" && s.board) {
    const bd = s.board, nodes = bd.nodes || [], n = nodes.length;
    const coords = VERT
      ? n <= 2 ? [[815, 490], [1105, 550]] : [[810, 390], [1110, 405], [815, 690], [1105, 705]]
      : n === 2 ? [[640, 520], [1280, 520]] : n === 3 ? [[480, 540], [960, 460], [1440, 540]] : [[380, 550], [770, 450], [1150, 550], [1540, 460]];
    const cardScale = VERT ? 0.78 : 1;
    const linesSvg = nodes.slice(1).map((_, idx) => {
      const [x0, y0] = coords[0], [x1, y1] = coords[idx + 1];
      return `<line id="${s.id}by${idx}" x1="${x0}" y1="${y0 - 130 * cardScale}" x2="${x1}" y2="${y1 - 130 * cardScale}" stroke="#c82318" stroke-width="6" stroke-linecap="round"/>`;
    }).join("");
    const cardsHtml = nodes.map((nd, idx) => {
      const [cx, cy] = coords[idx];
      const rot = [-4, 3, -2.5, 4][idx % 4];
      const xMark = nd.crossed ? `<svg width="242" height="230" viewBox="0 0 242 230" style="position:absolute;inset:0"><path id="${s.id}bx${idx}" d="M24 24 L218 206 M218 24 L24 206" stroke="#c81e14" stroke-width="18" stroke-linecap="round" fill="none"/></svg>` : "";
      return `<div class="bcard" id="${s.id}bc${idx}" style="left:${Math.round(cx - 135)}px;top:${Math.round(cy - 145)}px;transform:scale(${cardScale}) rotate(${rot}deg)"><div class="bpin"></div><div class="bcard-f"><img src="png/${nd.sprite}.png">${xMark}</div><div class="bcard-c">${safe(nd.label)}</div></div>`;
    }).join("");
    inner = `<div class="brdc" id="${s.id}bd">${bd.title ? `<div class="brdc-ttl">${safe(bd.title)}</div>` : ""}<svg class="byarn" viewBox="0 0 1920 1080">${linesSvg}</svg>${cardsHtml}</div>`;
    nodes.forEach((nd, idx) => {
      const tIn = Math.max(s.t0 + idx * 0.18, nd.t || s.t0).toFixed(3);
      js += `tl.fromTo('#${s.id}bc${idx}',{opacity:0,scale:${(cardScale * 0.4).toFixed(2)},y:60},{opacity:1,scale:${cardScale},y:0,duration:.3,ease:'back.out(1.6)'},${tIn});`;
      if (idx > 0) js += `tl.fromTo('#${s.id}by${idx - 1}',{drawSVG:'0%'},{drawSVG:'100%',duration:.32,ease:'power2.out'},${(parseFloat(tIn) + 0.14).toFixed(3)});`;
      if (nd.crossed) js += `tl.fromTo('#${s.id}bx${idx}',{drawSVG:'0%'},{drawSVG:'100%',duration:.25,ease:'power2.out'},${(parseFloat(tIn) + 0.38).toFixed(3)});`;
    });
    if (bd.stamp) js += `{const r=BORN.rubber(document.getElementById('${s.id}bd'),{id:'${s.id}bst',text:'${safe(bd.stamp)}',x:960,y:${VERT ? 860 : 830},size:${VERT ? 68 : 84},rot:-5});BORN.rubberIn(tl,r,${Math.min(s.t1 - 0.35, s.t0 + 0.85).toFixed(3)});}`;
  } else if (s.kind === "montage" && s.montage) {
    const m = s.montage, n = m.bgs.length, gap = 1920 / n;
    inner = `<div class="mont">${m.bgs.map((b, i) => `<div class="pol" id="${s.id}mo${i}" style="left:${Math.round(gap * i + gap / 2 - 248)}px;transform:rotate(${[-6, 3, -2, 4][i % 4]}deg)"><img src="${BG(b)}"><div class="polc">${safe(m.caps[i])}</div></div>`).join("")}</div>`;
    js += m.bgs.map((_, i) => `tl.fromTo('#${s.id}mo${i}',{y:900},{y:0,duration:.35,ease:'back.out(1.4)'},${(m.capT[i] ?? s.t0).toFixed(3)});`).join("");
  } else if (s.kind === "chapter" && s.chapter) {
    const v = ((s.chapter.variant ?? 0) % 4 + 4) % 4;
    const chRing = s.chapter.num ? `<div class="chap-ring" id="${s.id}crg">${safe(s.chapter.num)}</div>` : "";
    const chRule = v === 1 ? `<div class="chap-rule" id="${s.id}cr"></div>` : "";
    const chAt = plan.channelHandle ? `<div class="chap-at"><span class="chap-yt">▶</span><span>${safe(plan.channelHandle)}</span></div>` : "";
    const chFont = VERT ? ` style="font-size:${Math.min(124, Math.floor(540 / Math.max(0.01, textW(safe(s.chapter.title), 1, 900))))}px;max-width:560px"` : "";
    inner = `<div class="chap chap-v${v}" id="${s.id}ch"><div class="chap-vig"></div><div class="chap-inner" id="${s.id}ci">${chRing}<div class="chl" id="${s.id}cl">${safe(s.chapter.label)}</div>${chRule}<div class="cht" id="${s.id}ct"${chFont}>${safe(s.chapter.title)}</div>${chAt}</div></div>`;
    js += `${s.chapter.num ? `tl.fromTo('#${s.id}crg',{scale:.5,opacity:0},{scale:1,opacity:1,duration:.35,ease:'back.out(1.7)'},${s.t0.toFixed(3)});` : ""}tl.fromTo('#${s.id}cl',{opacity:0,y:10},{opacity:1,y:0,duration:.4,ease:'power2.out'},${(s.t0 + 0.08).toFixed(3)});${v === 1 ? `tl.fromTo('#${s.id}cr',{scaleX:0,opacity:0},{scaleX:1,opacity:1,duration:.45,ease:'power2.out'},${(s.t0 + 0.14).toFixed(3)});` : ""}tl.fromTo('#${s.id}ct',{opacity:0,scale:1.05},{opacity:1,scale:1,duration:.5,ease:'power2.out'},${(s.t0 + 0.18).toFixed(3)});tl.to('#${s.id}ch',{opacity:0,duration:.28,ease:'power1.in'},${(s.t0 + Math.max(0.6, +d - 0.28)).toFixed(3)});`;
  } else if (s.kind === "black") {
    inner = `<div class="blk"></div><div class="hud" id="${s.id}h"></div>`;
  } else if (s.kind === "panel") {
    const camCls = NATIVE_VERT ? "cam natv" : "cam";
    const imgA = `<img src="${BG(s.bg)}">`;
    const imgB = s.panelB ? `<img id="${s.id}p2" src="${BG(s.panelB)}" style="opacity:0">` : "";
    const fshd = s.foreshadow ? `<div class="fshd" id="${s.id}fs"><img src="png/${s.foreshadow}.png"></div>` : "";
    const wBlk = weatherBlock(s, +d);
    inner = `<div class="shake" id="${s.id}k"><div class="${camCls}" id="${s.id}c">${imgA}${imgB}</div>${wBlk.html}${fshd}</div><div class="ov" id="${s.id}o"></div><div class="cam txt" id="${s.id}t"></div><div class="hud" id="${s.id}h"></div>`;
    js += camJs(s) + wBlk.js;
    if (s.panelB && s.flipT !== undefined) {
      const ft = s.flipT.toFixed(3);
      js += `tl.to('#${s.id}p2',{opacity:1,duration:.12,ease:'power1.out',immediateRender:false},${ft});tl.fromTo('#${s.id}k',{scale:1},{keyframes:[{scale:1.022,duration:.08},{scale:1,duration:.18}],immediateRender:false},${ft});`;
    }
    if (s.foreshadow) {
      js += `tl.fromTo('#${s.id}fs',{opacity:0,scale:.92},{keyframes:[{opacity:.76,scale:1,duration:.42},{opacity:.68,scale:1.03,duration:.55},{opacity:0,scale:1.06,duration:.48}],ease:'sine.inOut',immediateRender:false},${(s.t0 + 0.24).toFixed(3)});`;
    }
  } else {
    const silBack = s.silhouette ? `<div style="position:absolute;inset:0;background:radial-gradient(ellipse at 50% 58%,${s.silhouette === "cool" ? "rgba(95,145,235,.42)" : "rgba(255,140,48,.52)"} 0%,rgba(8,6,12,.72) 78%)"></div>` : "";
    const silFlash = s.silhouette && s.flashAt !== undefined ? `<div id="${s.id}sf" style="position:absolute;inset:0;opacity:0;background:radial-gradient(circle at 48% 54%,#fffdf4 0%,${s.silhouette === "cool" ? "#bcd8ff" : "#ffc978"} 52%,rgba(20,24,38,.85) 100%)"></div>` : "";
    const bgImg = `<img${s.blur ? ' class="blurbg"' : ""} src="${s.blur ? BG_BLUR(s.bg) : s.bgCam && s.soft ? BG_SOFT(s.bg) : BG(s.bg)}">${s.blur ? '<div class="dim"></div>' : ""}${silBack}${silFlash}`;
    const gFilter = s.silhouette ? ` filter="url(#sil-${s.silhouette})"` : s.warm ? ' filter="url(#rim-warm)"' : s.cool || (s.dark || 0) >= 0.25 ? ' filter="url(#rim-cool)"' : "";
    const muz = s.silhouette && s.flashAt !== undefined ? `<g id="${s.id}mz" style="opacity:0"><polygon points="740,560 798,538 776,564 848,568 776,577 802,602 740,578" fill="#fffef0"/><circle cx="760" cy="569" r="44" fill="rgba(255,210,95,.75)"/></g>` : "";
    const sprites = `<svg width="1920" height="1080" viewBox="0 0 1920 1080" xmlns="http://www.w3.org/2000/svg"><g class="actors-g"${gFilter}>${s.svg}</g>${muz}${fgSvg(s.fg, s.id)}</svg>`;
    inner = `<div class="shake" id="${s.id}k">${s.bgCam ? `<div class="cam" id="${s.id}b">${bgImg}</div><div class="cam" id="${s.id}c">${sprites}</div>` : `<div class="cam" id="${s.id}c">${bgImg}${sprites}</div>`}</div><div class="ov" id="${s.id}o"></div><div class="cam txt" id="${s.id}t"></div><div class="hud" id="${s.id}h"></div>`;
    js += camJs(s);
    if (s.bgCam) js += camJs({ ...s, cam: s.bgCam }, ["b"]);
    if (s.svg && !s.blur) js += breath(s);
    if (s.fg === "fire") js += `BORN.flicker(tl,'#${s.id}fb',${s.t0},${d},{seed:'${s.id}a',base:.82,amp:.16,step:.09,speed:3.2});BORN.flicker(tl,'#${s.id}ff',${s.t0},${d},{seed:'${s.id}b',base:.8,amp:.18,step:.08,speed:4.1});`;
    if (s.silhouette && s.flashAt !== undefined) js += `tl.fromTo('#${s.id}sf',{opacity:.94},{opacity:0,duration:.28,ease:'power2.out',immediateRender:false},${s.flashAt});tl.fromTo('#${s.id}mz',{opacity:1,scale:1.25,svgOrigin:'760 569'},{opacity:0,scale:.6,duration:.16,immediateRender:false},${s.flashAt});`;
    js += s.moves;
  }
  html += `<div class="clip" id="${s.id}" data-start="${s.t0.toFixed(3)}" data-duration="${d}">${inner}</div>\n`;
  if (s.counter) js += counterJs(s);
  if (s.memory) js += memoryJs(s);
  if (s.note) js += noteJs(s);
  if (s.mark) js += markJs(s);
  if (s.subToast && !VERT) js += subToastJs(s);
  if (s.ruler) js += rulerJs(s);
  if (s.poll) js += pollJs(s);
  if (s.endCard && !plan.isShort) js += loreBookJs(s);
  if (s.kind !== "scene" && s.kind !== "panel") {
    if ((s.kind === "black" || s.kind === "comic") && s.plates?.length) js += textJs({ ...s, boxes: [], cam: [{ t: 0, s: 1, tx: 960, ty: 540, sx: 960, sy: 540 }] }, { camAt, MV, MOVES, hud: `document.getElementById('${s.id}h')` });
    continue;
  }
  const ov = `document.getElementById('${s.id}o')`, hud = `document.getElementById('${s.id}h')`;
  if (s.darkSteps) js += `{const e=document.createElement('div');e.className='bw';e.style.background='#000';${ov}.appendChild(e);tl.set(e,{opacity:${Math.min(1, s.darkSteps[0][1])}},${s.t0});${s.darkSteps.slice(1).map(([t, v]) => `tl.to(e,{opacity:${Math.min(1, v)},duration:${DRIFT.DARK_FADE},ease:'sine.inOut'},${t});`).join('')}}`;
  else if (s.dark) js += `{const e=document.createElement('div');e.className='bw';e.style.background='#000';${ov}.appendChild(e);tl.set(e,{opacity:${Math.min(1, s.dark)}},${s.t0});}`;
  if (s.cool) js += `{const g=BORN.glow(${ov},'${s.id}cg',960,520,380,'120,150,230',.45);BORN.fadeIn(tl,g,${s.t0 + 0.2},.6);}`;
  if (s.warm) js += `{const g=BORN.glow(${ov},'${s.id}wg',960,600,560,'255,180,100',.5);BORN.fadeIn(tl,g,${s.t0},.6);}`;
  if (s.roll) {
    js += `tl.fromTo('#${s.id}k',{rotation:0,scale:1},{rotation:${s.roll.deg},scale:${cover(s.roll.deg).toFixed(3)},duration:${s.roll.dur.toFixed(3)},ease:'sine.inOut',transformOrigin:'50% 50%'},${s.roll.t});`;
  }
  if (s.bar) js += bar(s);
  js += textJs(s, { camAt, MV, MOVES, hud });
  js += iconJs(s);
  for (const [k, t] of s.outs || []) js += `{const e=document.getElementById('${s.id}${k}');if(e)tl.to(e,{opacity:0,duration:${VISIT.OUT}},${(t - VISIT.OUT).toFixed(3)});}`;
  for (const x of [...(s.tags || []), ...(s.labels || []), ...(s.plates || [])]) TEXTEV.push({ id: s.id, t: x[3], end: s.labelOut && (s.labels || []).includes(x) ? s.labelOut : s.t1 });
  for (const x of s.bubbles || []) TEXTEV.push({ id: s.id, t: x[2], end: s.t1 });
  if (s.glowAt) js += `{const g=BORN.glow(${ov},'${s.id}gl',${s.glowAt.x},${s.glowAt.y},${s.glowAt.r},'${s.glowAt.color}',.5);BORN.fadeIn(tl,g,${s.glowAt.t},.6);}`;
  if (s.focusOn) {
    const fb = (s.boxes || []).find((b) => b.n === s.focusOn.sprite && b.fb)?.fb;
    if (fb) {
      const c = camAt(s, s.focusOn.t), fx = c.x + c.s * ((fb.l + fb.r) / 2), fy = c.y + c.s * ((fb.t + fb.b) / 2);
      js += `{const f=BORN.focus(${ov},'${s.id}fo',${Math.round(fx)},${Math.round(fy)},${Math.round(150 * c.s)},${Math.round(560 * c.s)},.6);BORN.fadeIn(tl,f,${s.focusOn.t},.6);tl.to(f,{opacity:0,duration:.8},${s.focusOn.out});const g=BORN.glow(${ov},'${s.id}rim',${Math.round(fx)},${Math.round(fy)},${Math.round(200 * c.s)},'255,190,110',.35);BORN.fadeIn(tl,g,${s.focusOn.t},.6);tl.to(g,{opacity:0,duration:.8},${s.focusOn.out});}`;
    }
  }
  if (s.contextPill) js += `{BORN.pill(${hud},{id:'${s.id}pl',text:'${s.contextPill}'});}`;
  else if (s.series) js += `{const e=BORN.series(${hud},{id:'${s.id}sr',text:'${s.series}'});BORN.fadeIn(tl,e,${s.t0.toFixed(3)},.35,1);BORN.fadeOut(tl,e,${Math.min(s.t1 - 0.35, s.t0 + 2.5).toFixed(3)},.45);}`;
  if (s.focusAt) js += `{const f=BORN.focus(${ov},'${s.id}fo',${s.focusAt[0]},${s.focusAt[1]},150,560,.75);BORN.fadeIn(tl,f,${s.focusAt[2]},.6);}`;
  if (s.impact) js += impactJs(s, ov);
  if (s.accent?.kind === "spot") js += `{const e=document.createElement('div');e.className='spot';${ov}.appendChild(e);tl.fromTo(e,{opacity:0},{opacity:1,duration:.4,immediateRender:false},${s.accent.t.toFixed(3)});tl.to(e,{opacity:0,duration:.6},${Math.min(s.t1 - 0.6, s.accent.t + 1.8).toFixed(3)});}`;
  if (s.flashAt !== undefined && !s.silhouette) js += `{const e=document.createElement('div');e.className='bw';${ov}.appendChild(e);tl.fromTo(e,{opacity:0.55},{opacity:0,duration:0.4,immediateRender:false},${s.flashAt});}`;
  if (s.smoke) js += `{const e=document.createElement('div');e.className='haze';${ov}.appendChild(e);tl.fromTo(e,{x:-200,opacity:0},{x:200,opacity:.45,duration:${(s.t1 - s.t0).toFixed(2)},ease:'none'},${s.t0});}`;
  if (s.endCard && VERT && plan.isShort) TEXTEV.push({ id: s.id, t: s.endCard.t, end: s.t1 });
  if (s.endCard && VERT && plan.isShort) js += `{const e=BORN.plate(${hud},{id:'${s.id}end',text:'${up(s.endCard.text)}',sub:'${up(s.endCard.sub)}',x:960,y:${END_Y.VERT},size:44,rot:-2});BORN.plateIn(tl,e,${s.endCard.t});}`;
}
let subHtml = "", subJs = "";
if (plan.subtitles !== false && Array.isArray(plan.words)) {
  const maxW = VERT ? 6 : 10, maxC = VERT ? 34 : 58;
  const hideWins = [
    ...shots.filter((s) => s.kind === "chapter" || s.kind === "paper" || s.kind === "rew" || s.kind === "tv" || s.kind === "records" || s.kind === "polaroids" || s.kind === "board" || s.kind === "map" || s.kind === "montage").map((s) => [s.t0, s.t1]),
    ...(!plan.isShort ? shots.filter((s) => s.endCard).map((s) => [(s.endCard.t || s.t0) - s.t0 <= 0.65 ? s.t0 : s.endCard.t, s.t1]) : []),
  ];
  const rawChunks = [];
  for (const lw of plan.words) {
    if (!Array.isArray(lw)) continue;
    let buf = [], len = 0;
    const flush = () => {
      if (!buf.length) return;
      rawChunks.push({ t0: buf[0][0], t1: Math.max(buf[0][0] + 0.24, buf[buf.length - 1][1]), text: buf.map((x) => x[2]).join(" ") });
      buf = [];
      len = 0;
    };
    for (const w of lw) {
      if (!Array.isArray(w) || !w[2]) continue;
      const tok = String(w[2]).trim();
      if (!tok) continue;
      if (buf.length && (buf.length >= maxW || (len + 1 + tok.length > maxC && buf.length >= 2))) flush();
      buf.push([+w[0] || 0, +w[1] || 0, tok]);
      len += (len ? 1 : 0) + tok.length;
      if (/[.!?;:—–]$/.test(tok) || (/,$/ .test(tok) && buf.length >= 4)) flush();
    }
    flush();
  }
  const cleanChunks = [];
  for (let i = 0; i < rawChunks.length; i++) {
    let { t0, t1, text } = rawChunks[i];
    if (i + 1 < rawChunks.length && t1 > rawChunks[i + 1].t0 - 0.03) t1 = rawChunks[i + 1].t0 - 0.03;
    const mid = (t0 + t1) / 2;
    if (hideWins.some(([hs, he]) => mid >= hs && mid <= he)) continue;
    for (const [hs, he] of hideWins) {
      if (t0 < hs && t1 > hs) t1 = hs - 0.03;
      else if (t0 < he && t1 > he) t0 = he + 0.03;
    }
    if (t1 - t0 >= 0.18) cleanChunks.push({ t0: r3(t0), t1: r3(Math.min(TOTAL, t1)), text });
  }
  if (cleanChunks.length) {
    subHtml = `<div class="bsub-layer" id="bsubs">${cleanChunks.map((c, i) => `<div class="bsub" id="bsub${i}">${safe(c.text)}</div>`).join("")}</div>`;
    subJs = cleanChunks.map((c, i) => `tl.set('#bsub${i}',{opacity:1},${c.t0.toFixed(3)});tl.set('#bsub${i}',{opacity:0},${c.t1.toFixed(3)});`).join("");
  }
}
const css = fs.readFileSync(path.join(KIT, "born_style.css"), "utf8");
const scripts = ["gsap.min.js", "DrawSVGPlugin.min.js", "MorphSVGPlugin.min.js", "MotionPathPlugin.min.js", "SplitText.min.js", "CustomEase.min.js", "CustomWiggle.min.js", "noise.min.js", "kit.js"].map((f) => `<script src="${f}"></script>`).join("");
const fxDef = FX[LOOK.fx];
const rnd = ((seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647))(97);
const pick = ([a, b]) => a + (b - a) * rnd();
const fxItems = fxDef ? Array.from({ length: fxDef.n }, (_, i) => ({ i, x: pick([0, 1920]), y: pick([0, 1080]), size: pick(fxDef.size), dx: pick(fxDef.dx), dy: pick(fxDef.dy), dur: pick(fxDef.dur), delay: pick([0, 6]) })) : [];
const amb = AMB[LOOK.amb];
const ambHtml = amb ? `<div class="amb ${amb.cls}" id="amb"></div>` : "";
const ambJs = amb ? `tl.fromTo('#amb',{opacity:${amb.from}},{keyframes:[${Array.from({ length: amb.keys }, () => `{opacity:${(amb.from + (amb.to - amb.from) * rnd()).toFixed(3)},duration:${amb.step}}`).join(",")}],ease:'none',repeat:${Math.max(0, Math.floor(TOTAL / (amb.keys * amb.step)))}},0);` : "";
const fxHtml = fxDef ? `<div class="fx">${fxItems.map((p) => `<i id="fx${p.i}" style="left:${p.x.toFixed(0)}px;top:${p.y.toFixed(0)}px;width:${p.size.toFixed(1)}px;height:${(fxDef.petal ? p.size * 0.62 : fxDef.fog ? p.size * 0.32 : p.size).toFixed(1)}px;background:${fxDef.color};border-radius:${fxDef.petal ? "60% 0" : "50%"}${fxDef.blur ? `;filter:blur(${fxDef.blur}px)` : ""}"></i>`).join("")}</div>` : "";
const fxJs = fxItems.map((p) => `tl.fromTo('#fx${p.i}',{x:0,y:0,opacity:0,rotation:0},{keyframes:[{opacity:1,duration:${(p.dur * 0.2).toFixed(2)}},{opacity:1,duration:${(p.dur * 0.6).toFixed(2)}},{opacity:0,duration:${(p.dur * 0.2).toFixed(2)}}],x:${p.dx.toFixed(0)},y:${p.dy.toFixed(0)},rotation:${fxDef.petal ? 220 : 0},ease:'none',repeat:${Math.max(0, Math.floor((TOTAL - p.delay) / p.dur) - 1)}},${p.delay.toFixed(2)});`).join("");
const wmHtml = !VERT && plan.channelHandle ? `<div class="ch-wm" id="chwm">${safe(plan.channelHandle)}</div>` : "";
const wmJs =
  !VERT && plan.channelHandle
    ? shots
        .filter((s) => s.kind === "chapter" || s.kind === "rew" || (s.endCard && !plan.isShort))
        .map((s) => {
          const tHide = s.endCard && (s.endCard.t || s.t0) - s.t0 > 0.65 ? s.endCard.t : s.t0;
          return `tl.set('#chwm',{opacity:0},${tHide.toFixed(3)});${s.t1 < TOTAL - 0.05 ? `tl.set('#chwm',{opacity:1},${s.t1.toFixed(3)});` : ""}`;
        })
        .join("")
    : "";
const out = `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="fonts/fonts.css"><style>${css}${VERT ? VERT_CSS : ""}</style></head><body>${spriteDefs()}<svg width="0" height="0" style="position:absolute;pointer-events:none">${DEFS}</svg><div id="root" class="${[LOOK.grade && `grade-${LOOK.grade}`, LOOK.art && "art-anime"].filter(Boolean).join(" ")}" data-composition-id="root" data-width="${OUT_W}" data-height="${OUT_H}" data-start="0" data-duration="${TOTAL}">\n${VERT ? `<div id="stage">${html}${fxHtml}</div>` : html + fxHtml}${ambHtml}<div class="grain"></div><div class="vig"></div>${wmHtml}${subHtml}${VERT && fs.existsSync(path.join(jobDir, "ov.png")) ? '<img id="ovl" src="ov.png">' : ""}${VERT && fs.existsSync(path.join(jobDir, "ovt.png")) ? '<img id="ovt" src="ovt.png">' : ""}<audio id="vo" src="voice.wav" data-start="0" data-duration="${TOTAL}" data-volume="1"></audio></div>${scripts}<script>document.head.insertAdjacentHTML('beforeend','<style>'+BORN_CSS+'</style>');BORN.CAM_BOUNDS=${JSON.stringify(CAM_BOUNDS)};${VERT ? `BORN.TAG_AT=${JSON.stringify(TAG_AT)};` : ""}const tl=gsap.timeline({paused:true});${fxJs}${ambJs}${wmJs}${VERT ? `if(document.getElementById('ovt'))tl.to('#ovt',{opacity:0,duration:.4},${OVT_OUT});` : ""}\n${js}${subJs}\ntl.to({},{duration:${TOTAL}},0);window.__timelines={root:tl};</script></body></html>`;
fs.mkdirSync(path.join(jobDir, "png"), { recursive: true });
fs.writeFileSync(path.join(jobDir, "index.html"), out);
for (const n of new Set([...pngUsed(), ...ICON_PNG])) {
  if (!n || !process.env.BORN_ASSETS) continue;
  const src = path.join(process.env.BORN_ASSETS, "png", `${n}.png`), dst = path.join(jobDir, "png", `${n}.png`);
  if (!fs.existsSync(src)) continue;
  if (GRADE) ff(["-i", src, "-vf", GRADE, "-pix_fmt", "rgba", dst]);
  else fs.copyFileSync(src, dst);
}
fs.writeFileSync(path.join(jobDir, "texts.json"), JSON.stringify(TEXTEV));
fs.writeFileSync(path.join(jobDir, "shots.json"), JSON.stringify(shots.map((s) => ({ id: s.id, t0: s.t0, t1: s.t1, kind: s.kind, waist: !!s.waist, fg: s.fg || null, silhouette: s.silhouette || null, endCard: !!(s.endCard && !plan.isShort) }))));
fs.writeFileSync(path.join(jobDir, "faces_all.json"), JSON.stringify(FACEMAP()));
fs.writeFileSync(path.join(jobDir, "layout_report.json"), JSON.stringify(planShots.report || []));
fs.writeFileSync(path.join(jobDir, "cast.json"), JSON.stringify(CAST));
console.log(JSON.stringify({ shots: shots.length, bytes: out.length, png: pngUsed().length, warns }));
