import { faceBox, meta } from "./sprites.mjs";
import { camState } from "./layout.mjs";

import { NATIVE_VERT, VERT, VERT_S, VIEW } from "./vert.mjs";
import { lookOf } from "./looks.mjs";
const RULE = {
  shoreGap: 60,
  skyW: 480,
  skyX: { l: 340, cl: 620, c: 960, cr: 1380, r: 1620 },
  skyY: { l: 80, cl: 110, c: 95, cr: 120, r: 85 },
  skyMove: 240,
  hookMax: 2.0,
  storyMax: 4.0,
  hookStep: 1.2,
  storyStep: 2.4,
  minShot: 0.5,
  push: 0.015,
  hookPush: 0.03,
  drift: 0.04,
  close: 1.85,
  medium: 1.4,
  closeSx: 768,
  closeSy: 560,
  darkMax: 0.45,
  focusHold: 2.4,
  slots: { l: 520, cl: 760, c: 960, cr: 1160, r: 1400 },
  backMax: 980,
  lieAspect: 1.25,
  personM: 1.75,
  eyeM: 1.6,
  nearMin: 0.6,
  nearPull: 0.5,
  lieBedFill: 0.95,
  lyingText: /\b(?:lying|lies|asleep|sleeping|bedridden|dying in)\b/i,
  bedInSprite: /\b(?:bed|cot|mattress)\b/i,
  ownBedDrop: 0.45,
  lieDrop: 0.2,
  sitText: /\b(?:sit|sits|sitting|seated)\b/i,
  lieFit: 0.95,
  capFit: 1.05,
  bodyM: 1.75,
  rideM: 2.6,
  seatTop: 0.42,
  bedTop: 0.3,
  endLead: 0.4,
  bustFace: 0.33,
  cutGap: 8,
  couple: 20,
  railFit: 0.7,
  coupleSteps: 80,
  coupleStep: 10,
  coupleOverlap: 0.15,
  waterPad: 12,
  eyeShare: 0.92,
  minDepth: 0.05,
  builtKinds: new Set(["structure", "building"]),
  bgDupKinds: new Set(["prop", "weapon", "vehicle", "animal"]),
  bustTextDx: 380,
  bustTextLead: 0.3,
  railRe: /locomotive|train|boxcar|railcar|railroad|caboose|freight_car|tender/i,
  boatRe: /steamship|steamer|liner|ship|ferry|rowboat|canoe|raft|skiff|boat/i,
  textLead: 0.8,
  lieRoom: 1.1,
  lieOn: /bed|cot|couch|sofa|bench/i,
  furniture: /bed|chair|bench|sofa|stool|couch|cot/i,
  furnitureEnd: /(bed|chair|bench|sofa|stool|couch|cot)$/i,
  seatKinds: { bed: "bed", cot: "bed", chair: "chair", stool: "chair", bench: "bench", sofa: "sofa", couch: "sofa" },
  plainWords: new Set(["wild", "west", "western", "old", "young", "adult", "man", "woman", "with", "and", "the", "wooden", "black", "white", "brown", "small", "large", "big", "standing", "stand", "idle", "walk", "walking", "run", "running", "side", "view", "full", "body", "plated", "rolled", "untouched"]),
  insertH: 440,
  insertMany: 2,
  itemKinds: new Set(["prop", "weapon"]),
  insertTwo: 0.8,
  insertTwoW: 1300,
  insertGap: 80,
  tailGap: 30,
  frontPull: 1.2,
  rewFrames: 4,
  insertMaxUses: 2,
  insertCallbackGap: 20,
  heroVisible: 0.7,
  overlapMax: 0.2,
  aimGapM: 3,
  crowdMax: 5,
  crowdStep: 0.9,
  cloneMax: 2,
  insertW: 900,
  pullRate: 0.025,
  holdRate: 0.004,
  pan: 0.012,
  nativeMax: 1.15,
  groupRe: /pallbearers|irregulars|group|column|squad|troop|testudo|family|crowd|riders|_men_/i,
  personMin: 0.34,
  personMax: 0.6,
  vehicleMax: 1.6,
  vehicleFrame: 0.42,
  vehicleWidth: 0.55,
  vehicleWithPeople: 1.3,
  maxUp: 1.25,
  insertUp: 1.6,
  wideFill: 0.55,
  wideMax: 1.5,
  wideFollow: 1,
  labelZoom: 1.2,
  softRoll: 1.5,
  clearShare: 0.2,
  clearPad: 30,
  clearStep: 1.1,
  edgePad: 120,
  leapRe: /jump|leap|falling|plunge/i,
  leapOut: 260,
  insertCY: 540,
  lineup: { 1: [960], 2: [720, 1200], 3: [620, 960, 1300], 4: [520, 810, 1110, 1400] },
  animalMax: 1.15,
  animalMin: 0.3,
  propMax: 0.6,
  propMin: 0.2,
  propTableMin: 0.11,
  propTableMax: 0.24,
  longAspect: 2,
  propLongMax: 0.75,
  adultM: 1.6,
  childMin: 0.45,
  headTopMax: 0.4,
  twoXs: [600, 1320, 960],
  bustMax: 3,
  bustH: 780,
  twoScale: 0.92,
  bustS: 1.05,
  bustClose: 1.25,
  bustCloseNative: 2.4,
  bustCloseMin: 1.1,
  bustCloseY: 470,
  bustSink: 0.12,
  panY: 0.0015,
  bustNativeMax: 2.1,
  motionCycle: ["push", "push", "pull", "push", "hold"],
  babyRe: /_baby$/,
  babyH: 560,
  babySink: -0.22,
  icons: [[/\bGUNS?\b|PISTOL|REVOLVER/i, /revolver|colt/], [/\bHORSES?\b/i, /saddled.*horse_standing/], [/PRICE|REWARD|WANTED|BOUNTY/i, /wanted_poster/]],
  bustPlateY: 140,
  vertPlateY: 330,
  vertInsertW: 540,
  vertBust: 0.8,
};
const CAM0 = { push: RULE.push, hookPush: RULE.hookPush, pullRate: RULE.pullRate, pan: RULE.pan };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const r3 = (v) => Math.round(v * 1000) / 1000;
const TURNS = new Set(["person", "animal", "vehicle"]);

const POSE = { ride: /ride|riding|horse|mounted|gallop/i, low: /sit|kneel|crouch|squat/i, seat: /sit|seated|cross_?leg/i, seatK: 0.78, lowK: 0.75 };
const poseOf = (n) => (n.includes("__") ? n.split("__").pop() : n.slice(charId(n).length));
const poseHeight = (n, base) => {
  if (isRide(n) && !n.includes("__")) return base * 1.35;
  if (isLow(n)) return base * (postureOf(n) === "sit" ? POSE.seatK : POSE.lowK);
  return base;
};
const BACK = new Set(["building", "structure", "nature"]);
const railY = (A, x) => A.rails[1] + ((A.rails[3] - A.rails[1]) * (x - A.rails[0])) / Math.max(1, A.rails[2] - A.rails[0]);
const lerp3 = (v, x) => (x <= 320 ? v[0] : x <= 960 ? v[0] + ((v[1] - v[0]) * (x - 320)) / 640 : x <= 1600 ? v[1] + ((v[2] - v[1]) * (x - 960)) / 640 : v[2]);
const anchorsOf = (plan, bg) => {
  const a = plan.bgAnn?.[bg];
  const g = plan.ground[bg] ?? 860;
  return {
    groundAt: (x) => (a ? lerp3(a.ground, x) : g),
    personAt: (x) => (a ? lerp3(a.person, x) : plan.pxPerM * 1.75),
    spots: a ? a.spots.filter((s) => !a.water || s[1] > a.water + RULE.shoreGap).map((s) => ({ x: s[0], y: s[1], h: s[2] })) : [],
    walls: a?.walls || [],
    table: a?.table || null,
    free: a?.free || [],
    seats: a?.seats || [],
    rails: a?.rails ? (a.rails.length >= 4 ? a.rails : [a.rails[0], a.rails[2], a.rails[1], a.rails[2]]) : null,
    water: a?.water ?? null,
    boats: a?.boats || null,
    depth: a && Number.isFinite(a.horizon) ? { k: RULE.personM / RULE.eyeM, hz: a.horizon } : a ? depthOf([...a.ground.map((g, i) => [g, a.person[i]]), ...a.spots.map((p) => [p[1], p[2]])]) || { k: 1 / RULE.eyeShare, hz: a.ground[1] - RULE.eyeShare * a.person[1] } : { k: 1 / RULE.eyeShare, hz: g - RULE.eyeShare * plan.pxPerM * 1.75 },
  };
};
const depthOf = (pts) => {
  const n = pts.length, my = pts.reduce((t, p) => t + p[0], 0) / n, mh = pts.reduce((t, p) => t + p[1], 0) / n;
  const vy = pts.reduce((t, p) => t + (p[0] - my) ** 2, 0);
  if (vy < 400) return null;
  const k = pts.reduce((t, p) => t + (p[0] - my) * (p[1] - mh), 0) / vy;
  if (k < 0.15) return null;
  return { k, hz: my - mh / k };
};
// Sprite facts written by the app (char = cast id for one age, person = the person across ages, posture).
// Names are only a fallback for hand plans; regexes never run on a character's name (Sitting Bull is not seated).
let SPR = {};
const charId = (n) => (n.includes("__") ? null : SPR[n]?.char && n.startsWith(SPR[n].char) ? SPR[n].char : n.split("_").slice(0, 2).join("_"));
const postureOf = (n) => {
  const s = SPR[n], q = poseOf(n), is = s?.ann?.is || "";
  if (s?.ann?.posture) return s.ann.posture;
  if (s?.posture) return s.posture;
  if (POSE.ride.test(`${q} ${is}`)) return "ride";
  if (n.includes("__")) return RULE.sitText.test(`${q.replace(/_/g, " ")} ${is}`) ? "sit" : "stand";
  return POSE.seat.test(q) ? "sit" : POSE.low.test(q) ? "kneel" : "stand";
};
const isLow = (n) => !n.includes("__") && (postureOf(n) === "sit" || postureOf(n) === "kneel");
const isRide = (n) => postureOf(n) === "ride";
const nameWords = (n) => ` ${n.toLowerCase().replace(/[^a-z0-9]+/g, " ")} `;
const AGE_WORD = /^(?:\d+|baby|infant|child|kid|boy|girl|teen|teenager|young|youth|adult|prime|iconic|captive|prisoner|scarred|masked|veteran|late|early|old|elder|aged|middle)$/;
const personOf = (n) => {
  if (SPR[n]?.person) return SPR[n].person;
  const id = charId(n);
  if (!id) return n;
  const [first, second] = id.split("_");
  return second !== undefined && AGE_WORD.test(second) ? first : id;
};
const refFaces = (plan) => {
  const by = {};
  for (const [n, s] of Object.entries(plan.sprites)) {
    const id = charId(n), f = s.ann?.face;
    if (!id || s.kind !== "person" || !f || (s.ann.aspect ?? 1) >= 0.8 || isLow(n) || isRide(n)) continue;
    (by[id] = by[id] || []).push(f.b - f.t);
  }
  return Object.fromEntries(Object.entries(by).map(([id, v]) => [id, v.sort((a, b) => a - b)[Math.floor(v.length / 2)]]));
};
const personHeight = (plan, refs, n, base, pxm) => {
  const s = plan.sprites[n], id = charId(n), f = s?.ann?.face, ref = id && refs[id];
  const m = meta(n), aspect = m.w / m.h, ride = isRide(n);
  const len = id || ride || aspect <= RULE.lieAspect ? base : RULE.bodyM * pxm;
  if (RULE.groupRe.test(n)) return base;
  if (aspect > RULE.lieAspect && !ride) return (len * RULE.lieFit) / aspect;
  const h = ref && f && f.b - f.t > 0.02 && !ride && !isLow(n) ? clamp((base * ref) / (f.b - f.t), base * 0.3, base * 1.8) : ride ? base * RULE.rideM / 1.75 : poseHeight(n, base);
  const cap = ride && id ? RULE.rideM * pxm : len * RULE.capFit;
  return Math.min(h, cap / Math.max(1, aspect));
};
const readableHeight = (kind, n, h, per, place) => {
  const m = meta(n), aspect = m.w / m.h, lying = aspect > RULE.lieAspect && !RULE.groupRe.test(n);
  const isTallFurn = /(?:flag_pole|flagpole|sacred_pole|banner|filing_cabinet|cabinet|wardrobe|bookshelf)/i.test(n);
  const isDeskFurn = /(?:map_table|office_desk|writing_desk|study_desk|wooden_chair|armchair|throne)/i.test(n);
  const largeFurn = (kind === "prop" || kind === "furniture") && (isTallFurn || isDeskFurn || (place !== "table" && (SPR[n]?.heightM ?? 0) >= 0.75));
  const smallProp = kind === "prop" && !largeFurn && (place === "table" || (SPR[n]?.heightM ?? 1) <= 0.36);
  let out = h;
  if (kind === "person" && !lying) out = clamp(h, 1080 * RULE.personMin * (isLow(n) ? (postureOf(n) === "sit" ? POSE.seatK : POSE.lowK) : 1), 1080 * RULE.personMax);
  else if (kind === "vehicle" || kind === "ship" || kind === "aircraft") out = Math.min(h, per * RULE.vehicleMax, 1080 * RULE.vehicleFrame, (1920 * RULE.vehicleWidth) / aspect);
  else if (kind === "animal") out = clamp(h, per * RULE.animalMin, per * RULE.animalMax);
  else if (smallProp) out = clamp(h, per * RULE.propTableMin, per * RULE.propTableMax);
  else if (largeFurn) out = clamp(h, per * (isTallFurn ? 0.68 : 0.48), per * 1.45);
  else if ((kind === "prop" || kind === "weapon") && aspect > RULE.longAspect) out = clamp(h * aspect, per * RULE.propMin, per * RULE.propLongMax) / aspect; // long thin things: limits on the length
  else if (kind === "prop" || kind === "furniture") out = clamp(h, per * RULE.propMin, per * RULE.propMax);
  const nativeCap = largeFurn ? 1.85 : kind === "person" ? 1.55 : RULE.nativeMax;
  return Math.min(out, m.h * nativeCap);
};
const standing = (a) => {
  const m = meta(a.sprite);
  return a.kind === "person" && !a.back && a.onGround && m.w / m.h <= RULE.lieAspect && !isRide(a.sprite) && !isLow(a.sprite) && !RULE.groupRe.test(a.sprite) && !RULE.babyRe.test(a.sprite);
};
const matchPeople = (plan, main) => {
  const people = main.filter((a) => a && standing(a));
  if (people.length < 2) return;
  const top = (a) => clamp(plan.sprites[a.sprite]?.ann?.face?.t ?? 0, 0, RULE.headTopMax);
  const age = (a) => (a.hm < RULE.adultM ? clamp(a.hm / 1.75, RULE.childMin, 1) : 1);
  const ratio = people.map((a) => (a.h * (1 - top(a))) / (age(a) * a.pxm)).sort((u, v) => u - v);
  const want = ratio[Math.floor(ratio.length / 2)];
  for (const a of people) {
    const h = Math.min((want * age(a) * a.pxm) / (1 - top(a)), meta(a.sprite).h * RULE.nativeMax);
    a.y += a.pad * (h - a.h);
    a.h = h;
  }
};
const compose = (plan, main, crowds, A) => {
  const people = main.filter((a) => a && standing(a) && a.place !== "near");
  const groups = main.filter((a) => a && a.kind === "person" && !a.back && a.onGround && a.place !== "near" && RULE.groupRe.test(a.sprite));
  const tallest = Math.max(0, ...people.map((a) => a.h), ...groups.map((a) => a.h), ...crowds.filter((c) => c.kind === "person").map((c) => c.h));
  if (tallest)
    for (const a of main)
      if (a && (a.kind === "vehicle" || a.kind === "ship" || a.kind === "aircraft") && a.h > tallest * RULE.vehicleWithPeople) {
        const h = tallest * RULE.vehicleWithPeople;
        a.fit = h / a.h;
        a.y += a.pad * (h - a.h);
        a.h = h;
      }
  const vehicles = main.filter((a) => a && (a.kind === "vehicle" || a.kind === "ship" || a.kind === "aircraft") && a.place !== "sky");
  const span = (o) => {
    const w = (meta(o.sprite).w / meta(o.sprite).h) * o.h, ax = o.anchorX ?? 0.5;
    return [o.x - w * ax, o.x + w * (1 - ax)];
  };
  const walkers = [...people, ...crowds.filter((c) => c.kind === "person")];
  const blocks = vehicles.map(span).sort((u, v) => u[0] - v[0]).reduce((out, [l, r]) => {
    const last = out[out.length - 1];
    if (last && l <= last[1]) last[1] = Math.max(last[1], r);
    else out.push([l, r]);
    return out;
  }, []);
  for (const [l, r] of blocks) {
    const hit = walkers.filter((o) => {
      const [a, b] = span(o);
      return Math.min(b, r) - Math.max(a, l) > (b - a) * RULE.clearShare;
    });
    if (!hit.length) continue;
    const need = hit.reduce((n, o) => n + (span(o)[1] - span(o)[0]) * RULE.clearStep, 0) + RULE.clearPad;
    const roomL = l - RULE.edgePad, roomR = 1920 - RULE.edgePad - r;
    const toLeft = roomL >= need || (roomR < need && roomL > roomR);
    let at = toLeft ? l - RULE.clearPad : r + RULE.clearPad;
    for (const o of hit.sort((u, w) => (toLeft ? w.x - u.x : u.x - w.x))) {
      const w = (span(o)[1] - span(o)[0]) * RULE.clearStep;
      o.x = clamp(at + (toLeft ? -w / 2 : w / 2), RULE.edgePad, 1920 - RULE.edgePad);
      o.y = A.groundAt(o.x) + (o.pad || 0) * o.h;
      at += toLeft ? -w : w;
    }
  }
  const slots = RULE.lineup[people.length];
  if (!slots || main.some((a) => a && !a.back && !people.includes(a) && a.kind !== "prop" && a.place !== "sky" && a.place !== "wall")) return;
  const xs = A.spots.map((p) => p.x), lo = xs.length > 1 ? Math.min(...xs) : 0, hi = xs.length > 1 ? Math.max(...xs) : 1920, s0 = slots[0], s1 = slots[slots.length - 1];
  const fit = (x) => (s1 - s0 > hi - lo ? lo + ((x - s0) / Math.max(1, s1 - s0)) * (hi - lo) : clamp(x + clamp(0, lo - s0, hi - s1), lo, hi));
  [...people].sort((u, v) => u.x - v.x).forEach((a, k) => {
    a.x = xs.length > 1 ? (RULE.leapRe.test(a.sprite) ? Math.min(1920 - RULE.edgePad, hi + RULE.leapOut) : fit(slots[k])) : slots[k];
    a.y = A.groundAt(a.x) + a.pad * a.h;
  });
};
const poseWords = (n) => {
  const id = charId(n), rest = id ? n.slice(id.length) : n.split("__").pop();
  return rest.toLowerCase().split(/[_\s]+/).filter((w) => w.length >= 3 && !RULE.plainWords.has(w));
};
const sameWord = (a, b) => a.some((w) => b.some((v) => v === w || (w.length >= 4 && v.endsWith(w)) || (v.length >= 4 && w.endsWith(v))));
const WEAPON = /aim|shoot|firing|fire_|bow|rifle|musket|revolver|pistol|gun|spear_thrust|archer|sniper/i;
const CHILD = / (?:child|children|boy|girl|kid|kids|baby|toddler|teen)s? /i;
const boxOf = (a) => {
  const m = meta(a.sprite), w = (m.w / m.h) * a.h, l = a.x - w * (a.anchorX ?? 0.5);
  return { l, r: l + w, t: a.y - a.h, b: a.y, w, h: a.h };
};
const overlapShare = (p, q) => {
  const ix = Math.max(0, Math.min(p.r, q.r) - Math.max(p.l, q.l)), iy = Math.max(0, Math.min(p.b, q.b) - Math.max(p.t, q.t));
  return (ix * iy) / Math.max(1, Math.min(p.w * p.h, q.w * q.h));
};
const rankOf = (a, subject) => (a.cast === subject && !a.crowd ? 0 : a.crowd ? 5 : a.kind === "person" ? 1 : a.kind === "animal" ? 2 : a.kind === "vehicle" ? 3 : 4);
const gateLayout = (list, A, subject, plan, report, id) => {
  const solid = (a) => !a.back && a.place !== "wall" && !a.seated && !["structure", "building", "nature"].includes(a.kind);
  const pxmAt = (a) => a.pxm ?? A.personAt(a.x) / 1.75;
  const fits = (a, keep) => keep.every((o) => o === a || !solid(o) || overlapShare(boxOf(a), boxOf(o)) <= RULE.overlapMax);
  const place = (a, x) => {
    a.x = clamp(x, 40 + boxOf(a).w / 2, 1880 - boxOf(a).w / 2);
    if (a.onGround !== false && !a.seated) a.y = A.groundAt(a.x) + (a.pad || 0) * a.h;
  };
  let keep = [...list];
  for (const a of keep) if (a.crowd) place(a, a.x);
  for (const a of keep.filter((o) => o.kind === "person" && (plan.sprites[o.sprite]?.ann?.aims === true || WEAPON.test(o.sprite)) && o.dir && !o.crowd)) {
    const sgn = a.dir === "l" ? -1 : 1;
    const target = keep.filter((o) => o !== a && solid(o) && (o.kind === "person" || o.kind === "animal") && Math.sign(o.x - a.x) === sgn).sort((u, v) => Math.abs(u.x - a.x) - Math.abs(v.x - a.x))[0];
    if (!target) continue;
    if (CHILD.test(nameWords(target.sprite)) || (plan.sprites[target.sprite]?.heightM ?? 1.75) < 1.45) {
      a.dir = a.dir === "l" ? "r" : "l";
      report.push([id, "weapon_turned", a.sprite]);
      continue;
    }
    const need = RULE.aimGapM * pxmAt(a), gap = sgn > 0 ? boxOf(target).l - boxOf(a).r : boxOf(a).l - boxOf(target).r;
    if (gap >= need) continue;
    const mover = rankOf(target, subject) >= rankOf(a, subject) ? target : a, dx = (need - gap) * (mover === target ? sgn : -sgn);
    place(mover, mover.x + dx);
    report.push([id, "aim_gap", mover.sprite]);
  }
  for (let pass = 0; pass < 3; pass++) {
    const order = [...keep].sort((u, v) => rankOf(u, subject) - rankOf(v, subject));
    const placed = [];
    for (const a of order) {
      if (!solid(a) || fits(a, placed)) {
        placed.push(a);
        continue;
      }
      const x0 = a.x;
      let done = false;
      for (let k = 1; k <= 15 && !done; k++)
        for (const s of [1, -1]) {
          place(a, x0 + s * k * 40);
          if (fits(a, placed)) {
            done = true;
            break;
          }
        }
      if (done) {
        placed.push(a);
        report.push([id, "moved", a.sprite]);
      } else if (rankOf(a, subject) === 5) {
        place(a, x0);
        report.push([id, "crowd_dropped", a.sprite]);
      } else if (rankOf(a, subject) === 0) {
        place(a, x0);
        placed.push(a);
      } else report.push([id, "dropped", a.sprite]);
    }
    keep = keep.filter((a) => placed.includes(a));
  }
  for (const a of keep.filter((o) => o.move && solid(o))) {
    const others = keep.filter((o) => o !== a && solid(o));
    const steps = 12;
    let ok = a.move;
    for (let k = 1; k <= steps; k++) {
      const probe = { ...a, x: a.x + (a.move * k) / steps };
      if (others.some((o) => overlapShare(boxOf(probe), boxOf(o)) > RULE.overlapMax && overlapShare(boxOf(a), boxOf(o)) <= RULE.overlapMax)) {
        ok = (a.move * (k - 1)) / steps;
        break;
      }
    }
    if (ok !== a.move) {
      report.push([id, "move_shortened", a.sprite]);
      a.move = ok;
    }
  }
  return keep;
};
const CROWD_TURN = new Map();
const layout = (beat, plan, refs, report = [], id = "") => {
  const A = anchorsOf(plan, beat.bg);
  const info = (n) => plan.sprites[n] || { kind: "prop", heightM: 1 };
  const people = beat.cast.filter((c) => info(c.sprite).kind === "person").map((c) => poseWords(c.sprite));
  const isSeat = (n) => poseWords(n).some((v) => RULE.furniture.test(v) && RULE.furnitureEnd.test(v));
  const seatKind = (v) => RULE.seatKinds[v.match(RULE.furnitureEnd)?.[1]?.toLowerCase()] || null;
  const bgHas = (n) => poseWords(n).some((v) => seatKind(v) && A.seats.some((x) => x.k === seatKind(v)));
  const half = (n) => {
    const f = plan.sprites[n]?.ann?.face, m = meta(n);
    return info(n).kind === "person" && n.includes("__") && f && m.w / m.h <= RULE.lieAspect && f.b - f.t > RULE.bustFace;
  };
  const bgWords = `${beat.bg || ""} ${plan.bgDesc?.[beat.bg] || ""}`.toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 4 && !RULE.plainWords.has(w));
  const isRef = (i) => beat.plate?.at === i || beat.label?.cast === i;
  const inBg = (n, i) => !beat.keep && !isRef(i) && (RULE.builtKinds.has(info(n).kind) || info(n).kind === "nature" || (beat.cast.length > 2 && RULE.bgDupKinds.has(info(n).kind) && i !== beat.subject)) && poseWords(n).some((v) => bgWords.some((w) => w === v || (w.length >= 4 && v.length >= 4 && (w.startsWith(v) || v.startsWith(w)))));
  const hasDeskWriter = beat.cast.some((c) => info(c.sprite).kind === "person" && /(?:desk|write|writing)/i.test(c.sprite));
  const hasPersonWithFurniture = beat.cast.some((c) => info(c.sprite).kind === "person" && /(?:desk|write|chair|stool|bench|cot|bed|wheelchair|throne)/i.test(c.sprite));
  const hasJarDigger = beat.cast.some((c) => info(c.sprite).kind === "person" && /(?:kneel_dig|dig_jar|bury_jar)/i.test(c.sprite));
  const dupDeskProp = (n) => hasDeskWriter && /(?:paper|letter|envelope|pen|lamp|book|ledger)/i.test(n);
  const dupFurnProp = (n) => (hasPersonWithFurniture || A.seats.length > 0 || !!A.table) && /(?:chair|stool|bench|desk|table|cot|bed)/i.test(n);
  const dupJarProp = (n) => hasJarDigger && /jar/i.test(n);
  const held = new Set(beat.cast.map((c, i) => (half(c.sprite) || inBg(c.sprite, i) || (RULE.boatRe.test(c.sprite) && !A.boats) || (info(c.sprite).kind !== "person" && (dupDeskProp(c.sprite) || dupFurnProp(c.sprite) || dupJarProp(c.sprite) || (!isSeat(c.sprite) && people.some((p) => sameWord(poseWords(c.sprite), p))) || (isSeat(c.sprite) && bgHas(c.sprite)))) ? i : -1)).filter((i) => i >= 0));
  const lmTokenRe = /(?:^|_)(?:apple_tree|oak_tree|pine_tree|tree|campfire|grave|well|altar|monument)(?:_|$)/i;
  const isBack = (k, n = "") => BACK.has(k.kind) || (k.kind === "vehicle" && k.heightM >= 3) || (k.kind !== "person" && lmTokenRe.test(n));
  const main = [];
  const crowds = [];
  const person = beat.cast.findIndex((c) => info(c.sprite).kind === "person" && !(c.crowd > 1));
  const pick = beat.cast[beat.subject] && !isBack(info(beat.cast[beat.subject].sprite), beat.cast[beat.subject].sprite) ? beat.subject : -1;
  const subject = pick >= 0 ? pick : person >= 0 ? person : beat.cast.findIndex((c) => !isBack(info(c.sprite), c.sprite));
  const freeSpots = [...A.spots];
  const tableProp = beat.cast.some((c) => (info(c.sprite).ann?.place === "table" || c.place === "table") && info(c.sprite).kind === "prop");
  const nearH = Math.max(0, ...freeSpots.map((s) => s.h)) * RULE.nearMin;
  const takeSpot = (x) => {
    let best = -1;
    const score = (s) => Math.abs(s.x - x) - s.h * (tableProp ? RULE.frontPull : RULE.nearPull);
    freeSpots.forEach((s, k) => {
      if (s.h >= nearH && Math.abs(s.x - x) < (tableProp ? 450 : 300) && (best < 0 || score(s) < score(freeSpots[best]))) best = k;
    });
    return best >= 0 ? freeSpots.splice(best, 1)[0] : null;
  };
  const seen = new Set();
  const order = beat.cast.map((c, i) => i).filter((i) => !held.has(i)).sort((a, b) => (a === subject ? -1 : b === subject ? 1 : a - b));
  for (const i of order) {
    const c = beat.cast[i];
    const k = info(c.sprite);
    const ann = k.ann || {};
    const back = isBack(k, c.sprite);
    if (!(c.crowd > 1) && seen.has(personOf(c.sprite))) continue;
    seen.add(personOf(c.sprite));
    const flatOnly = k.kind === "prop" || k.kind === "weapon";
    const want = flatOnly && c.place === "near" ? "near" : flatOnly && (ann.place === "wall" || ann.place === "table") ? ann.place : flatOnly || c.place === "near" || c.place === "ground" ? c.place : "ground";
    const bad = (want === "wall" && !A.walls.length) || (want === "table" && !A.table);
    if (bad && (i !== subject || beat.cast.some((o) => info(o.sprite).kind === "person"))) {
      report.push([id, "place_unsupported", c.sprite, want]);
      continue;
    }
    if (bad) report.push([id, "place_to_insert", c.sprite, want]);
    const place = bad ? "ground" : want;
    let x = RULE.slots[c.slot] ?? RULE.slots.c;
    if (c.place === "sky") {
      const m = meta(c.sprite), hs = RULE.skyW / (m.w / m.h);
      main[i] = { sprite: c.sprite, x: RULE.skyX[c.slot] ?? x, y: (RULE.skyY[c.slot] ?? RULE.skyY.c) + hs, h: hs, hm: k.heightM, base: hs, pxm: hs / Math.max(1, k.heightM || 3), dir: c.move || c.dir, cast: i, kind: k.kind, back: false, place: "sky", anchorX: ann.foot ?? 0.5, pad: 0, swap: c.swap || [], ...(c.enter ? { enter: { t: c.enter.t, kind: "slide", from: (RULE.skyX[c.slot] ?? x) >= 960 ? 1 : -1 } } : {}), ...(c.ghost ? { ghost: true } : {}), move: c.move ? (c.move === "r" ? 1 : -1) * RULE.skyMove : 0, onGround: false, seated: true };
      continue;
    }
    let y = A.groundAt(x);
    let per = A.personAt(x);
    const onRails = RULE.railRe.test(c.sprite) && A.rails, onWater = RULE.boatRe.test(c.sprite) && A.boats;
    if (onRails || onWater) {
      if (onRails) {
        const [x0, y0, x1, y1] = A.rails, near = y1 >= y0 ? [x1, y1] : [x0, y0], far = y1 >= y0 ? [x0, y0] : [x1, y1];
        const want = A.depth ? A.depth.hz + (RULE.railFit * RULE.backMax * 1.75) / (k.heightM * A.depth.k) : near[1];
        const yy = clamp(want, Math.min(far[1], near[1]), near[1]);
        x = Math.abs(near[1] - far[1]) < 1 ? clamp(x, Math.min(x0, x1), Math.max(x0, x1)) : far[0] + ((near[0] - far[0]) * (yy - far[1])) / (near[1] - far[1]);
        y = railY(A, x);
      } else {
        x = clamp(x, A.boats[0], A.boats[1]);
        y = A.boats[2];
        const far = A.water !== null && A.water < y ? A.water + RULE.waterPad : y, hz = A.groundAt(x) - RULE.eyeShare * A.personAt(x);
        const hAt = (yy) => (k.heightM * A.personAt(x) * clamp((yy - hz) / Math.max(1, A.groundAt(x) - hz), RULE.minDepth, 1.5)) / 1.75;
        while (y > far && hAt(y) > RULE.backMax * RULE.railFit) y -= RULE.coupleStep;
      }
      const hz = A.depth && y > A.depth.hz ? A.depth.hz : A.groundAt(x) - RULE.eyeShare * A.personAt(x);
      per = A.personAt(x) * clamp((y - hz) / Math.max(1, A.groundAt(x) - hz), RULE.minDepth, 1.5);
    } else if (!back && place === "wall" && A.walls.length) {
      const w = A.walls.reduce((b, z) => (Math.abs((z[0] + z[1]) / 2 - x) < Math.abs((b[0] + b[1]) / 2 - x) ? z : b));
      x = clamp(x, w[0] + 60, w[1] - 60);
      y = w[2];
    } else if (!back && place === "table") {
      const tSpan = Math.max(1, A.table[1] - A.table[0]);
      const tPad = Math.min(tSpan * 0.35, Math.max(45, tSpan * 0.16));
      x = clamp(x, A.table[0] + tPad, A.table[1] - tPad);
      y = A.table[2];
    } else if (!back && !(c.crowd > 1) && place !== "near") {
      const s = takeSpot(x);
      if (s) [x, y, per] = [s.x, s.y, s.h];
    }
    const pxm = per / 1.75;
    const base = k.heightM * pxm;
    if (back && !onRails && !onWater && base > RULE.backMax && A.depth) {
      const yb = A.depth.hz + (RULE.backMax * 1.75) / (k.heightM * A.depth.k);
      if (yb < y) [y, per] = [yb, A.depth.k * (yb - A.depth.hz)];
    }
    const h0 = back ? k.heightM * (per / 1.75) : clamp(k.kind === "person" ? personHeight(plan, refs, c.sprite, base, pxm) : base, 18, 980);
    const h = back ? h0 : readableHeight(k.kind, c.sprite, h0, per, place);
    const isStaticStand = k.kind === "person" && /(?:^|_)(?:stand|idle|sit|lie|bed|desk|write|wheelchair)(?:_|$)/i.test(c.sprite);
    const canMove = c.move && !back && !isStaticStand;
    const dir = canMove ? c.move : TURNS.has(k.kind) ? c.dir : undefined;
    const pad = ann.pad || 0, foot = ann.foot ?? 0.5;
    if (c.crowd > 1 && !back) {
      const pool = [c.sprite, ...Object.keys(plan.sprites).filter((n) => plan.sprites[n].pool === c.sprite && n !== c.sprite)].filter((n, j) => j === 0 || !seen.has(personOf(n)));
      const n = Math.min(RULE.crowdMax, c.crowd, pool.length);
      const turn = CROWD_TURN.get(c.sprite) || 0;
      CROWD_TURN.set(c.sprite, turn + n);
      if (pool.length > n) pool.push(...pool.splice(0, turn % pool.length));
      pool.slice(0, n).forEach((q) => seen.add(personOf(q)));
      if (n < c.crowd) report.push([id, "crowd_short", c.sprite, `${n}/${c.crowd}`]);
      for (let j = 0; j < n; j++) {
        const sp = pool[j % pool.length], kj = info(sp), aj = kj.ann || {};
        const hj = readableHeight(kj.kind, sp, clamp(kj.kind === "person" ? personHeight(plan, refs, sp, kj.heightM * pxm, pxm) : kj.heightM * pxm, 18, 980), per) * (0.95 + ((j * 13) % 7) / 70);
        const wj = (meta(sp).w / meta(sp).h) * hj, jit = ((j * 37) % 11) / 11 - 0.5;
        let cx = clamp(x + (j % 2 ? -1 : 1) * Math.ceil((j + 1) / 2) * wj * Math.max(RULE.crowdStep, 0.92) + jit * 20, 70 + wj * 0.55, 1850 - wj * 0.55);
        for (const mAct of main) {
          if (!mAct || mAct.kind !== "person") continue;
          const mw = (meta(mAct.sprite).w / meta(mAct.sprite).h) * mAct.h;
          const minDist = (mw + wj) * 0.55 + 24;
          if (Math.abs(cx - mAct.x) < minDist) {
            const pushDir = cx < mAct.x || mAct.x > 1100 ? -1 : 1;
            cx = clamp(mAct.x + pushDir * minDist, 70 + wj * 0.55, 1850 - wj * 0.55);
          }
        }
        crowds.push({ sprite: sp, x: cx, y: A.groundAt(cx) - 18 + jit * 14 + (aj.pad || 0) * hj, h: hj, dir: j >= pool.length && dir ? (dir === "l" ? "r" : "l") : dir, crowd: true, cast: i, kind: kj.kind, anchorX: aj.foot ?? 0.5, pad: aj.pad || 0 });
      }
      continue;
    }
    main[i] = { sprite: c.sprite, x, y: y + pad * h, h, hm: k.heightM, base, pxm, dir, cast: i, kind: k.kind, back, place, anchorX: foot, pad, swap: c.swap || [], ...(c.enter ? { enter: { t: c.enter.t, kind: "slide", from: x >= 960 ? 1 : -1 } } : {}), ...(c.ghost ? { ghost: true } : {}), move: canMove ? (c.move === "r" ? 1 : -1) * pxm * 1.6 : 0, onGround: !back && !onRails && !onWater && place !== "wall" && place !== "table" };
  }
  matchPeople(plan, main);
  compose(plan, main, crowds, A);
  const width = (a) => (meta(a.sprite).w / meta(a.sprite).h) * a.h;
  if (A.table) {
    const onTable = main.filter((a) => a && a.place === "table").sort((u, v) => u.x - v.x);
    if (onTable.length > 1) {
      const tSpan = Math.max(1, A.table[1] - A.table[0]);
      const tPad = Math.min(tSpan * 0.3, Math.max(45, tSpan * 0.15));
      const tLo = A.table[0] + tPad, tHi = A.table[1] - tPad;
      for (let i = 1; i < onTable.length; i++) {
        const p = onTable[i - 1], q = onTable[i];
        const minGap = (width(p) + width(q)) / 2 + 28;
        if (q.x - p.x < minGap) q.x = clamp(p.x + minGap, tLo, tHi);
      }
    }
  }
  const subj = main[subject];
  const soloAct = main.filter((x) => x && x.kind === "person" && !x.crowd).length === 1;
  const compLm = soloAct && subj && subj.kind === "person" ? main.find((x) => x && x.back && lmTokenRe.test(x.sprite)) : null;
  if (compLm) {
    subj.x = 1040;
    subj.y = A.groundAt(1040) + (subj.pad || 0) * subj.h;
    compLm.x = 875;
    compLm.y = A.groundAt(875) - 18 + (compLm.pad || 0) * compLm.h;
  }
  for (const a of main)
    if (a && a.place === "near" && subj && a !== subj) {
      a.x = subj.x + (subj.dir === "l" ? -1 : 1) * (width(subj) / 2 + width(a) / 2 + 20);
      a.y = A.groundAt(a.x) + a.pad * a.h;
    }
  for (const a of main) if (a && a !== compLm && a.back && subj && Math.abs(a.x - subj.x) < (width(a) + width(subj)) / 2) a.x = subj.x < 960 ? Math.min(1920 - width(a) * 0.35, subj.x + (width(a) + width(subj)) / 2) : Math.max(width(a) * 0.35, subj.x - (width(a) + width(subj)) / 2);
  const toFar = A.rails ? Math.sign((A.rails[3] >= A.rails[1] ? A.rails[0] : A.rails[2]) - (A.rails[3] >= A.rails[1] ? A.rails[2] : A.rails[0])) || 1 : 1;
  const train = main.filter((a) => a && RULE.railRe.test(a.sprite) && A.rails).sort((a, b) => a.cast - b.cast);
  const railLo = A.rails ? Math.min(A.rails[0], A.rails[2]) : 0, railHi = A.rails ? Math.max(A.rails[0], A.rails[2]) : 0;
  for (let i = 1; i < train.length; i++) {
    const t = train[i], p = train[i - 1];
    for (let n = 0; n < 4; n++) {
      t.x = p.x + toFar * ((width(p) + width(t)) / 2 - RULE.couple);
      const ry = railY(A, clamp(t.x, railLo, railHi));
      if (A.depth && ry > A.depth.hz) t.h = ((t.hm * A.depth.k * (ry - A.depth.hz)) / 1.75) * (train[0].fit || 1);
    }
    const box = (o) => ({ l: o.x - width(o) / 2, r: o.x + width(o) / 2, t: o.y - o.h, b: o.y });
    for (let n = 0; n < RULE.coupleSteps; n++) {
      t.y = railY(A, clamp(t.x, railLo, railHi)) + (t.pad || 0) * t.h;
      const a1 = box(p), a2 = box(t), ov = Math.max(0, Math.min(a1.r, a2.r) - Math.max(a1.l, a2.l)) * Math.max(0, Math.min(a1.b, a2.b) - Math.max(a1.t, a2.t));
      if (ov <= RULE.coupleOverlap * width(t) * t.h) break;
      t.x += toFar * RULE.coupleStep;
      const ry = railY(A, clamp(t.x, railLo, railHi));
      if (A.depth && ry > A.depth.hz) t.h = ((t.hm * A.depth.k * (ry - A.depth.hz)) / 1.75) * (train[0].fit || 1);
    }
    if (t.x < railLo - width(t) / 2 || t.x > railHi + width(t) / 2) t.gone = true;
    t.y = railY(A, clamp(t.x, railLo, railHi)) + (t.pad || 0) * t.h;
  }
  for (const t of train) if (t.gone) main[main.indexOf(t)] = undefined;
  const solid = main.filter((a) => a && a.onGround);
  solid.sort((a, b) => a.x - b.x);
  for (let i = 1; i < solid.length; i++) {
    const a = solid[i - 1], b = solid[i];
    const need = (width(a) + width(b)) / 2 - Math.min(width(a), width(b)) * 0.2;
    if (b.x - a.x < need) b.x = a.x + need;
  }
  const over = solid.length ? Math.max(0, ...solid.map((a) => a.x + width(a) / 2 - 1880)) : 0;
  if (over) for (const a of solid) a.x = Math.max(40 + width(a) / 2, a.x - over);
  for (const a of solid) if (!A.spots.some((s) => Math.abs(s.x - a.x) < 1)) a.y = A.groundAt(a.x) + a.pad * a.h;
  for (const a of main) {
    if (!a || a.kind !== "person") continue;
    const m = meta(a.sprite), aspect = m.w / m.h, is = String(plan.sprites[a.sprite]?.ann?.is || "");
    const hasOwnBed = RULE.bedInSprite.test(is) || /bed|cot/i.test(a.sprite);
    if (hasOwnBed && (aspect > RULE.lieAspect || RULE.lyingText.test(is) || postureOf(a.sprite) === "lie")) {
      a.move = undefined;
      continue;
    }
    const bed = (aspect > RULE.lieAspect || RULE.lyingText.test(is)) && !isRide(a.sprite) ? A.seats.filter((x) => RULE.lieOn.test(x.k)).sort((u, v) => v.x1 - v.x0 - (u.x1 - u.x0))[0] : null;
    if (bed) {
      a.h = ((bed.x1 - bed.x0) * RULE.lieBedFill) / aspect;
      a.x = (bed.x0 + bed.x1) / 2;
      a.y = bed.y + a.h * (hasOwnBed ? RULE.ownBedDrop : RULE.lieDrop);
      a.onGround = false;
      a.seated = true;
      a.move = undefined;
      continue;
    }
    const hasOwnSeat = /chair|stool|desk|wheelchair|cot|bench/i.test(`${a.sprite} ${is}`);
    if (hasOwnSeat) {
      a.move = undefined;
      continue;
    }
    const w = poseWords(a.sprite).find((v) => RULE.furniture.test(v));
    const f = w && main.find((b) => b && b !== a && b.kind !== "person" && poseWords(b.sprite).some((v) => v.endsWith(w)));
    const sits = !w && !a.sprite.includes("__") && postureOf(a.sprite) === "sit";
    const bs = (w && !f && A.seats.find((x) => x.k === seatKind(w))) || (sits ? A.seats.filter((x) => !RULE.lieOn.test(x.k) || x.k === "bench" || x.k === "sofa").sort((u, v) => Math.abs((u.x0 + u.x1) / 2 - a.x) - Math.abs((v.x0 + v.x1) / 2 - a.x))[0] : null);
    if (bs) {
      a.x = (bs.x0 + bs.x1) / 2;
      a.y = bs.y + (a.pad || 0) * a.h;
      a.onGround = false;
      a.seated = true;
      continue;
    }
    if (!f) continue;
    const need = RULE.lieRoom * width(a);
    if (RULE.lieOn.test(w) && width(f) < need) {
      const g = need / width(f), base = f.y - (f.pad || 0) * f.h;
      f.h *= g;
      f.y = base + (f.pad || 0) * f.h;
    }
    a.x = f.x;
    a.y = f.y - (f.pad || 0) * f.h - f.h * (RULE.lieOn.test(w) ? RULE.bedTop : RULE.seatTop) + (a.pad || 0) * a.h;
    a.onGround = false;
    a.seated = true;
  }
  const gated = gateLayout([...main.filter(Boolean), ...crowds], A, subject, plan, report, id);
  const list = [...main.filter((a) => a && !a.seated && gated.includes(a)), ...main.filter((a) => a && a.seated && gated.includes(a))];
  const scenePeople = list.filter((a) => a.kind === "person" && !a.crowd && !a.back);
  if (scenePeople.length >= 2 && scenePeople.length <= 4) {
    const hasSneak = scenePeople.some((a) => /smuggl|sneak|hide|escape|carry_child|carrying_child/i.test(a.sprite));
    const isAim = (a) => plan.sprites[a.sprite]?.ann?.aims === true || WEAPON.test(a.sprite);
    const mover = scenePeople.find((a) => a.move);
    if (!hasSneak && mover) {
      for (const o of scenePeople) {
        if (o === mover || o.move || isAim(o)) continue;
        const approaching = (mover.move > 0 && o.x > mover.x) || (mover.move < 0 && o.x < mover.x);
        if (approaching) o.dir = mover.x < o.x ? "l" : "r";
      }
    } else if (!hasSneak && scenePeople.length === 2 && !scenePeople[0].move && !scenePeople[1].move && !isAim(scenePeople[0]) && !isAim(scenePeople[1])) {
      const [pL, pR] = [...scenePeople].sort((u, v) => u.x - v.x);
      if (pR.x - pL.x > 60) {
        pL.dir = "r";
        pR.dir = "l";
      }
    }
  }
  crowds.splice(0, crowds.length, ...crowds.filter((a) => gated.includes(a)));
  const wall = (a) => !a.back && a.place === "wall";
  return { actors: [...list.filter((a) => a.back), ...list.filter(wall), ...crowds, ...list.filter((a) => !a.back && !wall(a))], subject, A };
};
const cutTimes = (beat, t1, onsets, hook) => {
  if ((beat.cast || []).some((c) => c.enter) || beat.ruler) return [beat.t0];
  const D = t1 - beat.t0, max = hook ? RULE.hookMax : RULE.storyMax;
  const noMove = !(beat.cast || []).some((c) => c.move || (c.swap && c.swap.length));
  if (D <= (noMove ? Math.max(max, 5.8) : max)) return [beat.t0];
  const n = Math.ceil(D / (hook ? RULE.hookStep : RULE.storyStep));
  const cuts = [beat.t0];
  for (let k = 1; k < n; k++) {
    const want = beat.t0 + (D * k) / n;
    const near = onsets.filter((o) => o > cuts[cuts.length - 1] + RULE.minShot && o < t1 - RULE.minShot).sort((a, b) => Math.abs(a - want) - Math.abs(b - want))[0];
    if (near !== undefined && !cuts.includes(near)) cuts.push(near);
  }
  return cuts.sort((a, b) => a - b);
};

const framings = (beat, n) => {
  if (beat.cam === "pull") return Array.from({ length: n }, (_, i) => (i === n - 1 ? "pull" : "medium"));
  const start = beat.frame || "wide";
  const list = Array.from({ length: n }, (_, i) => (i === 0 ? start : "medium"));
  return list;
};

const subjectPoint = (a, dx = 0) => {
  const { fb, body } = faceBox(a.sprite, a.x + dx, a.y, a.h, a.dir, a.anchorX ?? 0.5);
  const bx = (body.l + body.r) / 2, by = (body.t + body.b) / 2;
  if (!TURNS.has(a.kind)) return { fx: bx, fy: by, head: by - 40, bx, by, fb: body, body };
  return { fx: (fb.l + fb.r) / 2, fy: (fb.t + fb.b) / 2, head: fb.t, bx, by, fb, body };
};

const cameraFor = (frame, d, hook, subj, subjEnd, actors, look) => {
  const side = look.side || 1, cap = Math.max(1, look.cap || RULE.close);
  const rate = look.motion === "pull" ? -RULE.pullRate : look.motion === "hold" ? RULE.holdRate : hook ? RULE.hookPush : RULE.push;
  const pan = (s) => (side * 1920 * RULE.pan * d) / s;
  const move = (k) => {
    const grown = k.s * (1 + Math.abs(rate) * d);
    const [a, b] = rate < 0 ? [Math.min(grown, cap * 1.05), k.s] : [k.s, Math.min(grown, cap * 1.05)];
    return [{ t: 0, ...k, s: r3(a) }, { t: r3(d), ...k, x: r3(k.x + pan(b)), s: r3(b) }];
  };
  if (!subj || frame === "wide") {
    const fill = subj && look.person ? clamp((1080 * RULE.wideFill) / Math.max(1, subj.body.b - subj.body.t), 1, Math.max(1, Math.min(cap, RULE.wideMax))) : 1;
    const tx = subj ? 960 + (subj.bx - 960) * (fill > 1 ? RULE.wideFollow : 0.25) : 960;
    const ty = fill > 1 ? 540 + (subj.by - 540) * RULE.wideFollow : 540;
    return move({ s: r3(fill), x: r3(tx), y: r3(ty), sx: 960, sy: 540 });
  }
  const wide = subj.body.r - subj.body.l > subj.body.b - subj.body.t;
  const fit = Math.min((1920 * 0.6) / Math.max(1, subj.body.r - subj.body.l), ((1080 * 0.8) / Math.max(1, subj.body.b - subj.body.t)) * (wide ? 1 : 9));
  if (frame === "close" && !look.person) frame = "medium";
  if (frame === "close") {
    const s = clamp(Math.min(RULE.close, (1080 * 0.7) / Math.max(1, subj.fb.b - subj.fb.t), fit, cap), 1.15, Math.max(1.15, RULE.close));
    const at = wide ? { x: subj.bx, y: subj.by } : { x: subj.fx, y: subj.head + 40 };
    return move({ s: Math.min(s, cap), ...at, sx: 960, sy: wide ? 540 : 520 });
  }
  const s = Math.min(RULE.medium, Math.max(1.05, (1920 * 0.85) / Math.max(1, subj.body.r - subj.body.l)), cap);
  return move({ s, x: subj.bx, y: subj.by, sx: 960, sy: 560 });
};

const talkAlt = (plan, n) => {
  const m = n.match(/^(.*_b)_(r|l|talk|fierce|shock|smile)(?:_[rl])?$/);
  if (!m) return null;
  const alt = m[2] === "talk" ? `${m[1]}_r` : `${m[1]}_talk`;
  return plan.sprites[alt] ? alt : plan.sprites[`${alt}_r`] ? `${alt}_r` : null;
};
const shapeEvents = (plan, shots) => {
  const out = [];
  for (let i = 0; i < shots.length; i++) {
    const sh = shots[i], next = shots[i + 1];
    const kindOf = (n) => plan.sprites[n]?.kind;
    if (!VERT && sh.bust && sh.actors?.length === 1 && next && next.kind === "scene" && !next.bust && next.bg === sh.bg && !/tabletop|desk|parchment_map/i.test(next.bg || "") && next.actors?.length >= 1 && next.actors.length <= RULE.insertMany && next.actors.every((a) => RULE.itemKinds.has(kindOf(a.sprite))) && i + 2 < shots.length) {
      const prop = next.actors[0], b0 = sh.actors[0], face = faceBox(b0.sprite, b0.x, b0.y, b0.h, b0.dir, b0.anchorX ?? 0.5).fb, text = next.plates?.[0]?.[1] || next.tags?.[0]?.[1] || "";
      if (/^NO\b/i.test(text.trim())) {
        sh.icons = [...(sh.icons || []), [prop.sprite, r3(next.plates?.[0]?.[3] ?? next.tags?.[0]?.[3] ?? next.t0), (face.l + face.r) / 2 < 960 ? "r" : "l", text, true]];
        const shown = [...(sh.plates || []), ...(sh.tags || []), ...(sh.labels || [])];
        if (shown.length) sh.outs = [...(sh.outs || []), ...shown.map((x) => [x[0], r3(Math.max(x[3] + EVENTS.textMin, sh.icons.at(-1)[1] - EVENTS.textOut))])];
      } else {
        const at = r3(Math.max(sh.t0, next.t0 - EVENTS.shiftLead)), props = next.actors, n = props.length;
        const bm = meta(b0.sprite), left = Math.max(face.r, b0.x + (b0.h * bm.w * (1 - (b0.anchorX ?? 0.5))) / bm.h) + EVENTS.shiftDx + EVENTS.shiftGap, right = 1920 - EVENTS.insetEdge, room = Math.min(right - left, EVENTS.insetW);
        const asps = props.map((a) => meta(a.sprite).w / meta(a.sprite).h), h0 = props.map((a, j) => Math.min((EVENTS.insetH * (n > 1 ? EVENTS.insetTwo : 1)) / Math.max(1, n > 1 ? asps[j] : 0), a.h * 3));
        const k = Math.min(1, n > 1 ? EVENTS.stackH / (h0.reduce((u, h) => u + h, 0) + EVENTS.insetGap * (n - 1)) : room / (h0[0] * asps[0])), hs = h0.map((h) => h * k), ws = hs.map((h, j) => h * asps[j]);
        const colW = Math.max(...ws), x = r3(Math.min(Math.max(EVENTS.insetX, left + colW / 2), right - colW / 2)), stack = hs.reduce((u, h) => u + h, 0) + EVENTS.insetGap * (n - 1);
        let y = Math.max(EVENTS.stackTop, EVENTS.insetY - stack / 2);
        const slid = props.map((a, j) => {
          const o = { sprite: a.sprite, x, y: r3(y + hs[j]), h: r3(hs[j]), shadow: false, allow: true, enter: { t: r3(at + EVENTS.shiftDur * EVENTS.insetAfter + j * EVENTS.insetStep), kind: "slide", from: 1 } };
          y += hs[j] + EVENTS.insetGap;
          return o;
        });
        sh.actors = [{ ...b0, shift: { t: at, dx: EVENTS.shiftDx, dur: EVENTS.shiftDur } }, ...slid];
        for (const k of ["tags", "plates"]) {
          const add = (next[k] || []).map((x, j) => (k === "plates" ? [`${x[0]}i${j}`, ...x.slice(1, 5), null, ...x.slice(6)] : [`${x[0]}i${j}`, ...x.slice(1)]));
          if (add.length && sh[k]?.length) sh.outs = [...(sh.outs || []), ...sh[k].map((x) => [x[0], add[0][3]])];
          sh[k] = [...(sh[k] || []), ...add];
        }
      }
      i++;
    }
    const lead = sh.actors?.[0]?.sprite;
    for (const a of sh.actors || []) {
      const hasSwap = (sh.swaps || []).some((w) => w.from === a.sprite);
      if (sh.bust && !a.enter && !hasSwap) {
        const alt = talkAlt(plan, a.sprite), b = (sh.bubbles || [])[0];
        if (alt && b && a.sprite === lead) a.talk = { alt, from: b[2], to: Math.min(b[2] + EVENTS.talkMax, (shots[i + 1]?.t0 ?? b[2] + EVENTS.talkMax) - 0.05) };
      }
      const lab = (sh.labels || []).find((l) => l[4] === a.sprite);
      if (!a.enter && a.sprite !== lead && lab && lab[3] > sh.t0 + EVENTS.lateLabel) a.enter = { t: lab[3] - 0.1, kind: "fade" };
    }
    out.push(sh);
  }
  return out;
};
const EVENTS = { insetX: 1380, insetY: 470, insetH: 380, insetW: 620, insetTwo: 0.75, insetStep: 0.25, stackH: 820, stackTop: 130, insetGap: 60, shiftGap: 60, insetEdge: 60, shiftDx: -250, shiftDur: 0.6, shiftLead: 0.3, insetAfter: 0.75, textOut: 0.5, textMin: 0.6, talkMax: 2.4, lateLabel: 0.4, labelChars: VERT ? 15 : 22 };
const normToks = (s) => String(s || "").toLowerCase().replace(/\bsr\.?\b/g, "senior").replace(/\bjr\.?\b/g, "junior").split(/[^a-z0-9à-ỹ]+/i).filter(Boolean);
const cleanLabelPair = (rawText, rawSub) => {
  let text = String(rawText || "").trim(), sub = String(rawSub || "").trim();
  if (text && sub) {
    const tToks = normToks(text), sToks = normToks(sub);
    if (tToks.length && tToks.every((w) => sToks.includes(w))) {
      const compactSub = sub.replace(/\bSENIOR\b/gi, "SR.").replace(/\bJUNIOR\b/gi, "JR.");
      text = compactSub.length <= EVENTS.labelChars ? compactSub : text;
      sub = "";
    } else if (sToks.length && sToks.every((w) => tToks.includes(w))) {
      sub = "";
    }
  }
  return { text, sub };
};
const shortName = (t) => { const w = String(t).trim().split(/\s+/), two = w.length > 2 ? `${w[0]} ${w[w.length - 1]}` : w.join(" "); return t.length <= EVENTS.labelChars ? t : two.length <= EVENTS.labelChars ? two : w[w.length - 1]; };
const iconOf = (plan, text) => { const hit = RULE.icons.find(([w]) => w.test(text)); const sprite = hit && Object.keys(plan.sprites || {}).find((n) => hit[1].test(n)); return sprite ? { sprite, cross: /^NO\b/i.test(String(text).trim()) } : null; };
export const direct = (plan) => {
  SPR = plan.sprites || {};
  const kindOf = (c) => plan.sprites[c?.sprite]?.kind, pre = [], isWho = (c) => ["person", "bust"].includes(kindOf(c));
  plan = { ...plan, beats: plan.beats.map((b0, bi) => {
    if (b0.kind === "panel" || b0.kind === "comic") {
      const next = { ...b0, cast: b0.cast || [] };
      if (b0.label) {
        const pair = cleanLabelPair(b0.label.text, b0.label.sub);
        next.label = { ...b0.label, text: shortName(pair.text), sub: pair.sub };
      }
      return next;
    }
    const all = b0.cast || [], keep = all.map((c, i) => (RULE.builtKinds.has(kindOf(c)) ? -1 : i)).filter((i) => i >= 0);
    const at = (i) => (typeof i === "number" ? keep.indexOf(i) : i), cast = keep.map((i) => all[i]);
    const b = { ...b0, cast, ...(typeof b0.subject === "number" ? { subject: at(b0.subject) } : {}) };
    if (b0.plate && typeof b0.plate.at === "number") b.plate = { ...b0.plate, at: at(b0.plate.at) < 0 ? null : at(b0.plate.at) };
    if (b0.label) {
      const li = at(b0.label.cast || 0), lk = kindOf(cast[li]);
      const pair = cleanLabelPair(b0.label.text, b0.label.sub);
      if (isWho(cast[li])) b.label = { ...b0.label, cast: li, text: shortName(pair.text), sub: pair.sub };
      else {
        delete b.label;
        if (!b.plate) b.plate = { text: shortName(pair.text), sub: pair.sub, t: b0.label.t, at: li >= 0 && lk ? li : null };
        pre.push([`b${bi}`, lk ? "label_to_plate" : "label_drop", b0.label.text]);
      }
    }
    if (b0.bubble) {
      const ui = at(b0.bubble.cast || 0), speaker = isWho(cast[ui]) ? ui : cast.findIndex((c) => isWho(c) && !(c.crowd > 1));
      if (speaker >= 0) b.bubble = { ...b0.bubble, cast: speaker };
      else {
        delete b.bubble;
        pre.push([`b${bi}`, "bubble_drop", b0.bubble.text]);
      }
    }
    return b;
  }) };
  const lk = lookOf(plan);
  Object.assign(RULE, { push: CAM0.push * lk.cam.push, hookPush: CAM0.hookPush * lk.cam.push, pullRate: CAM0.pullRate * lk.cam.push, pan: CAM0.pan * lk.cam.pan });
  const onsets = plan.onsets || [];
  const shots = [];
  const beats = [...plan.beats].sort((a, b) => a.t0 - b.t0);
  const hookBgs = [];
  const refs = refFaces(plan);
  const sid = () => `s${String(shots.length + 1).padStart(3, "0")}`;
  let lastLook = { key: "", side: 1, frame: "", end: null };
  let motionN = 0;
  let lastBust = { sprite: "", t1: -1 };
  const report = [...pre];
  const heroId = Object.entries(plan.sprites).map(([n, s]) => (s.kind === "bust" ? personOf(n) : null)).find(Boolean) || null;
  const heroBust =
    Object.keys(plan.sprites).find((n) => plan.sprites[n].kind === "bust" && personOf(n) === heroId && !/(?:child|kid|boy|girl|baby|infant)/i.test(n)) ||
    Object.keys(plan.sprites).find((n) => plan.sprites[n].kind === "bust" && personOf(n) === heroId) ||
    null;
  const heroWalk =
    Object.keys(plan.sprites).find((n) => plan.sprites[n].kind === "person" && personOf(n) === heroId && !/with_child|carry|sick|bed|desk|wheelchair|kneel|baby|child|kid|boy|girl|binocular|slump|crawl/i.test(n)) ||
    Object.keys(plan.sprites).find((n) => plan.sprites[n].kind === "person" && personOf(n) === heroId && !/with_child|carry|sick|bed|desk|wheelchair|kneel|baby|child/i.test(n)) ||
    null;
  const inserts = {};
  const hookShots = [];
  const living = (b) => (b.cast || []).find((c) => ["person", "animal"].includes(plan.sprites[c.sprite]?.kind) && !(c.crowd > 1));
  const neutralLiving = (b) => (b.cast || []).find((c) => ["person", "animal"].includes(plan.sprites[c.sprite]?.kind) && !(c.crowd > 1) && !/with_child|carry|sick|bed|desk|wheelchair|kneel_dig/i.test(c.sprite));
  const isTableBg = (bg) => /tabletop|desk_top|wood_table|parchment_map|paper/i.test(bg || "");
  const isEnvProp = (n, bg = "") => /barbed_wire|rubble|brick|crate|barrel|fence|tree|bush|rock|stone|puddle|debris|wall_ruin|chair|table|map_table|desk|office_desk|bed|cot|bunk|wheelchair|cradle|cabinet|filing_cabinet|wardrobe|bookshelf|shelf|flag_pole|flagpole|sacred_pole|banner|pillar|column|statue|cannon|artillery|cart|wagon/i.test(n || "") || (!isTableBg(bg) && (plan.sprites[n]?.heightM ?? 0.3) > 0.48);
  const hasSmallProp = (b) => (b.cast || []).some((c) => ["prop", "weapon"].includes(plan.sprites[c.sprite]?.kind) && !isEnvProp(c.sprite, b.bg));
  beats.forEach((beat, bi) => {
    if (beat.endCard && beat.kind === "scene" && !living(beat) && !isTableBg(beat.bg) && heroWalk) {
      beat.cast = [{ sprite: heroWalk, slot: "c", place: "ground", dir: "r" }, ...(beat.cast || [])];
      report.push([`b${bi}`, "endcard_hero_added", heroWalk]);
      return;
    }
    if (beat.keep || beat.kind !== "scene" || !beat.bg || isTableBg(beat.bg) || beat.cam === "pull" || living(beat) || hasSmallProp(beat)) return;
    const near = [...beats.slice(0, bi).reverse(), ...beats.slice(bi + 1)].find((b) => b.kind === "scene" && neutralLiving(b) && (beat.t0 < plan.turnT || b.bg === beat.bg));
    if (!near && !heroWalk) return;
    const who = neutralLiving(near || {}) || { sprite: heroWalk, dir: "r" };
    if (beat.cast?.length) beat.cast[0].slot = "cr";
    beat.cast = [{ sprite: who.sprite, slot: beat.cast?.length ? "cl" : "cr", dir: beat.cast?.length ? "r" : who.dir || "l" }, ...(beat.cast || [])];
    report.push([`b${bi}`, "empty_filled", who.sprite]);
  });
  let seriesShown = false;
  const takeSeries = (t0) => {
    if (VERT || seriesShown || t0 < plan.turnT - 0.05 || t0 >= plan.recapT) return false;
    seriesShown = true;
    return true;
  };
  beats.forEach((beat, bi) => {
    const t1 = bi + 1 < beats.length ? beats[bi + 1].t0 : plan.total;
    const hook = beat.t0 < plan.turnT;
    const panelKey = beat.panel || beat.bg;
    if (hook && panelKey && !hookBgs.includes(panelKey)) hookBgs.push(panelKey);
    if (beat.endCard) beat.endCard = { ...beat.endCard, t: Math.min(beat.endCard.t, beat.t0 + RULE.endLead) };
    const base = { kind: beat.kind, endCard: beat.endCard };
    if (beat.kind === "rew") {
      const frames = hookShots.slice(-RULE.rewFrames).reverse().map((h) => ({ bg: h.bg, actors: h.actors.map((a) => ({ ...a, x: a.x + (a.move?.dx || 0), move: undefined })) }));
      shots.push({ ...base, id: sid(), t0: beat.t0, rew: frames.length ? frames : (beat.rew?.length ? beat.rew : hookBgs).slice(0, RULE.rewFrames) });
      return;
    }
    if (beat.kind === "chapter") {
      shots.push({ ...base, id: sid(), t0: beat.t0, chapter: beat.chapter });
      return;
    }
    if (beat.kind === "comic" && beat.comic) {
      shots.push({
        ...base,
        kind: "comic",
        id: sid(),
        t0: beat.t0,
        comic: beat.comic,
        counter: beat.counter,
        poll: beat.poll,
        plates: beat.plate ? [["p", beat.plate.text, beat.plate.sub || "", beat.plate.t, [960, VERT ? RULE.vertPlateY : 132], null, 52]] : [],
      });
      return;
    }
    if (beat.kind === "polaroids" && beat.polaroids) {
      shots.push({
        ...base,
        kind: "polaroids",
        id: sid(),
        t0: beat.t0,
        polaroids: beat.polaroids,
        counter: beat.counter,
        poll: beat.poll,
      });
      return;
    }
    if (beat.kind === "panel") {
      const d = Math.max(0.4, t1 - beat.t0);
      const anc = beat.anchor || {};
      const stageX = (pct) => (NATIVE_VERT ? VIEW.l + (pct / 100) * (VIEW.r - VIEW.l) : (pct / 100) * 1920);
      const stageY = (pct) => (pct / 100) * 1080;
      const fx = r3(stageX(clamp(anc.focusX ?? 50, 14, 86)));
      const fy = r3(stageY(clamp(anc.focusY ?? 48, 18, 82)));
      const txRaw = anc.targetX !== undefined ? r3(stageX(clamp(anc.targetX, 16, 84))) : fx;
      const tyRaw = anc.targetY !== undefined ? r3(stageY(clamp(anc.targetY, 20, 78))) : fy;
      let cam;
      if (VERT && !NATIVE_VERT) {
        const s0 = 1.03;
        const s1 = r3(Math.min(1.18, 1.03 + (hook ? 0.032 : 0.022) * d));
        const panDx = (bi % 2 ? 1 : -1) * Math.min(48, 12 * d);
        cam = [
          { t: 0, s: s0, x: fx, y: r3(clamp(fy, 420, 650)), sx: 960, sy: 540 },
          { t: r3(d), s: s1, x: r3(clamp(fx + panDx, 280, 1640)), y: r3(clamp(fy - 14, 410, 650)), sx: 960, sy: 540, ease: "sine.inOut" },
        ];
      } else if (beat.endCard) {
        cam = [
          { t: 0, s: 1.04, x: 960, y: 540, sx: 960, sy: 540 },
          { t: r3(d), s: 1.0, x: 960, y: 540, sx: 960, sy: 540 },
        ];
      } else if (beat.cam === "pull") {
        cam = [
          { t: 0, s: 1.22, x: fx, y: fy, sx: 960, sy: 540 },
          { t: r3(Math.min(d * 0.72, 2.2)), s: 1.03, x: 960, y: 540, sx: 960, sy: 540, ease: "power2.out" },
          { t: r3(d), s: 1.0, x: 960, y: 540, sx: 960, sy: 540 },
        ];
      } else if (beat.cam === "pan-r" || (!beat.label && !beat.bubble && bi % 5 === 2 && d >= 2.6)) {
        const span = NATIVE_VERT ? 32 : 96;
        cam = [
          { t: 0, s: 1.14, x: r3(clamp(fx - span, 260, 1660)), y: fy, sx: 960, sy: 540 },
          { t: r3(d), s: 1.18, x: r3(clamp(fx + span, 260, 1660)), y: r3(clamp(fy - 12, 220, 840)), sx: 960, sy: 540, ease: "sine.inOut" },
        ];
      } else if (beat.cam === "pan-l" || (!beat.label && !beat.bubble && bi % 5 === 4 && d >= 2.6)) {
        const span = NATIVE_VERT ? 32 : 96;
        cam = [
          { t: 0, s: 1.14, x: r3(clamp(fx + span, 260, 1660)), y: fy, sx: 960, sy: 540 },
          { t: r3(d), s: 1.18, x: r3(clamp(fx - span, 260, 1660)), y: r3(clamp(fy - 12, 220, 840)), sx: 960, sy: 540, ease: "sine.inOut" },
        ];
      } else if (d >= 1.9 && !beat.label) {
        // Ghost signature 2-step camera punch: brief wide hold -> brisk smooth punch-in onto focal subject -> subtle drift
        const cueRel = clamp((beat.mark?.t ?? beat.bubble?.t ?? beat.plate?.t ?? beat.t0 + 0.42) - beat.t0 - 0.12, 0.22, Math.max(0.28, d - 0.95));
        const punchDur = Math.min(0.68, Math.max(0.38, d - cueRel - 0.25));
        const sPeak = hook ? 1.24 : beat.mark ? 1.26 : 1.19;
        const aimX = beat.mark || beat.bubble ? txRaw : fx;
        const aimY = beat.mark || beat.bubble ? tyRaw : fy;
        cam = [
          { t: 0, s: 1.01, x: 960, y: 540, sx: 960, sy: 540 },
          { t: r3(cueRel), s: 1.025, x: r3((960 + aimX) / 2), y: r3((540 + aimY) / 2), sx: 960, sy: 540 },
          { t: r3(cueRel + punchDur), s: sPeak, x: aimX, y: aimY, sx: 960, sy: 540, ease: "power2.inOut" },
          { t: r3(d), s: r3(sPeak + 0.03), x: aimX, y: aimY, sx: 960, sy: 540 },
        ];
      } else {
        const sEnd = r3(Math.min(1.18, 1.02 + (hook ? 0.038 : 0.025) * d));
        cam = [
          { t: 0, s: 1.01, x: 960, y: 540, sx: 960, sy: 540 },
          { t: r3(d), s: sEnd, x: fx, y: fy, sx: 960, sy: 540, ease: "power1.inOut" },
        ];
      }
      const bw = NATIVE_VERT ? 105 : 165;
      const panelBoxes = [
        {
          n: "__subj",
          l: r3(fx - bw),
          r: r3(fx + bw),
          t: r3(Math.max(90, fy - 170)),
          b: r3(Math.min(1020, fy + 220)),
          fb: {
            l: r3(fx - bw * 0.55),
            r: r3(fx + bw * 0.55),
            t: r3(Math.max(100, fy - 155)),
            b: r3(Math.max(180, fy - 25)),
          },
        },
      ];
      const inBeat = (o) => o && o.t >= beat.t0 - 0.001 && o.t < t1;
      const tags = inBeat(beat.tag) ? [["g", beat.tag.text, beat.tag.sub || "", beat.tag.t, beat.tag.corner || "tl"]] : [];
      let labels = [];
      if (inBeat(beat.label)) {
        const tx = r3(stageX(clamp(anc.targetX ?? anc.focusX ?? 52, 16, 84)));
        const ty = r3(stageY(clamp(anc.targetY ?? 44, 20, 78)));
        const side = anc.boxX !== undefined ? (anc.boxX < (anc.targetX ?? 50) ? "right" : "left") : tx > 960 ? "right" : "left";
        labels = [["l", beat.label.text, beat.label.sub || "", beat.label.t, [tx, ty], side]];
      }
      let plates = [];
      if (inBeat(beat.plate)) {
        const px = VERT ? 960 : anc.boxX !== undefined ? r3(stageX(clamp(anc.boxX, 22, 78))) : fx < 960 ? 1320 : 600;
        const py = VERT ? RULE.vertPlateY : anc.boxY !== undefined ? r3(stageY(clamp(anc.boxY, 15, 34))) : 185;
        plates = [["p", beat.plate.text, beat.plate.sub || "", beat.plate.t, [px, py], null]];
      }
      let bubbles = [];
      if (inBeat(beat.bubble)) {
        const mx = r3(stageX(clamp(anc.targetX ?? anc.focusX ?? 50, 18, 82)));
        const my = r3(stageY(clamp(anc.targetY ?? Math.max(24, (anc.focusY ?? 46) - 6), 20, 72)));
        bubbles = [["b", beat.bubble.text, beat.bubble.t, mx <= 960 ? "r" : "l", [mx, my]]];
      }
      const hasExactMarkTarget = beat.mark?.x !== undefined || anc.targetX !== undefined;
      const markObj =
        inBeat(beat.mark) && hasExactMarkTarget
          ? {
              x: r3(stageX(clamp(beat.mark.x ?? anc.targetX ?? 50, 18, 82))),
              y: r3(stageY(clamp(beat.mark.y ?? anc.targetY ?? 48, 20, 80))),
              r: beat.mark.r || 84,
              t: beat.mark.t,
            }
          : undefined;
      const autoFocusSpot =
        inBeat(beat.mark) && !hasExactMarkTarget
          ? [Math.round(fx), Math.round(fy), r3(beat.mark.t)]
          : undefined;
      shots.push({
        ...base,
        kind: "panel",
        id: sid(),
        t0: beat.t0,
        bg: panelKey,
        panelB: beat.panelB,
        flipT: beat.flipT,
        foreshadow: beat.foreshadow,
        weather: beat.weather,
        note: inBeat(beat.note) ? { ...beat.note, side: beat.note.side || (fx < 960 ? "r" : "l") } : undefined,
        mark: markObj,
        focus: autoFocusSpot,
        subToast: inBeat(beat.subToast) ? beat.subToast : undefined,
        contextPill: !VERT ? beat.contextPill : undefined,
        panelBoxes,
        actors: [],
        swaps: [],
        cam,
        tags,
        labels,
        plates,
        bubbles,
        counter: inBeat(beat.counter) ? beat.counter : undefined,
        memory: inBeat(beat.memory) ? beat.memory : undefined,
        poll: beat.poll,
        bar: inBeat(beat.bar) ? beat.bar : undefined,
        dark: Math.min(RULE.darkMax, beat.dark || 0),
        warm: beat.warm,
        cool: beat.cool,
        smoke: beat.smoke,
        flash: beat.flash !== undefined && beat.flash >= beat.t0 && beat.flash < t1 ? beat.flash : undefined,
        roll: beat.shake !== undefined && beat.shake >= beat.t0 && beat.shake < t1 ? { t: beat.shake, deg: (shots.length % 2 ? -1 : 1) * RULE.softRoll, dur: Math.max(0.6, t1 - beat.shake) } : undefined,
        series: !beat.contextPill ? takeSeries(beat.t0) : false,
      });
      return;
    }
    if (beat.kind === "paper" || beat.kind === "map" || beat.kind === "board" || beat.kind === "eyes" || beat.kind === "tv" || beat.kind === "comms" || beat.kind === "records" || beat.kind === "split" || beat.kind === "montage" || beat.kind === "black") {
      shots.push({ ...base, id: sid(), t0: beat.t0, eyes: beat.eyes, paper: beat.paper, map: beat.map, board: beat.board, tv: beat.tv, comms: beat.comms, records: beat.records, split: beat.split, montage: beat.montage, counter: beat.counter, memory: beat.memory, poll: beat.poll, plates: beat.plate ? [["p", beat.plate.text, beat.plate.sub || "", beat.plate.t, [960, 470], null, 90]] : [] });
      return;
    }
    if (beat.kind === "scene" && beat.cast?.length === 1 && RULE.babyRe.test(beat.cast[0].sprite || "")) beat.kind = "bust";
    if (beat.kind === "bust") {
      const pickV = beat.label?.cast ?? beat.bubble?.cast ?? 0;
      const list = VERT ? [(beat.cast || [])[Math.min(pickV, (beat.cast || []).length - 1)]].filter(Boolean) : (beat.cast || []).slice(0, RULE.bustMax);
      if (VERT) {
        if (beat.label) beat.label = { ...beat.label, cast: 0 };
        if (beat.bubble) beat.bubble = { ...beat.bubble, cast: 0 };
      }
      const two = list.length > 1;
      const key = list.map((c) => c.sprite).join("+");
      const bRepeat = lastBust.sprite === key && lastBust.t1 >= beat.t0 - 0.05;
      const bStep = bRepeat ? (lastBust.step || 0) + 1 : 0;
      lastBust = { sprite: key, t1, step: bStep };
      const xs = VERT ? [960] : two ? RULE.twoXs.slice(0, list.length) : [960];
      const hOf = (n) => Math.min(RULE.babyRe.test(n) ? RULE.babyH * (VERT ? RULE.vertBust : 1) : RULE.bustH * (VERT ? RULE.vertBust : two ? RULE.twoScale : 1), meta(n).h * RULE.bustNativeMax);
      const hs = list.map((c) => hOf(c.sprite)), hm = Math.min(...hs);
      const acts = list.map((c, i) => ({
        sprite: c.sprite,
        x: xs[i],
        y: r3(1080 + (two ? hm : hs[i]) * (RULE.babyRe.test(c.sprite) ? RULE.babySink : RULE.bustSink)),
        h: two ? hm : hs[i],
        shadow: false,
        allow: true,
        ...(c.enter && c.enter.t > beat.t0 + 0.05 && c.enter.t < t1 ? { enter: { t: r3(c.enter.t), kind: "slide", from: xs[i] >= 960 ? 1 : -1 } } : {}),
        ...(c.ghost ? { ghost: true } : {}),
        ...(c.dir ? { dir: c.dir } : { dir: xs[i] < 960 ? "r" : xs[i] > 960 ? "l" : undefined }),
      }));
      const bustSwaps = list.flatMap((c, i) =>
        (c.swap || [])
          .filter((sw) => sw.t >= beat.t0 && sw.t < t1 && plan.sprites[sw.sprite])
          .map((sw) => {
            const h2 = two ? hm : hOf(sw.sprite);
            return {
              from: c.sprite,
              to: sw.sprite,
              t: r3(sw.t),
              x: acts[i].x,
              y: r3(1080 + h2 * (RULE.babyRe.test(sw.sprite) ? RULE.babySink : RULE.bustSink)),
              h: r3(h2),
              dir: acts[i].dir,
              anchorX: 0.5,
            };
          }),
      );
      const bx = two ? 960 : xs[0], bSide = bx < 960 ? 1 : bx > 960 ? -1 : (bi % 2 ? 1 : -1);
      const px = two ? 960 : bx < 960 ? 1420 : bx > 960 ? 500 : (bi % 2 ? 360 : 1560);
      const d = t1 - beat.t0, rate = beat.cam === "pull" ? -RULE.pullRate : hook ? RULE.hookPush : RULE.push;
      const near = beat.frame === "close" && !two && !VERT && !beat.plate && !beat.tag && !beat.label && !beat.bubble && !beat.endCard && !RULE.babyRe.test(acts[0].sprite) ? Math.min(RULE.bustClose, (meta(acts[0].sprite).h * RULE.bustCloseNative) / acts[0].h) : 1;
      const zoom = near >= RULE.bustCloseMin ? near : 1, nfb = faceBox(acts[0].sprite, acts[0].x, acts[0].y, acts[0].h, acts[0].dir, 0.5).fb;
      const [cx, cy, csy] = zoom > 1 ? [r3((nfb.l + nfb.r) / 2), r3((nfb.t + nfb.b) / 2), RULE.bustCloseY] : [960, 540, 540];
      const s0 = zoom * (rate < 0 ? RULE.bustS * (1 + Math.abs(rate) * d) : RULE.bustS), s1 = zoom * (rate < 0 ? RULE.bustS : RULE.bustS * (1 + rate * d));
      const icon = beat.plate ? iconOf(plan, beat.plate.text) : null;
      const lab = beat.label ? acts[Math.min(acts.length - 1, beat.label.cast || 0)] : null;
      const bub = beat.bubble ? acts[Math.min(acts.length - 1, beat.bubble.cast || 0)] : null;
      const mouth = (a) => {
        const { fb } = faceBox(a.sprite, a.x, a.y, a.h, a.dir, 0.5);
        return [r3((fb.l + fb.r) / 2), r3(fb.t + (fb.b - fb.t) * 0.78)];
      };
      shots.push({ ...base, kind: "scene", bust: true, soft: !beat.blur, fg: beat.fg, id: sid(), t0: beat.t0, bg: beat.bg, blur: !!beat.blur, actors: acts, swaps: bustSwaps, counter: beat.counter, memory: beat.memory, poll: beat.poll, ruler: beat.ruler, cam: [{ t: 0, s: r3(s0), x: cx, y: cy, sx: 960, sy: csy }, { t: r3(d), s: r3(s1), x: r3(cx + bSide * 1920 * RULE.pan * d), y: r3(cy - 1080 * RULE.panY * d), sx: 960, sy: csy }], glowAt: beat.blur ? { x: bx, y: 470, r: 440, color: beat.cool ? "140,170,240" : "255,170,90", t: beat.t0 } : undefined, tags: beat.tag ? [["g", beat.tag.text, beat.tag.sub || "", beat.tag.t, beat.tag.corner || "tl"]] : [], labels: lab ? [["l", beat.label.text, beat.label.sub || "", beat.label.t, lab.sprite, "up"]] : [], plates: beat.plate && !icon ? [["p", beat.plate.text, beat.plate.sub || "", beat.plate.t, VERT ? [960, RULE.vertPlateY] : [px, RULE.bustPlateY], null]] : [], icons: icon ? [[icon.sprite, beat.plate.t, bStep % 2 ? "r" : "l", beat.plate.text, icon.cross]] : [], bubbles: bub ? [["b", beat.bubble.text, beat.bubble.t, bub.dir || "r", mouth(bub)]] : [], dark: Math.min(RULE.darkMax, beat.dark || 0), warm: beat.warm, cool: beat.cool, flash: beat.flash, series: takeSeries(beat.t0), subject: acts[0]?.sprite || null });
      if (hook) hookShots.push(shots[shots.length - 1]);
      return;
    }
    if (beat.kind === "scene" && beat.stage === "waist" && !beat.silhouette) {
      const rawList = (beat.cast || []).filter((c) => ["person", "bust"].includes(plan.sprites[c.sprite]?.kind));
      const refCast = beat.label ? beat.cast[beat.label.cast] : beat.bubble ? beat.cast[beat.bubble.cast] : null;
      const list = VERT && rawList.length > 2 && refCast && rawList.includes(refCast) && !rawList.slice(0, 2).includes(refCast)
        ? [rawList[0], refCast]
        : VERT ? rawList.slice(0, 2) : rawList.slice(0, 3);
      if (list.length >= 1) {
        const hasSidePlate = !VERT && list.length === 1 && beat.plate && beat.plate.at === null;
        const hasOts = !VERT && beat.fg === "ots";
        const sideX = hasOts ? 1180 : bi % 2 ? 640 : 1280;
        const xs = VERT
          ? list.length === 1 ? [960] : [800, 1120]
          : hasOts
            ? list.length === 1 ? [1180] : list.length === 2 ? [940, 1430] : [820, 1180, 1520]
            : list.length === 1 ? [hasSidePlate ? sideX : 960] : list.length === 2 ? [620, 1300] : [470, 960, 1450];
        const baseTopY = beat.fg === "desk" ? 255 : 275;
        const vScale = VERT ? (list.length > 1 ? 0.74 : 0.86) : list.length === 3 ? 0.9 : 1;
        const acts = list.map((c, i) => {
          const sk = plan.sprites[c.sprite];
          const isBustSp = sk?.kind === "bust";
          const ageK = sk?.heightM && sk.heightM < 1.55 ? clamp(sk.heightM / 1.75, 0.72, 1) : 1;
          const h = isBustSp ? r3(800 * vScale) : r3(1300 * ageK * vScale);
          const y = isBustSp ? r3(1080 + h * RULE.bustSink) : r3(baseTopY + 1300 * vScale);
          const autoDir = hasOts ? "l" : list.length === 1 ? (c.dir || (xs[0] > 960 ? "l" : "r")) : xs[i] < 960 ? "r" : xs[i] > 960 ? "l" : c.dir || "r";
          return {
            sprite: c.sprite,
            x: xs[i],
            y,
            h,
            anchorX: sk?.ann?.foot ?? 0.5,
            shadow: false,
            allow: true,
            dir: autoDir,
            ...(c.enter && c.enter.t > beat.t0 + 0.05 && c.enter.t < t1 ? { enter: { t: r3(c.enter.t), kind: "slide", from: xs[i] >= 960 ? 1 : -1 } } : {}),
            ...(c.ghost ? { ghost: true } : {}),
          };
        });
        const waistSwaps = list.flatMap((c, i) =>
          (c.swap || [])
            .filter((sw) => sw.t >= beat.t0 && sw.t < t1 && plan.sprites[sw.sprite])
            .map((sw) => {
              const sk2 = plan.sprites[sw.sprite];
              const isBust2 = sk2?.kind === "bust";
              const ageK2 = sk2?.heightM && sk2.heightM < 1.55 ? clamp(sk2.heightM / 1.75, 0.72, 1) : 1;
              const h2 = isBust2 ? r3(800 * vScale) : r3(1300 * ageK2 * vScale);
              return { from: c.sprite, to: sw.sprite, t: r3(sw.t), x: acts[i].x, y: isBust2 ? r3(1080 + h2 * RULE.bustSink) : acts[i].y, h: h2, dir: acts[i].dir, anchorX: sk2?.ann?.foot ?? 0.5 };
            }),
        );
        const d = t1 - beat.t0;
        const rate = beat.cam === "pull" ? -RULE.pullRate : hook ? RULE.hookPush : RULE.push;
        const s0 = rate < 0 ? 1.03 * (1 + Math.abs(rate) * d) : 1.02;
        const s1 = rate < 0 ? 1.02 : 1.02 * (1 + rate * d);
        const panDir = bi % 2 ? 1 : -1;
        const plateX = hasSidePlate ? (sideX < 960 ? 1360 : 560) : 960;
        const labIdx = beat.label ? list.findIndex((c) => c === beat.cast[beat.label.cast]) : -1;
        const bubIdx = beat.bubble ? list.findIndex((c) => c === beat.cast[beat.bubble.cast]) : -1;
        const mouth = (a) => {
          const { fb } = faceBox(a.sprite, a.x, a.y, a.h, a.dir, a.anchorX ?? 0.5);
          return [r3((fb.l + fb.r) / 2), r3(fb.t + (fb.b - fb.t) * 0.78)];
        };
        shots.push({
          ...base,
          kind: "scene",
          waist: true,
          soft: true,
          fg: beat.fg,
          id: sid(),
          t0: beat.t0,
          bg: beat.bg,
          blur: false,
          actors: acts,
          swaps: waistSwaps,
          counter: beat.counter,
          memory: beat.memory,
          poll: beat.poll,
          ruler: beat.ruler,
          cam: [
            { t: 0, s: r3(s0), x: 960, y: 540, sx: 960, sy: 540 },
            { t: r3(d), s: r3(s1), x: r3(960 + panDir * 1920 * RULE.pan * 0.65 * d), y: 534, sx: 960, sy: 540 },
          ],
          tags: beat.tag ? [["g", beat.tag.text, beat.tag.sub || "", beat.tag.t, beat.tag.corner || "tl"]] : [],
          labels: beat.label && acts[labIdx] ? [["l", beat.label.text, beat.label.sub || "", beat.label.t, acts[labIdx].sprite, "up"]] : [],
          plates: beat.plate ? [["p", beat.plate.text, beat.plate.sub || "", beat.plate.t, VERT ? [960, RULE.vertPlateY] : [plateX, hasSidePlate ? 360 : 195], null]] : [],
          bubbles: beat.bubble && acts[bubIdx] ? [["b", beat.bubble.text, beat.bubble.t, acts[bubIdx].dir || "r", mouth(acts[bubIdx])]] : [],
          dark: Math.min(RULE.darkMax, beat.dark || 0),
          warm: beat.warm,
          cool: beat.cool,
          smoke: beat.smoke,
          flash: beat.flash,
          series: takeSeries(beat.t0),
          subject: acts[0]?.sprite || null,
        });
        if (hook) hookShots.push(shots[shots.length - 1]);
        return;
      }
    }
    const { actors, subject, A } = layout(beat, plan, refs, report, `b${bi}`);
    const lead = actors.find((a) => a.cast === subject && !a.crowd);
    const insertOk = (n) => {
      const u = inserts[n];
      if (u && (u.count >= RULE.insertMaxUses || beat.t0 - u.t < RULE.insertCallbackGap)) return false;
      inserts[n] = { count: (u?.count || 0) + 1, t: beat.t0 };
      return true;
    };
    if (!beat.keep && lead && lead.kind === "prop" && !isEnvProp(lead.sprite, beat.bg) && !actors.some((a) => !a.back && (a.kind === "person" || a.kind === "animal")) && !insertOk(lead.sprite) && heroBust) {
      report.push([`b${bi}`, "insert_repeat_to_bust", lead.sprite]);
      const d = t1 - beat.t0;
      const rAside = !VERT && !!beat.plate, rDx = (bi % 2 ? 1 : -1) * RULE.bustTextDx, rPx = rDx < 0 ? 1420 : 500;
      shots.push({ ...base, kind: "scene", bust: true, id: sid(), t0: beat.t0, bg: beat.bg, blur: true, actors: [{ sprite: heroBust, x: rAside ? 960 + rDx : 960, y: 1090, h: 1010, shadow: false, allow: true }], cam: [{ t: 0, s: 1.02, x: 960, y: 540 }, { t: r3(d), s: r3(1.02 * (1 + 0.03 * d)), x: 962, y: 480, sx: 960, sy: 480 }], tags: beat.tag ? [["g", beat.tag.text, beat.tag.sub || "", beat.tag.t, beat.tag.corner || "tl"]] : [], plates: beat.plate ? [["p", beat.plate.text, beat.plate.sub || "", beat.plate.t, [rAside ? rPx : 960, 220], null]] : [], dark: Math.min(RULE.darkMax, beat.dark || 0), series: takeSeries(beat.t0) });
      return;
    }
    if (lead && lead.kind === "prop" && !isEnvProp(lead.sprite, beat.bg) && !actors.some((a) => !a.back && (a.kind === "person" || a.kind === "animal"))) {
      const items = [lead, ...actors.filter((a) => a !== lead && RULE.itemKinds.has(a.kind) && !a.crowd && !a.back)].slice(0, RULE.insertMany), d = t1 - beat.t0;
      const asps = items.map((a) => meta(a.sprite).w / meta(a.sprite).h);
      const hs0 = items.map((a, i) => Math.min(RULE.insertH * (items.length > 1 ? RULE.insertTwo : 1), RULE.insertW / asps[i], meta(a.sprite).h * RULE.insertUp));
      const wide = (VERT ? RULE.vertInsertW : items.length > 1 ? RULE.insertTwoW : RULE.insertW) - RULE.insertGap * (items.length - 1);
      const fitK = Math.min(1, wide / hs0.reduce((u, h, i) => u + h * asps[i], 0));
      const hs = hs0.map((h) => r3(h * fitK)), ws = hs.map((h, i) => h * asps[i]), iy = r3(RULE.insertCY + Math.max(...hs) / 2);
      let cx = 960 - (ws.reduce((u, w) => u + w, 0) + RULE.insertGap * (items.length - 1)) / 2;
      const shown = items.map((a, i) => {
        const o = { sprite: a.sprite, x: r3(cx + ws[i] / 2), y: iy, h: hs[i], shadow: false, ...(a.ghost ? { ghost: true } : {}), ...(a.enter && a.enter.t > beat.t0 + 0.05 && a.enter.t < t1 ? { enter: a.enter } : {}) };
        cx += ws[i] + RULE.insertGap;
        return o;
      });
      const one = shown[0];
      const top = [one.x, iy - one.h - RULE.tailGap];
      const inBeat = (o) => o && o.t >= beat.t0 - 0.001 && o.t < t1;
      const sharpDesk = isTableBg(beat.bg);
      shots.push({ ...base, kind: "scene", id: sid(), t0: beat.t0, bg: beat.bg, blur: !sharpDesk, actors: shown, swaps: [], bubbles: [], counter: beat.counter, memory: beat.memory, poll: beat.poll, cam: [{ t: 0, s: 1.0, x: 960, y: 560 }, { t: r3(d), s: r3(1 + (hook ? 0.06 : 0.03) * d), x: 960, y: 600 }], glowAt: { x: 960, y: 640, r: 520, color: "255,190,110", t: beat.t0 }, tags: inBeat(beat.tag) ? [["g", beat.tag.text, beat.tag.sub || "", beat.tag.t, beat.tag.corner || "tl"]] : [], labels: inBeat(beat.label) ? [["l", beat.label.text, beat.label.sub || "", beat.label.t, lead.sprite, "up"]] : [], plates: inBeat(beat.plate) ? [["p", beat.plate.text, beat.plate.sub || "", beat.plate.t, [960, VERT ? RULE.vertPlateY : 200], beat.plate.at === lead.cast ? top : null]] : [], dark: beat.dark ? Math.min(RULE.darkMax, beat.dark) : 0, flash: beat.flash, endCard: beat.endCard, series: takeSeries(beat.t0) });
      return;
    }
    const people = actors.filter((a) => !a.crowd && TURNS.has(a.kind));
    const cuts = people.length >= 2 ? cutTimes(beat, t1, onsets, hook) : [beat.t0];
    const ends = cuts.map((c, i) => (i + 1 < cuts.length ? cuts[i + 1] : t1));
    for (const o of [beat.tag, beat.label, beat.plate, beat.bubble]) {
      if (!o) continue;
      const i = cuts.findIndex((c, k) => o.t >= c - 0.001 && o.t < ends[k]);
      if (i < 0 || ends[i] - o.t >= RULE.textLead) continue;
      o.t = i + 1 < cuts.length && ends[i + 1] - cuts[i + 1] >= RULE.textLead ? cuts[i + 1] + 0.05 : Math.max(cuts[i] + 0.05, ends[i] - RULE.textLead);
    }
    const frames = framings(beat, cuts.length);
    const D = t1 - beat.t0;
    const subj0 = actors.find((a) => a.cast === subject && !a.crowd);
    const personFor = subj0 && subj0.kind === "prop" ? actors.filter((a) => !a.crowd && a.kind === "person").sort((u, v) => v.h - u.h)[0] : null;
    const subjA0 = personFor || subj0;
    const heroA = heroId ? actors.find((a) => !a.crowd && a.kind === "person" && personOf(a.sprite) === heroId) : null;
    cuts.forEach((c0, ci) => {
      const subjA = ci === 0 ? subjA0 : people[(people.indexOf(subjA0) + ci) % people.length];
      const c1 = ci + 1 < cuts.length ? cuts[ci + 1] : t1, d = c1 - c0;
      const shot = { kind: "scene", id: sid(), t0: r3(c0), bg: beat.bg, actors: [], tags: [], labels: [], plates: [], bubbles: [], swaps: [] };
      for (const a of actors) {
        const off = a.move ? (a.move * (c0 - beat.t0)) / D : 0;
        const one = {
          sprite: a.sprite,
          x: a.x + off,
          y: a.y,
          h: a.h,
          anchorX: a.anchorX,
          ...(a.dir ? { dir: a.dir } : {}),
          ...(a.crowd ? { crowd: true } : {}),
          ...(a.ghost ? { ghost: true } : {}),
          ...(a.enter && a.enter.t > c0 + 0.03 && a.enter.t < c1 ? { enter: a.enter } : {}),
        };
        if (a.move) one.move = { dx: r3((a.move * d) / D), t: r3(c0 + 0.02), dur: r3(Math.max(0.3, d - 0.04)), bob: a.kind === "animal" ? 12 : 5 };
        for (const sw of a.swap || []) if (sw.t >= c0 && sw.t < c1) {
          const h2 = personHeight(plan, refs, sw.sprite, a.base ?? a.h, a.pxm ?? (a.base ?? a.h) / 1.75);
          const p2 = plan.sprites[sw.sprite]?.ann?.pad || 0;
          shot.swaps.push({ from: a.sprite, to: sw.sprite, t: r3(sw.t), x: one.x, y: one.y - (a.pad || 0) * a.h + p2 * h2, h: r3(h2), dir: a.dir, anchorX: plan.sprites[sw.sprite]?.ann?.foot ?? 0.5 });
        }
        shot.actors.push(one);
      }
      const offAt = (t) => (subjA?.move ? (subjA.move * (t - beat.t0)) / D : 0);
      const offHero = (t) => (heroA?.move ? (heroA.move * (t - beat.t0)) / D : 0);
      const sp0 = subjA && subjectPoint(subjA, offAt(c0)), sp1 = subjA && subjectPoint(subjA, offAt(c1));
      const lookKey = `${beat.bg}|${actors.filter((o) => !o.crowd).map((o) => o.sprite).sort().join(",")}`;
      const repeat = lookKey === lastLook.key;
      const side = repeat ? -lastLook.side : sp0 && sp0.bx < 960 ? -1 : 1;
      const capS = Math.min(RULE.close, ...actors.filter((o) => !o.crowd && o.h > 0).map((o) => (meta(o.sprite).h * RULE.maxUp) / o.h));
      shot.cam = cameraFor(frames[ci], d, hook, sp0, sp1, actors, { side, cap: capS, person: !!subjA && (subjA.kind === "person" || subjA.kind === "animal"), motion: beat.cam === "pull" ? "pull" : RULE.motionCycle[motionN++ % RULE.motionCycle.length] });
      if (beat.label && beat.label.t < c1) shot.cam = shot.cam.map((k) => ({ ...k, s: r3(Math.min(k.s, RULE.labelZoom)) }));
      if (VERT) shot.cam = shot.cam.map((k, i) => ({ ...k, s: r3(Math.max(k.s, VERT_S * (1 + i * RULE.push * d))), x: r3((sp0 ? sp0.bx : 960) + (i ? 1920 * RULE.pan * d * 0.3 : 0)), y: r3(sp0 ? clamp(sp0.by, 400, 700) : 540), sx: 960, sy: 540 }));
      lastLook = { key: lookKey, side, frame: frames[ci], end: (({ t, ...k }) => k)(shot.cam[shot.cam.length - 1]) };
      const topAt = (k, wy) => clamp((k.sy ?? 540) - k.s * k.y, 1080 - 1080 * k.s, 0) + k.s * wy;
      const headCut = (o) => {
        if (plan.sprites[o.sprite]?.kind !== "person" || (subjA && o.sprite === subjA.sprite)) return false;
        const { fb } = faceBox(o.sprite, o.x, o.y, o.h, o.dir, o.anchorX ?? 0.5);
        return shot.cam.some((k) => topAt(k, fb.t) < -RULE.cutGap && topAt(k, fb.b) > 0);
      };
      if (heroA && heroA !== subjA) {
        const hb = boxOf({ ...heroA, x: heroA.x + offHero(c0) });
        const seen = (k) => {
          const x0 = clamp((k.sx ?? 960) - k.s * k.x, 1920 - 1920 * k.s, 0), y0 = clamp((k.sy ?? 540) - k.s * k.y, 1080 - 1080 * k.s, 0);
          const l = x0 + k.s * hb.l, r = x0 + k.s * hb.r, t = y0 + k.s * hb.t, b = y0 + k.s * hb.b;
          return (Math.max(0, Math.min(1920, r) - Math.max(0, l)) * Math.max(0, Math.min(1080, b) - Math.max(0, t))) / Math.max(1, (r - l) * (b - t));
        };
        if (shot.cam.some((k) => seen(k) < RULE.heroVisible)) {
          const boxes = [hb, ...(subjA ? [boxOf(subjA)] : [])];
          const L = Math.min(...boxes.map((b) => b.l)), R = Math.max(...boxes.map((b) => b.r)), T = Math.min(...boxes.map((b) => b.t)), B = Math.max(...boxes.map((b) => b.b));
          const sc = clamp(Math.min(1700 / Math.max(1, R - L), 950 / Math.max(1, B - T)), 1, RULE.medium);
          shot.cam = [{ t: 0, s: r3(sc), x: r3((L + R) / 2), y: r3((T + B) / 2), sx: 960, sy: 540 }, { t: r3(d), s: r3(sc * (1 + RULE.push * d)), x: r3((L + R) / 2), y: r3((T + B) / 2), sx: 960, sy: 540 }];
          report.push([shot.id, "hero_reframed", heroA.sprite]);
        }
      }
      const cut = new Set(shot.actors.filter(headCut).map((o) => o.sprite));
      if (cut.size) {
        shot.actors = shot.actors.filter((o) => !cut.has(o.sprite));
        shot.swaps = shot.swaps.filter((w) => !cut.has(w.from));
      }
      const inside = (t) => t >= c0 - 0.001 && t < c1;
      if (beat.tag && inside(beat.tag.t)) shot.tags.push(["g", beat.tag.text, beat.tag.sub || "", beat.tag.t, beat.tag.corner || "tl"]);
      if (beat.label && inside(beat.label.t) && actors[beat.label.cast] && !actors[beat.label.cast].crowd) {
        const la = actors.find((a) => a.cast === beat.label.cast && !a.crowd);
        if (la && ["person", "bust"].includes(la.kind)) shot.labels.push(["l", beat.label.text, beat.label.sub || "", beat.label.t, la.sprite, "up"]);
      }
      if (beat.plate && inside(beat.plate.t)) {
        const ta = typeof beat.plate.at === "number" ? actors.find((a) => a.cast === beat.plate.at && !a.crowd) : null;
        const target = ta && !["person", "bust"].includes(ta.kind) ? [ta.x, ta.y - ta.h - 30] : null;
        const c = camState(shot.cam.map((k) => ({ t: k.t, s: k.s, tx: k.x, ty: k.y, sx: k.sx ?? 960, sy: k.sy ?? 540 })), c0, beat.plate.t);
        const toScreen = (w) => [c.x + c.s * w[0], c.y + c.s * w[1]];
        const subjX = sp0 ? toScreen([sp0.fx, sp0.fy])[0] : 960;
        const zone = A.free.map((z) => [(z[0] + z[2]) / 2, (z[1] + z[3]) / 2]).filter((w) => {
          const [sx, sy] = toScreen(w);
          return sx > 300 && sx < 1620 && sy > 110 && sy < 620;
        }).sort((u, v) => Math.abs(toScreen(v)[0] - subjX) - Math.abs(toScreen(u)[0] - subjX))[0];
        const want = VERT ? [960, RULE.vertPlateY] : zone ? toScreen(zone) : target ? [clamp(c.x + c.s * target[0] < 960 ? 1300 : 620, 300, 1620), 230] : [960, 210];
        shot.plates.push(["p", beat.plate.text, beat.plate.sub || "", beat.plate.t, [r3((want[0] - c.x) / c.s), r3((want[1] - c.y) / c.s)], target]);
      }
      if (beat.bubble && inside(beat.bubble.t)) {
        const ba = actors.find((a) => a.cast === beat.bubble.cast && !a.crowd);
        if (ba) {
          const p = subjectPoint(ba, ba.move ? (ba.move * (beat.bubble.t - beat.t0)) / D : 0);
          shot.bubbles.push(["b", beat.bubble.text, beat.bubble.t, ba.dir || "r", [r3(p.fx), r3(p.fb.t + (p.fb.b - p.fb.t) * 0.78)]]);
        }
      }
      const named = beat.focusT ?? beat.label?.t;
      if (sp0 && named !== undefined && inside(named) && frames[ci] !== "wide") shot.focusOn = { sprite: subjA.sprite, t: r3(named), out: r3(Math.min(c1 - 0.05, named + RULE.focusHold)) };
      if (beat.dark) shot.dark = Math.min(RULE.darkMax, beat.dark);
      if (beat.warm) shot.warm = true;
      if (beat.cool) shot.cool = true;
      if (beat.smoke) shot.smoke = true;
      if (beat.fg) shot.fg = beat.fg;
      if (beat.silhouette) shot.silhouette = beat.silhouette;
      if (beat.flash !== undefined && inside(beat.flash)) shot.flash = beat.flash;
      if (beat.shake !== undefined && inside(beat.shake)) shot.roll = { t: beat.shake, deg: (shots.length % 2 ? -1 : 1) * RULE.softRoll, dur: Math.max(0.6, c1 - beat.shake) };
      else if ((beat.dark || 0) >= 0.25 || frames[ci] === "pull") shot.roll = { t: c0, deg: (shots.length % 2 ? -1 : 1) * 1.2, dur: d };
      if (beat.bar && inside(beat.bar.t)) shot.bar = beat.bar;
      if (beat.counter && inside(beat.counter.t)) shot.counter = beat.counter;
      if (beat.memory && inside(beat.memory.t)) shot.memory = beat.memory;
      if (beat.poll && ci === 0) shot.poll = beat.poll;
      if (beat.ruler && ci === 0) shot.ruler = beat.ruler;
      if (beat.endCard && ci === cuts.length - 1) shot.endCard = beat.endCard;
      if (!shot.actors.some((a) => !a.crowd)) {
        const back = subjA || heroA;
        if (back) {
          shot.actors.push({ sprite: back.sprite, x: back.x, y: back.y, h: back.h, anchorX: back.anchorX, ...(back.dir ? { dir: back.dir } : {}) });
          report.push([shot.id, "empty_restored", back.sprite]);
        }
      }
      shot.series = takeSeries(c0);
      shot.subject = sp0 ? subjA.sprite : null;
      shots.push(shot);
      if (hook && shot.actors.length) hookShots.push(shot);
    });
  });
  const events = shapeEvents(plan, shots);
  events.report = report;
  return events;
};
