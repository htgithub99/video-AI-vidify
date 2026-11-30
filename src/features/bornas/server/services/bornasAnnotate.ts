import fs from "fs";
import os from "os";
import path from "path";
import _ from "lodash";
import { runMotionAi } from "../../../motion/server/services/motionStoryService.js";
import { reupExec } from "../../../reup/server/services/reupAiService.js";
import { BORNAS_ANN, BORNAS_LIMITS, BORNAS_POSTURES, BORNAS_SCALE, BORNAS_SCALE_CHECK } from "../../constants/bornasConfig.js";
import { BORNAS_ARTIFACT, BORNAS_PROMPT } from "../../constants/bornasPrompts.js";
import { BORNAS_LOG } from "../../constants/bornasServerText.js";
import type { BornasAiSettings, BornasBgAnn, BornasFace, BornasPosture, BornasSeat, BornasSpriteAnn } from "../../types/bornas.js";
import { readJson, runKitPy, writeJson } from "./bornasTools.js";
type Log = (text: string, level?: "info" | "warn" | "error") => void;
type Obj = Record<string, unknown>;
export interface AnnSprite {
  name: string;
  png: string;
  kind: string;
  want?: string;
  edge?: boolean;
}
const WHOLE_EXEMPT = /bust|sit|kneel|crouch|lying|lie|fallen|dead|ride|riding|mounted|swim|write|desk|wheelchair|bed/i;
const INTENTIONAL_FURNITURE = /sit|write|desk|wheelchair|armchair|chair|bench|lying|lie|sick|bed|cot|cradle/i;
const GHOST_ARTIFACT_RE = /\b(?:disembodied|floating|ghostly|translucent)\s+(?:hand|arm|head|spirit)\b/i;
const TABLETOP_NAME_RE = /(?:tabletop|desk_top|wood_table|parchment_map|map_table|altar_top)/i;
const PHYSICAL_KEEPSAKE_RE = /(?:^|_)(?:medal|badge|cross|coin|ring|seal|stamp|emblem|crest|dog_tag|watch|compass|vial|capsule|key|pass|card|order|ribbon|crown|baton|locket|pendant|brooch)(?:_|$)/i;
export const bornasBadAnn = (a: BornasSpriteAnn, name = "", kind = ""): boolean => {
  const isBust = kind === "bust" || /_b_(?:r|l|talk|fierce|shock|smile)(?:_[rl])?$/i.test(name);
  const badIcon = a.place === "icon" && !PHYSICAL_KEEPSAKE_RE.test(name);
  return badIcon || a.double || (!isBust && a.cut) || a.mismatch === true || (!isBust && a.partial === true) || GHOST_ARTIFACT_RE.test(a.is || "") || (a.furniture === true && !INTENTIONAL_FURNITURE.test(name));
};
export interface AnnBg {
  name: string;
  png: string;
}
interface Measured {
  aspect: number;
  foot: number;
  pad: number;
  face?: BornasFace;
  mouth?: [number, number];
  suspect?: string[];
  empty?: boolean;
}
const PLACES = ["ground", "wall", "table", "hand", "icon"];
const PEOPLE = new Set(["person", "bust"]);
const num = (v: unknown): number | null => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const workDir = (): string => fs.mkdtempSync(path.join(os.tmpdir(), BORNAS_ANN.TMP_PREFIX));
const lastJson = <T>(text: string, fallback: T): T => {
  try {
    return JSON.parse(_.last(text.trim().split(/\r?\n/)) || "") as T;
  } catch {
    return fallback;
  }
};
const headFace = (head: [number, number], aspect: number, isBust = false, fallback?: BornasFace): BornasFace => {
  // Never inflate full-body face height to 0.28 on wide sprites (aspect >= 0.8), which caused personHeight() to shrink characters by 50%!
  const fh = isBust ? 0.34 : aspect < 1.25 ? 0.14 : 0.22;
  const fw = _.clamp((fh / Math.max(0.35, aspect)) * 0.85, 0.08, 0.45);
  const rawX = _.clamp(head[0] / 100, fw / 2, 1 - fw / 2);
  const maxHeadY = isBust ? 0.55 : aspect > 1.25 ? 0.55 : 0.32;
  const rawY = _.clamp(head[1] / 100, fh / 2, maxHeadY);
  // If Python pixel-contour face box is already in the upper head region and valid, blend or prefer its horizontal bounds so arrows never point into empty space.
  if (fallback && fallback.t < 0.28 && fallback.b - fallback.t >= 0.08 && fallback.b - fallback.t <= (isBust ? 0.52 : 0.24)) {
    return fallback;
  }
  return { l: _.round(rawX - fw / 2, 4), r: _.round(rawX + fw / 2, 4), t: _.round(Math.max(0, rawY - fh / 2), 4), b: _.round(Math.min(1, rawY + fh / 2), 4) };
};
export const annotateSprites = async (list: AnnSprite[], ai: BornasAiSettings, log: Log, signal?: AbortSignal): Promise<Record<string, BornasSpriteAnn>> => {
  if (!list.length) return {};
  log(BORNAS_LOG.ANN_SPRITES(list.length));
  const dir = workDir();
  try {
    const manifest = path.join(dir, "m.json");
    writeJson(manifest, list);
    const measuredFile = path.join(dir, "measured.json");
    await runKitPy("annotate.py", ["measure", manifest, measuredFile], log, signal);
    const measured = readJson<Record<string, Measured>>(measuredFile, {});
    const usable = list.filter((s) => measured[s.name] && !measured[s.name].empty);
    writeJson(
      manifest,
      usable.map((s) => ({ ...s, face: measured[s.name].face })),
    );
    const sheets = lastJson<{ file: string; names: string[]; start: number }[]>(await runKitPy("annotate.py", ["sprites", manifest, path.join(dir, "sheet")], log, signal), []);
    const answers = new Map<string, Obj>();
    for (const batch of _.chunk(sheets, BORNAS_LIMITS.AI_IMAGES)) {
      const res = (await runMotionAi(
        BORNAS_PROMPT.SPRITE_REVIEW(
          batch.map((b) => ({ start: b.start, count: b.names.length })),
          batch.flatMap((b) => b.names.map((n, k) => ({ n: b.start + k, want: usable.find((u) => u.name === n)?.want || n.replace(/^[a-z0-9_]+__/, "").replace(/_/g, " ") }))),
        ),
        BORNAS_ARTIFACT.SPRITE_REVIEW,
        reupExec(ai.visionAi),
        signal,
        (line) => line && log(line),
        batch.map((b, i) => ({ name: `sheet_${i + 1}.jpg`, mimeType: "image/jpeg", path: b.file })),
      ).catch(() => undefined)) as { items?: Obj[] } | undefined;
      const byN = new Map((res?.items || []).map((it) => [Number(it.n), it]));
      for (const b of batch) b.names.forEach((n, k) => byN.has(b.start + k) && answers.set(n, byN.get(b.start + k)!));
    }
    const out: Record<string, BornasSpriteAnn> = {};
    for (const s of usable) {
      const m = measured[s.name];
      const a = answers.get(s.name);
      if (!a) continue;
      const people = PEOPLE.has(s.kind);
      const isBust = s.kind === "bust";
      const head = Array.isArray(a.head) && a.head.length === 2 ? ([Number(a.head[0]), Number(a.head[1])] as [number, number]) : null;
      const pyFaceValid = !!m.face && (!m.suspect || !m.suspect.length);
      const face = people ? ((a.face_ok === true || pyFaceValid) && m.face ? m.face : head ? headFace(head, m.aspect, isBust, m.face) : m.face) : undefined;
      const hasIntentionalFurniture = INTENTIONAL_FURNITURE.test(s.name);
        const rawPlace = PLACES.includes(String(a.place)) ? String(a.place) : "ground";
        const resolvedPlace = rawPlace === "icon" && PHYSICAL_KEEPSAKE_RE.test(s.name) ? "table" : rawPlace;
        out[s.name] = {
          v: BORNAS_ANN.VERSION,
          foot: m.foot,
          pad: m.pad,
          aspect: m.aspect,
          ...(face ? { face, mouth: [_.round((face.l + face.r) / 2, 4), _.round(face.t + (face.b - face.t) * 0.78, 4)] as [number, number] } : {}),
          place: resolvedPlace as BornasSpriteAnn["place"],
        facing: a.facing === "l" ? "l" : "r",
        text: a.text === true,
        double: a.double === true,
        cut: isBust ? false : Boolean(s.edge) || a.cut === true || (s.kind === "person" && !!face && m.aspect <= BORNAS_ANN.LIE_ASPECT && face.b - face.t > BORNAS_ANN.BUST_FACE),
        mismatch: a.match === false,
        partial: !isBust && s.kind === "person" && a.whole === false && !WHOLE_EXEMPT.test(s.name),
        furniture: s.kind === "person" && !s.name.includes("__") && a.furniture === true && !hasIntentionalFurniture,
        aims: a.aims === true,
        ...(BORNAS_POSTURES.includes(a.posture as BornasPosture) ? { posture: (hasIntentionalFurniture && /sit|write|desk|wheelchair/.test(s.name) ? "stand" : a.posture) as BornasPosture } : {}),
        flat: a.flat === true,
        ...(typeof a.group === "string" && a.group.trim() ? { group: String(a.group).trim().toLowerCase().slice(0, 40) } : {}),
        ...(typeof a.is === "string" ? { is: String(a.is).slice(0, 80) } : {}),
      };
    }
    const bad = Object.entries(out)
      .filter(([k, v]) => bornasBadAnn(v, k, usable.find((u) => u.name === k)?.kind))
      .map(([k]) => k);
    log(BORNAS_LOG.ANN_SPRITES_DONE(Object.keys(out).length, bad.length));
    return out;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
};
const horizonOf = (raw: Obj, ground: [number, number, number]): number | null => {
  const top = Math.min(...ground) - BORNAS_SCALE.GROUND_GAP;
  const fromRefs = (Array.isArray(raw.refs) ? raw.refs : [])
    .map((r) => r as Obj)
    .flatMap((r) => {
      const size = BORNAS_SCALE.REFS[String(r.k || "")];
      const t = num(r.top),
        b = num(r.bottom);
      return size && t !== null && b !== null && b - t >= BORNAS_SCALE.MIN_PX ? [b - ((b - t) * BORNAS_SCALE.EYE_M) / size] : [];
    });
  const seen = num(raw.horizon);
  const marks = [...fromRefs, ...(seen !== null ? [seen] : [])].filter((h) => h > BORNAS_SCALE.HORIZON_MIN && h < top);
  if (!marks.length) return null;
  const sorted = _.sortBy(marks);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.ceil((sorted.length - 1) / 2)]) / 2;
};
const cleanBg = (raw: Obj, free: [number, number, number, number][], lineHz: number | null): BornasBgAnn | undefined => {
  const sea = num(raw.water);
  const g = (Array.isArray(raw.ground) ? raw.ground : []).map(num);
  if (!g.some((v) => v !== null && v >= BORNAS_ANN.GROUND_MIN && v <= BORNAS_ANN.GROUND_MAX) && sea !== null && sea >= BORNAS_ANN.GROUND_MIN && sea <= BORNAS_ANN.GROUND_MAX) g.splice(0, g.length, sea, sea, sea);
  const known = g.filter((v): v is number => v !== null && v >= BORNAS_ANN.GROUND_MIN && v <= BORNAS_ANN.GROUND_MAX);
  if (!known.length) return undefined;
  // Clamp walkable ground to the foreground road/floor plane (y >= 835..925) so characters stay clear of distant horizons and bottom subtitles.
  const fgFloor = sea === null ? 835 : BORNAS_ANN.GROUND_MIN;
  const ground = [0, 1, 2].map((i) => {
    const v = g[i];
    const rawG = v !== null && v !== undefined && v >= BORNAS_ANN.GROUND_MIN && v <= BORNAS_ANN.GROUND_MAX ? v : _.mean(known);
    return Math.round(_.clamp(rawG, fgFloor, 925));
  }) as [number, number, number];
  const p = (Array.isArray(raw.person) ? raw.person : []).map(num);
  const okP = p.filter((v): v is number => v !== null && v >= BORNAS_ANN.PERSON_MIN && v <= BORNAS_ANN.PERSON_MAX);
  const person = [0, 1, 2].map((i) => {
    const v = p[i];
    const rawP = Math.round(v !== null && v !== undefined && v >= BORNAS_ANN.PERSON_MIN && v <= BORNAS_ANN.PERSON_MAX ? v : okP.length ? _.mean(okP) : BORNAS_ANN.PERSON_DEFAULT);
    return _.clamp(rawP, BORNAS_ANN.PERSON_MIN, BORNAS_ANN.PERSON_MAX);
  }) as [number, number, number];
  const triple = (v: unknown): [number, number, number] | null => {
    const t = Array.isArray(v) ? v.map(num) : [];
    return t.length >= 3 && t.slice(0, 3).every((x) => x !== null) ? (t.slice(0, 3) as [number, number, number]) : null;
  };
  const spots = (Array.isArray(raw.spots) ? raw.spots : [])
    .map(triple)
    .filter((t): t is [number, number, number] => !!t && t[0] >= 120 && t[0] <= 1800 && t[1] >= BORNAS_ANN.GROUND_MIN && t[1] <= 980 && t[2] >= 180 && t[2] <= 900)
    .map((t) => [t[0], Math.round(_.clamp(t[1], fgFloor, 925)), _.clamp(Math.round(t[2]), BORNAS_ANN.PERSON_MIN, BORNAS_ANN.PERSON_MAX)] as [number, number, number])
    .slice(0, 6);
  const walls = (Array.isArray(raw.walls) ? raw.walls : [])
    .map(triple)
    .filter((t): t is [number, number, number] => !!t && t[1] > t[0] && t[2] > 80 && t[2] < 1000)
    .slice(0, 4);
  const table = triple(raw.table);
  const water = num(raw.water);
  const seats = (Array.isArray(raw.seats) ? raw.seats : [])
    .map((x) => x as Obj)
    .map((x) => ({ k: String(x.k || ""), x0: num(x.x0), x1: num(x.x1), y: num(x.y) }))
    .filter((x): x is BornasSeat => BORNAS_ANN.SEATS.includes(x.k as (typeof BORNAS_ANN.SEATS)[number]) && x.x0 !== null && x.x1 !== null && x.y !== null && x.x1 - x.x0 > 40 && x.y > 200 && x.y < 1075)
    .slice(0, 4);
  const r4 = Array.isArray(raw.rails) ? raw.rails.map(num) : [];
  const rails = r4.length >= 4 && r4.slice(0, 4).every((x) => x !== null) ? (r4.slice(0, 4) as [number, number, number, number]) : null;
  const boats = triple(raw.boats);
  const refHz = horizonOf(raw, ground);
  const hz = lineHz !== null && lineHz < Math.min(...ground) - BORNAS_SCALE.GROUND_GAP && (refHz === null || Math.abs(lineHz - refHz) <= BORNAS_SCALE.AGREE) ? lineHz : refHz;
  const scaled = (y: number): number => Math.round(_.clamp(((y - hz!) * BORNAS_SCALE.PERSON_M) / BORNAS_SCALE.EYE_M, BORNAS_ANN.PERSON_MIN, BORNAS_ANN.PERSON_MAX));
  return {
    v: BORNAS_ANN.BG_VERSION,
    ground,
    person: hz === null ? person : (ground.map(scaled) as [number, number, number]),
    ...(hz === null ? {} : { horizon: Math.round(hz) }),
    spots: _.sortBy(hz === null ? spots : spots.map((t) => [t[0], t[1], scaled(t[1])] as [number, number, number]), (s) => s[0]),
    walls,
    table: table && table[1] > table[0] ? table : null,
    water: water && water > 100 && water < 1075 ? water : null,
    free,
    seats,
    rails: rails && rails[2] - rails[0] > 200 && [rails[1], rails[3]].every((y) => y > 200 && y < 1075) ? rails : null,
    boats: boats && boats[1] - boats[0] > 200 && boats[2] > 200 && boats[2] < 1075 ? boats : null,
  };
};
const checkScale = async (list: AnnBg[], out: Record<string, BornasBgAnn>, dir: string, ai: BornasAiSettings, log: Log, signal?: AbortSignal): Promise<void> => {
  const todo = list.filter((b) => out[b.name]?.spots.length).map((b) => ({ name: b.name, png: b.png, ann: out[b.name] }));
  if (!todo.length) return;
  log(BORNAS_LOG.SCALE_CHECK(todo.length));
  for (const [k, batch] of _.chunk(todo, BORNAS_LIMITS.AI_IMAGES).entries()) {
    const manifest = path.join(dir, `scale_${k}.json`);
    writeJson(manifest, batch);
    const files = lastJson<{ file: string; name: string }[]>(await runKitPy("annotate.py", ["scale", manifest, path.join(dir, `scale_${k}`)], log, signal), []);
    const res = (await runMotionAi(
      BORNAS_PROMPT.BG_SCALE(batch.map((b) => b.name)),
      BORNAS_ARTIFACT.BG_SCALE,
      reupExec(ai.visionAi),
      signal,
      (line) => line && log(line),
      files.map((f, i) => ({ name: `scale_${i + 1}.jpg`, mimeType: "image/jpeg", path: f.file })),
    ).catch(() => undefined)) as { bgs?: Obj[] } | undefined;
    for (const r of res?.bgs || []) {
      const b = batch[Number(r.n) - 1];
      if (!b) continue;
      const a = out[b.name];
      const f = num(r.scale);
      const bad = new Set((Array.isArray(r.bad) ? r.bad : []).map((x) => Number(x) - 1));
      const keep = a.spots.filter((_s, i) => !bad.has(i));
      if (keep.length >= BORNAS_SCALE_CHECK.KEEP) a.spots = keep;
      if (f !== null && f >= BORNAS_SCALE_CHECK.MIN && f <= BORNAS_SCALE_CHECK.MAX && Math.abs(f - 1) > BORNAS_SCALE_CHECK.TOL) {
        a.person = a.person.map((p) => _.clamp(Math.round(p * f), BORNAS_ANN.PERSON_MIN, BORNAS_ANN.PERSON_MAX)) as [number, number, number];
        a.spots = a.spots.map((t) => [t[0], t[1], _.clamp(Math.round(t[2] * f), BORNAS_ANN.PERSON_MIN, BORNAS_ANN.PERSON_MAX)] as [number, number, number]);
        if (a.horizon !== undefined) a.horizon = Math.round(a.ground[1] - (a.person[1] * BORNAS_SCALE.EYE_M) / BORNAS_SCALE.PERSON_M);
      }
      if (bad.size || (f !== null && Math.abs(f - 1) > BORNAS_SCALE_CHECK.TOL)) log(BORNAS_LOG.SCALE_FIXED(b.name, f ?? 1, bad.size), "warn");
    }
  }
};
export const annotateBackgrounds = async (list: AnnBg[], ai: BornasAiSettings, log: Log, signal?: AbortSignal): Promise<{ ann: Record<string, BornasBgAnn>; open: string[] }> => {
  if (!list.length) return { ann: {}, open: [] };
  const out: Record<string, BornasBgAnn> = {};
  const regular: AnnBg[] = [];
  for (const b of list) {
    if (TABLETOP_NAME_RE.test(b.name)) {
      out[b.name] = { v: BORNAS_ANN.BG_VERSION, ground: [880, 880, 880], person: [420, 420, 420], spots: [], walls: [], table: [340, 1580, 620], water: null, free: [], seats: [], rails: null, boats: null };
    } else {
      regular.push(b);
    }
  }
  if (!regular.length) return { ann: out, open: [] };
  log(BORNAS_LOG.ANN_BGS(regular.length));
  const dir = workDir();
  try {
    const manifest = path.join(dir, "b.json");
    writeJson(manifest, regular);
    const freeFile = path.join(dir, "free.json");
    await runKitPy("annotate.py", ["free", manifest, freeFile], log, signal);
    const free = readJson<Record<string, [number, number, number, number][]>>(freeFile, {});
    const lines = lastJson<Record<string, { horizon: number | null; lines: number; conf: number }>>(await runKitPy("horizon.py", [manifest], log, signal).catch(() => "{}"), {});
    const open: string[] = [];
    for (const batch of _.chunk(regular, BORNAS_LIMITS.AI_IMAGES)) {
      const bm = path.join(dir, "batch.json");
      writeJson(bm, batch);
      const files = lastJson<{ file: string; name: string }[]>(await runKitPy("annotate.py", ["bgs", bm, path.join(dir, `bg_${Object.keys(out).length}`)], log, signal), []);
      const res = (await runMotionAi(
        BORNAS_PROMPT.BG_MEASURE(batch.map((b) => b.name)),
        BORNAS_ARTIFACT.BG_MEASURE,
        reupExec(ai.visionAi),
        signal,
        (line) => line && log(line),
        files.map((f, i) => ({ name: `bg_${i + 1}.jpg`, mimeType: "image/jpeg", path: f.file })),
      ).catch(() => undefined)) as { bgs?: Obj[] } | undefined;
      for (const r of res?.bgs || []) {
        const b = batch[Number(r.n) - 1];
        const seen = b && lines[b.name];
        const ann = b && cleanBg(r, free[b.name] || [], seen && seen.horizon !== null && seen.conf >= BORNAS_SCALE.LINE_CONF && seen.lines >= BORNAS_SCALE.LINE_MIN ? seen.horizon : null);
        if (ann) out[b.name] = ann;
        else if (b) open.push(b.name);
      }
    }
    await checkScale(regular, out, dir, ai, log, signal);
    log(BORNAS_LOG.ANN_BGS_DONE(Object.keys(out).length, list.length));
    if (open.length) log(BORNAS_LOG.ANN_BGS_OPEN(open));
    return { ann: out, open };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
};
