import _ from "lodash";
import {
  BORNAS_AI_CACHE,
  BORNAS_BOOK_TEXT,
  BORNAS_CHAPTER,
  BORNAS_CHAPTER_LABEL,
  BORNAS_CTA,
  BORNAS_DIR,
  BORNAS_LIMITS,
  BORNAS_POLL_TEXT,
  bornasChapterLines,
  bornasHeroName,
  bornasRoman,
  bornasStyleLine,
  bornasTokens,
} from "../../constants/bornasConfig.js";
import { BORNAS_ARTIFACT, BORNAS_PROMPT } from "../../constants/bornasPrompts.js";
import { BORNAS_LOG } from "../../constants/bornasServerText.js";
import type {
  BornasBgAnn,
  BornasCharacterBible,
  BornasCharacterStage,
  BornasJob,
  BornasPanelAnchor,
  BornasScenePanelSpec,
  BornasScript,
  BornasSpriteAnn,
  BornasTopic,
  BornasVideo,
} from "../../types/bornas.js";
import { bornasAiCached } from "./bornasAiCache.js";
import { bornasVideoDir } from "./bornasVoice.js";

type Log = (text: string, level?: "info" | "warn" | "error") => void;
type Obj = Record<string, unknown>;
type At = { t: number };

export interface BornasCast {
  sprite: string;
  slot: string;
  place: string;
  dir?: "l" | "r";
  move?: "l" | "r";
  crowd?: number;
  enter?: At;
  ghost?: boolean;
  swap?: { sprite: string; t: number }[];
}

export type BornasBeatKind =
  | "panel"
  | "scene"
  | "bust"
  | "rew"
  | "eyes"
  | "paper"
  | "polaroids"
  | "map"
  | "board"
  | "tv"
  | "comms"
  | "records"
  | "split"
  | "comic"
  | "montage"
  | "black"
  | "chapter";

export interface BornasBeat {
  t0: number;
  kind: BornasBeatKind;
  panel?: string;
  panelB?: string;
  flipT?: number;
  foreshadow?: string;
  weather?: "snow" | "embers" | "dust";
  anchor?: BornasPanelAnchor;
  contextPill?: string;
  chapter?: { label: string; title: string; num?: string; variant?: number; bg?: string };
  bg?: string;
  blur?: boolean;
  stage?: "full" | "waist";
  fg?: "desk" | "bars" | "fire" | "ots";
  silhouette?: "warm" | "cool" | "fire";
  cast: BornasCast[];
  subject: number;
  frame: "wide" | "medium" | "close";
  cam: "push" | "pull" | "pan-r" | "pan-l";
  tag?: At & { text: string; sub: string; corner: "tl" | "tr" };
  plate?: At & { text: string; sub: string; at: number | null };
  label?: At & { text: string; sub: string; cast: number; targetDesc?: string };
  bubble?: At & { text: string; cast: number; speakerDesc?: string };
  counter?: At & { value: string; sub?: string };
  memory?: At & { bg?: string; sprite?: string; caption?: string };
  note?: At & { header?: string; quote: string; sub?: string; side?: "l" | "r" };
  mark?: At & { x?: number; y?: number; r?: number };
  subToast?: At;
  ruler?: At & { fromSprite: string; toSprite: string; fromLabel?: string; toLabel?: string };
  poll?: At & { question: string; placeholder: string; support: string; items: [string, string, string]; dur?: number };
  focusT?: number;
  dark?: number;
  warm?: boolean;
  cool?: boolean;
  smoke?: boolean;
  keep?: boolean;
  flash?: number;
  shake?: number;
  bar?: At & { label: string; from: number; to: number };
  eyes?: { sprite?: string; tone?: "cool" | "warm" | "blood"; sweat?: boolean };
  paper?: { variant?: "decree" | "press" | "dossier"; portrait?: string; lines: (At & { text: string; size: string })[]; stamp?: At & { text: string } };
  polaroids?: { title?: string; cards: (At & { bg: string; caption: string; crossed?: boolean })[]; stamp?: string };
  map?: { from: string; to?: string; title?: string; sub?: string; stamp?: string; pinBg?: string; callouts?: (At & { text: string })[]; t: number };
  board?: { title?: string; nodes: (At & { sprite: string; label: string; crossed?: boolean })[]; stamp?: string };
  tv?: { channel?: string; headline: string; sub?: string; bg?: string; sprite?: string; modern?: boolean };
  comms?: { bg?: string; caller: string; callerLabel: string; listener?: string; bubble?: string };
  records?: { title?: string; cards: (At & { sprite: string; name: string; status: string; stamp?: string })[] };
  split?: { leftBg: string; leftSprite?: string; leftTone?: "fire" | "warm" | "cool"; rightBg: string; rightSprite?: string; rightTone?: "cool" | "warm" | "fire"; rightLabel?: string };
  comic?: { panels: string[]; caption?: string; t: number };
  montage?: { bgs: string[]; caps: string[]; capT: number[] };
  rew?: string[];
  endCard?: At & { text: string; sub: string; question?: string };
}

export interface BornasPlan {
  total: number;
  series: string;
  channelHandle?: string;
  look: string;
  art: string;
  lang?: string;
  channelName?: string;
  endQuestion?: string;
  bookText?: { HEADER: string; NEXT: string; COMMENT: string; SUB: string };
  pollText?: { QUESTION: string; PLACEHOLDER: string; SUPPORT: string; ITEMS: [string, string, string] };
  isShort?: boolean;
  subtitles?: boolean;
  sfxEnabled?: boolean;
  words: [number, number, string][][];
  turnT: number;
  recapT: number;
  pxPerM: number;
  panels?: BornasScenePanelSpec[];
  ground: Record<string, number>;
  sprites: Record<string, { kind: string; heightM: number; ann?: BornasSpriteAnn; char?: string; person?: string; posture?: string; pool?: string }>;
  bgAnn: Record<string, BornasBgAnn>;
  bgDesc: Record<string, string>;
  onsets: number[];
  beats: BornasBeat[];
}

const STORYBOARD_CHUNK_LINES = 12;
const VALID_KINDS = new Set<BornasBeatKind>(["panel", "rew", "eyes", "paper", "polaroids", "map", "board", "tv", "records", "split", "comic", "montage", "black"]);
const VALID_CAMS = new Set<BornasBeat["cam"]>(["push", "pull", "pan-r", "pan-l"]);
const VALID_STAGES = new Set<NonNullable<BornasScenePanelSpec["heroStage"]>>(["hero_baby", "hero_child", "hero_prime", "hero_iconic", "none"]);
const PRESS_TOPICS = new Set<BornasTopic>(["world", "ww", "vietnam", "modern", "game", "wildwest"]);
const MODERN_SCREEN_TOPICS = new Set<BornasTopic>(["world", "ww", "vietnam", "modern", "game"]);

const BIRTH_LINE_RE =
  /\b(?:right now[^.!?]{0,45}\b(?:newborn|baby|infant|born|crib|cradle|swaddl\w*)|you(?:'re| are) (?:born\b|[^.!?]{0,35}\b(?:newborn|baby|infant))|age\s*0\b|0\s*tuổi|trẻ sơ sinh|đứa trẻ mới sinh|bạn chào đời|bạn mới sinh)\b/i;
const CHILD_LINE_RE = /\b(?:age\s*[3-9]\b|age\s*1[0-2]\b|[4-9]\s*years?\s*old|childhood|little boy|little girl|schoolboy|schoolgirl|thời thơ ấu|lên\s*[4-9]|cậu bé|cô bé)\b/i;
const STAT_COUNTER_RE =
  /\b(\d{1,3}(?:,\d{3})+|\d{2,4})\s*(hours?|hrs?|days?|nights?|years?|miles?|km|kills?|men|soldiers?|children|lives|degrees|°c|giờ|ngày|đêm|năm|dặm|người|lính|trẻ em|mạng)\b|(?:-\d{2}\s*°[cf])/i;
const ABSTRACT_LABEL_RE = /^(?:by\s+|in\s+|on\s+|at\s+|under\s+|without\s+|with\s+|\w+ing$)/i;
const CHIBI_STRIP_RE = /\b(?:chibi|bobblehead|oversized\s+heads?|big\s+heads?|stubby\s+limbs?|super[- ]?deformed)\b/gi;
const TEXT_STRIP_RE = /\b(?:with text|labeled|reading|saying|speech bubble|caption|subtitle|words? ["'][^"']+["'])\b/gi;

const SNOW_RE = /\b(?:snow\w*|frost\w*|winter|ice|icy|blizzard|frozen|kollaa|finland|arctic|siberia|alps|forty below|-\d+\s*°|tuyết|băng|lạnh)\b/i;
const EMBERS_RE = /\b(?:fire\w*|burn\w*|flames?|tanks?|explos\w*|artillery|shells?|mortars?|smoke|ash|bomb\w*|lửa|cháy|nổ|pháo)\b/i;
const DUST_RE = /\b(?:cabin|room|bedroom|candle|lamp|hospital|ward|office|study|archive|hearth|căn phòng|bệnh viện)\b/i;
const CALLBACK_RE = /\b(?:remember|back when|years earlier|once taught|nhớ lại|hãy nhớ|năm xưa)\b/i;
const MARK_DETAIL_RE = /\b(?:iron sights?|without a scope|scopes? can glint|no scope|bullet|shatters? your jaw|jaw|cheek|snow inside|patch|medal|knife|trigger|dog tags?|viên đạn|ống ngắm|hàm|vết sẹo)\b/i;
const NOTE_OBSERVE_RE = /\b(?:wake up|hospital|doctor|psychiatrist|memoir|claims?|asked how|commanders?|nicknamed|call(?:ed|s)? (?:you|him)|never boasted|bác sĩ|bệnh viện|hồi ký|chỉ huy)\b/i;
const MAP_CUE_RE = /\b(?:border|tanks? roll|invad\w*|march\w*|front line|deploy\w*|sent to|campaign|war breaks|biên giới|tràn qua|mặt trận|hành quân)\b/i;
const DOSSIER_CUE_RE = /\b(?:counter-?snipers?|hunt you|wanted|target|join(?:s|ed)? the|enlist\w*|guard|special forces|most dangerous|truy lùng|mục tiêu|nhập ngũ)\b/i;
const POLAROIDS_CUE_RE = /\b(?:five hundred|500|memoir|patrols?|teams?|divisions?|traitors?|every brother|never boasted|chiến công|đơn vị)\b/i;
const EYES_CUE_RE = /\b(?:stay low|in the dark|buried|ambush|nightmares?|freeze|trapped|coffin|nằm im|bóng tối|phục kích)\b/i;

const num = (v: unknown, d: number, lo = -Infinity, hi = Infinity): number => (Number.isFinite(Number(v)) ? _.clamp(Number(v), lo, hi) : d);
const str = (v: unknown, max = 80): string =>
  String(v ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

const trimPromptWords = (v: unknown, max = 460): string => {
  const s = String(v ?? "")
    .replace(CHIBI_STRIP_RE, "")
    .replace(TEXT_STRIP_RE, "")
    .replace(/\s+/g, " ")
    .trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const sp = cut.lastIndexOf(" ");
  return (sp >= Math.floor(max * 0.7) ? cut.slice(0, sp) : cut).replace(/[,;:\-–—]+$/, "").trim();
};

const normTextTokens = (s: string): string[] =>
  s
    .toLowerCase()
    .replace(/\bsr\.?\b/g, "senior")
    .replace(/\bjr\.?\b/g, "junior")
    .split(/[^a-z0-9à-ỹ]+/i)
    .filter(Boolean);

export const dedupBornasTextSub = (rawText: string, rawSub: string, maxLen = 28): { text: string; sub: string } => {
  let text = rawText.trim();
  let sub = rawSub.trim();
  if (text && sub) {
    const tToks = normTextTokens(text);
    const sToks = normTextTokens(sub);
    if (tToks.length && tToks.every((w) => sToks.includes(w))) {
      const compactSub = sub.replace(/\bSENIOR\b/gi, "SR.").replace(/\bJUNIOR\b/gi, "JR.");
      text = compactSub.length <= maxLen ? compactSub : text;
      sub = "";
    } else if (sToks.length && sToks.every((w) => tToks.includes(w))) {
      sub = "";
    }
  }
  return { text: text.slice(0, maxLen), sub: sub.slice(0, 36) };
};

const defaultBibleFor = (script: BornasScript, video: BornasVideo): BornasCharacterBible => {
  if (video.bible) return video.bible;
  const heroName = bornasHeroName(script.hero || script.title) || "Protagonist";
  return {
    heroName,
    visualLocks: `${heroName}, consistent facial structure, expressive eyes, realistic 6.5-to-7-head adult proportions`,
    stages: [
      { id: "hero_baby", ageRange: "Age 0", desc: `${heroName} as a newborn infant wrapped in a plain period cloth swaddle` },
      { id: "hero_child", ageRange: "Age 8", desc: `${heroName} as an 8-year-old child in modest period home clothes` },
      { id: "hero_prime", ageRange: "Young Adult", desc: `${heroName} in prime early adulthood, realistic 6.5-to-7-head mature adult build, period attire` },
      { id: "hero_iconic", ageRange: "Iconic Peak", desc: `${heroName} in iconic peak legend attire, realistic 6.5-to-7-head mature adult build` },
    ],
    supporting: [],
  };
};

const resolveWordTime = (words: [number, number][][], lineCount: number, raw: unknown, fallbackLine: number): number => {
  const o = (raw && typeof raw === "object" ? (raw as Obj) : {}) as Obj;
  const li = _.clamp(Math.round(num(o.line, fallbackLine)), 0, Math.max(0, lineCount - 1));
  const lw = words[li] || [];
  if (!lw.length) return 0;
  const wi = _.clamp(Math.round(num(o.word, 0)), 0, lw.length - 1);
  return _.round(lw[wi]?.[0] ?? lw[0]?.[0] ?? 0, 3);
};

const stageTier = (st: BornasScenePanelSpec["heroStage"]): number =>
  st === "hero_baby" ? 0 : st === "hero_child" ? 1 : st === "hero_prime" ? 2 : st === "hero_iconic" ? 3 : -1;

const cleanScenePrompt = (
  rawPrompt: string,
  bible: BornasCharacterBible,
  stageId: NonNullable<BornasScenePanelSpec["heroStage"]>,
  supIds: string[],
): string => {
  const core = trimPromptWords(rawPrompt, 460);
  const stageMap = new Map<BornasCharacterStage["id"], string>(bible.stages.map((s) => [s.id, trimPromptWords(s.desc, 260)]));
  const supMap = new Map(bible.supporting.map((s) => [s.id, `${s.name} (${s.role}: ${trimPromptWords(s.desc, 180)})`]));
  const castNotes: string[] = [];
  if (stageId !== "none") {
    const stDesc = stageMap.get(stageId);
    if (stDesc) castNotes.push(`Protagonist (${stageId === "hero_baby" ? "infant" : stageId === "hero_child" ? "child, natural realistic child proportions, NO chibi" : "adult 6.5-7 heads tall, NO chibi"}): ${stDesc}`);
  }
  for (const sid of supIds.slice(0, 2)) {
    const sd = supMap.get(sid);
    if (sd) castNotes.push(`Supporting character: ${sd}`);
  }
  return [...castNotes, core].filter(Boolean).join(". ");
};

const pickPortraitSprite = (video: BornasVideo, prefer: string): string => {
  const names = new Set((video.sprites || []).map((s) => s.name));
  if (names.has(prefer)) return prefer;
  for (const cand of ["hero_iconic", "hero_prime", "hero_child", "hero_baby"]) {
    if (names.has(cand)) return cand;
  }
  return (video.sprites || [])[0]?.name || "hero_iconic";
};

const fallbackBeatsForChunk = (indices: number[], script: BornasScript, isFirst: boolean, isLast: boolean, turnLineIdx: number): Obj[] => {
  const out: Obj[] = [];
  let i = 0;
  while (i < indices.length) {
    const li = indices[i];
    const ln = script.lines[li];
    if (isFirst && li === turnLineIdx && li > 0) {
      out.push({ line: li, word: 0, kind: "rew" });
    }
    const isHook = li < turnLineIdx;
    const heroStage: NonNullable<BornasScenePanelSpec["heroStage"]> = isHook
      ? "hero_iconic"
      : BIRTH_LINE_RE.test(ln.text)
        ? "hero_baby"
        : CHILD_LINE_RE.test(ln.text)
          ? "hero_child"
          : li < script.lines.length * 0.62
            ? "hero_prime"
            : "hero_iconic";
    const beat: Obj = {
      line: li,
      word: 0,
      kind: "panel",
      heroStage,
      scenePrompt: `Cinematic medium-wide illustration: ${ln.idea || ln.text}, period-accurate environment, moody dramatic lighting`,
      cam: isHook ? "push" : i % 3 === 2 ? "pull" : "push",
      foreshadow: li === turnLineIdx && BIRTH_LINE_RE.test(ln.text),
    };
    if (ln.kind === "tag" && ln.screen) beat.tag = { text: ln.screen, sub: ln.sub, corner: "tl", line: li, word: 0 };
    else if (ln.kind === "plate" && ln.screen) beat.plate = { text: ln.screen, sub: ln.sub, line: li, word: 0 };
    else if (ln.kind === "label" && ln.screen) beat.label = { text: ln.screen, sub: ln.sub, targetDesc: ln.screen, line: li, word: 0 };
    else if (ln.kind === "quote" && (ln.screen || ln.text)) beat.bubble = { text: (ln.screen || ln.text).slice(0, 46), speakerDesc: "speaking character", line: li, word: 0 };
    if (isLast && i === indices.length - 1) beat.endCard = { line: li, word: 0 };
    out.push(beat);
    // Group tiny consecutive non-hook lines without screen text so pacing stays natural (~3-4.5s)
    const nextLi = indices[i + 1];
    if (!isHook && nextLi !== undefined && nextLi !== turnLineIdx && !script.lines[nextLi]?.chapter && script.lines[nextLi]?.kind === "none" && ln.text.split(/\s+/).length <= 6) {
      i += 2;
    } else {
      i += 1;
    }
  }
  return out;
};

export const buildBornasPlanFromRaw = (raw: Obj[], job: BornasJob, video: BornasVideo, script: BornasScript, log: Log): BornasPlan => {
  const words = video.words || [];
  const lineCount = script.lines.length;
  const total = _.round(Math.max(5, (_.last(_.last(words))?.[1] ?? job.channel.seconds) + BORNAS_LIMITS.END_HOLD), 3);
  const bible = defaultBibleFor(script, video);

  // Locate the Hook -> Birth turn line (cap pauseIdx fallback to the first 25% of lines so a mid-story pause never hijacks turnT)
  const explicitBirthIdx = script.lines.findIndex((l, idx) => idx > 0 && idx <= Math.min(16, Math.floor(lineCount * 0.4)) && BIRTH_LINE_RE.test(l.text));
  const pauseIdx = script.lines.findIndex((l) => l.pause);
  const turnLineIdx =
    explicitBirthIdx >= 0
      ? explicitBirthIdx
      : pauseIdx >= 0 && pauseIdx <= Math.ceil(lineCount * 0.25) && pauseIdx + 1 < lineCount
        ? pauseIdx + 1
        : Math.min(4, Math.max(1, Math.floor(lineCount * 0.1)));
  const turnT = _.round(words[turnLineIdx]?.[0]?.[0] ?? Math.min(12, total * 0.1), 3);

  const panels: BornasScenePanelSpec[] = [];
  const registerPanel = (
    rawPrompt: string,
    heroStage: NonNullable<BornasScenePanelSpec["heroStage"]>,
    supportingIds: string[],
    opts?: { pairWithPrev?: boolean; wantTarget?: string },
  ): string => {
    const id = `sc_${String(panels.length + 1).padStart(3, "0")}`;
    panels.push({
      id,
      prompt: cleanScenePrompt(rawPrompt, bible, heroStage, supportingIds),
      heroStage,
      supportingIds,
      ...(opts?.pairWithPrev ? { pairWithPrev: true } : {}),
      ...(opts?.wantTarget ? { wantTarget: str(opts.wantTarget, 90) } : {}),
    });
    return id;
  };

  let maxChronoTier = 0;
  let comicCount = 0;
  let eyesCount = 0;
  let mapCount = 0;
  let boardCount = 0;
  let rewCount = 0;
  const parsed: { beat: BornasBeat; lineIdx: number }[] = [];

  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const li = _.clamp(Math.round(num(item.line, 0)), 0, Math.max(0, lineCount - 1));
    const ln = script.lines[li] || script.lines[0];
    const t0 = resolveWordTime(words, lineCount, item, li);
    let kind: BornasBeatKind = VALID_KINDS.has(item.kind as BornasBeatKind) ? (item.kind as BornasBeatKind) : "panel";

    // Topic & frequency guardrails on graphic inserts
    if (kind === "tv" && !MODERN_SCREEN_TOPICS.has(job.channel.topic)) kind = "panel";
    if (kind === "comic" && comicCount >= 1) kind = "panel";
    if (kind === "eyes" && eyesCount >= 2) kind = "panel";
    if (kind === "map" && mapCount >= 2) kind = "panel";
    if (kind === "board" && boardCount >= 2) kind = "panel";
    if (kind === "rew" && (rewCount >= 1 || t0 > turnT + 4)) continue;

    const isHook = t0 < turnT - 0.15;
    let heroStage: NonNullable<BornasScenePanelSpec["heroStage"]> = VALID_STAGES.has(item.heroStage as any)
      ? (item.heroStage as NonNullable<BornasScenePanelSpec["heroStage"]>)
      : "hero_prime";

    // Enforce strict chronological age progression
    if (isHook && (heroStage === "hero_baby" || heroStage === "hero_child")) {
      heroStage = "hero_iconic";
    } else if (!isHook && BIRTH_LINE_RE.test(ln.text)) {
      heroStage = "hero_baby";
    } else if (!isHook) {
      const tier = stageTier(heroStage);
      if (tier >= 0) {
        if (tier < maxChronoTier && maxChronoTier >= 2 && !/\b(?:remember|childhood|back when|years ago|nhớ lại|thuở nhỏ)\b/i.test(ln.text)) {
          heroStage = maxChronoTier >= 3 ? "hero_iconic" : "hero_prime";
        } else {
          maxChronoTier = Math.max(maxChronoTier, tier);
        }
      }
    }

    const supIds = (Array.isArray(item.supportingIds) ? item.supportingIds : []).map((x) => str(x, 32)).filter(Boolean);
    const cam: BornasBeat["cam"] = VALID_CAMS.has(item.cam as BornasBeat["cam"]) ? (item.cam as BornasBeat["cam"]) : "push";

    const beat: BornasBeat = {
      t0,
      kind,
      cast: [],
      subject: 0,
      frame: "wide",
      cam,
      ...(num(item.dark, 0, 0, 0.45) > 0 ? { dark: _.round(num(item.dark, 0, 0, 0.45), 2) } : {}),
      ...(item.warm === true ? { warm: true } : {}),
      ...(item.cool === true ? { cool: true } : {}),
      ...(item.smoke === true ? { smoke: true } : {}),
      ...(item.flash && typeof item.flash === "object" ? { flash: resolveWordTime(words, lineCount, item.flash, li) } : {}),
      ...(item.shake && typeof item.shake === "object" ? { shake: resolveWordTime(words, lineCount, item.shake, li) } : {}),
    };

    // Parse text overlays
    if (item.tag && typeof item.tag === "object") {
      const tg = item.tag as Obj;
      const d = dedupBornasTextSub(str(tg.text, 26), str(tg.sub, 30), 26);
      if (d.text) beat.tag = { text: d.text, sub: d.sub, corner: tg.corner === "tr" ? "tr" : "tl", t: resolveWordTime(words, lineCount, tg, li) };
    }
    if (item.plate && typeof item.plate === "object") {
      const pl = item.plate as Obj;
      const d = dedupBornasTextSub(str(pl.text, 34), str(pl.sub, 38), 34);
      if (d.text) beat.plate = { text: d.text, sub: d.sub, at: null, t: resolveWordTime(words, lineCount, pl, li) };
    }
    if (item.label && typeof item.label === "object") {
      const lb = item.label as Obj;
      const d = dedupBornasTextSub(str(lb.text, 24), str(lb.sub, 28), 24);
      const tLbl = resolveWordTime(words, lineCount, lb, li);
      if (d.text) {
        // Convert abstract verbs/concepts or numeric stats into clean plates instead of curved object/person arrows
        if (ABSTRACT_LABEL_RE.test(d.text) || STAT_COUNTER_RE.test(d.text)) {
          if (!beat.plate) beat.plate = { text: d.text, sub: d.sub, at: null, t: tLbl };
        } else {
          beat.label = {
            text: d.text,
            sub: d.sub,
            cast: 0,
            targetDesc: str(lb.targetDesc || d.text, 80),
            t: tLbl,
          };
        }
      }
    }
    if (item.bubble && typeof item.bubble === "object") {
      const bb = item.bubble as Obj;
      const bTxt = str(bb.text, 54).replace(/["“”«»]/g, "");
      if (bTxt) {
        beat.bubble = {
          text: bTxt,
          cast: 0,
          speakerDesc: str(bb.speakerDesc || "speaking character", 80),
          t: resolveWordTime(words, lineCount, bb, li),
        };
      }
    } else if (ln.kind === "quote" && (ln.screen || ln.text) && kind === "panel") {
      const qTxt = str(ln.screen || ln.text, 52).replace(/["“”«»]/g, "");
      if (qTxt) beat.bubble = { text: qTxt, cast: 0, speakerDesc: "speaking character", t: _.round(t0 + 0.18, 3) };
    }

    if (item.counter && typeof item.counter === "object") {
      const ct = item.counter as Obj;
      const val = str(ct.value, 18);
      if (val) {
        beat.counter = { value: val, ...(ct.sub ? { sub: str(ct.sub, 26) } : {}), t: resolveWordTime(words, lineCount, ct, li) };
        if (beat.plate) {
          if (!beat.counter.sub && beat.plate.sub) beat.counter.sub = beat.plate.sub.slice(0, 22);
          delete beat.plate;
        }
      }
    }

    if (item.note && typeof item.note === "object") {
      const nt = item.note as Obj;
      const q = str(nt.quote || nt.text, 56);
      if (q) {
        beat.note = {
          header: str(nt.header || "ARCHIVE FIELD NOTE", 28),
          quote: q,
          ...(nt.sub ? { sub: str(nt.sub, 28) } : {}),
          t: resolveWordTime(words, lineCount, nt, li),
        };
      }
    }
    if (item.mark && typeof item.mark === "object") {
      beat.mark = { r: 86, t: resolveWordTime(words, lineCount, item.mark, li) };
    }

    // Handle each beat kind
    if (kind === "rew") {
      rewCount += 1;
    } else if (kind === "eyes") {
      eyesCount += 1;
      const ey = (item.eyes && typeof item.eyes === "object" ? item.eyes : {}) as Obj;
      beat.eyes = {
        sprite: pickPortraitSprite(video, heroStage === "none" ? "hero_iconic" : heroStage),
        tone: ey.tone === "warm" || ey.tone === "blood" ? ey.tone : "cool",
        sweat: ey.sweat !== false,
      };
    } else if (kind === "paper") {
      const pp = (item.paper && typeof item.paper === "object" ? item.paper : {}) as Obj;
      const rawVar = String(pp.variant || "dossier");
      const variant: "decree" | "press" | "dossier" =
        rawVar === "press" && PRESS_TOPICS.has(job.channel.topic) ? "press" : rawVar === "decree" ? "decree" : "dossier";
      const rawLines = Array.isArray(pp.lines) ? (pp.lines as Obj[]) : [];
      const cleanLines = rawLines
        .slice(0, 4)
        .map((lObj, idx) => ({
          text: str(lObj?.text, 48),
          size: ["h", "n", "l", "s"].includes(String(lObj?.size)) ? String(lObj.size) : idx === 0 ? "h" : idx === 1 ? "n" : "l",
          t: resolveWordTime(words, lineCount, lObj, li),
        }))
        .filter((lObj) => lObj.text.length > 0);
      if (!cleanLines.length) {
        cleanLines.push(
          { text: "SUBJECT FILE", size: "h", t: t0 },
          { text: bible.heroName.toUpperCase().slice(0, 32), size: "n", t: _.round(t0 + 0.15, 3) },
          { text: str(ln.screen || ln.idea || ln.text, 44), size: "l", t: _.round(t0 + 0.35, 3) },
        );
      }
      const stObj = pp.stamp && typeof pp.stamp === "object" ? (pp.stamp as Obj) : undefined;
      beat.paper = {
        variant,
        portrait: pickPortraitSprite(video, heroStage === "none" ? "hero_prime" : heroStage),
        lines: cleanLines,
        ...(stObj && str(stObj.text, 20) ? { stamp: { text: str(stObj.text, 20).toUpperCase(), t: Math.max(t0 + 0.45, resolveWordTime(words, lineCount, stObj, li)) } } : {}),
      };
    } else if (kind === "board") {
      boardCount += 1;
      const bd = (item.board && typeof item.board === "object" ? item.board : {}) as Obj;
      const rawNodes = Array.isArray(bd.nodes) ? (bd.nodes as Obj[]) : [];
      const nodes = (rawNodes.length ? rawNodes : [{ role: "hero_iconic", label: bible.heroName, crossed: false }])
        .slice(0, 4)
        .map((nd, idx) => ({
          sprite: pickPortraitSprite(video, VALID_STAGES.has(nd?.role as any) && nd?.role !== "none" ? String(nd.role) : idx === 0 ? "hero_iconic" : "hero_prime"),
          label: str(nd?.label || bible.supporting[idx - 1]?.name || bible.heroName, 22),
          crossed: nd?.crossed === true,
          t: Math.max(t0 + idx * 0.18, resolveWordTime(words, lineCount, nd, li)),
        }));
      beat.board = {
        title: str(bd.title || ln.screen || "INVESTIGATION BOARD", 36),
        nodes,
        ...(bd.stamp ? { stamp: str(bd.stamp, 20).toUpperCase() } : {}),
      };
    } else if (kind === "records") {
      const rc = (item.records && typeof item.records === "object" ? item.records : {}) as Obj;
      const rawCards = Array.isArray(rc.cards) ? (rc.cards as Obj[]) : [];
      const cards = (rawCards.length ? rawCards : [{ name: bible.heroName, status: "ACTIVE" }])
        .slice(0, 4)
        .map((cd, idx) => ({
          sprite: pickPortraitSprite(video, idx === 0 ? "hero_iconic" : "hero_prime"),
          name: str(cd?.name || bible.supporting[idx - 1]?.name || bible.heroName, 26),
          status: str(cd?.status || "ACTIVE", 14).toUpperCase(),
          ...(cd?.stamp ? { stamp: str(cd.stamp, 16).toUpperCase() } : {}),
          t: Math.max(t0 + idx * 0.16, resolveWordTime(words, lineCount, cd, li)),
        }));
      beat.records = {
        title: str(rc.title || "PERSONNEL ARCHIVE", 34),
        cards,
      };
    } else if (kind === "polaroids") {
      const pd = (item.polaroids && typeof item.polaroids === "object" ? item.polaroids : {}) as Obj;
      const rawCards = Array.isArray(pd.cards) ? (pd.cards as Obj[]) : [];
      const pCards = (rawCards.length ? rawCards : [{ caption: ln.screen || "ARCHIVE PHOTO", crossed: false }])
        .slice(0, 3)
        .map((cd, idx) => ({
          bg: "",
          caption: str(cd?.caption || ln.screen || `RECORD ${idx + 1}`, 24).toUpperCase(),
          crossed: cd?.crossed === true,
          t: Math.max(t0 + idx * 0.32, resolveWordTime(words, lineCount, cd, li)),
        }));
      beat.polaroids = {
        ...(pd.title ? { title: str(pd.title, 34).toUpperCase() } : { title: "EVIDENCE ARCHIVE" }),
        cards: pCards,
        ...(pd.stamp ? { stamp: str(pd.stamp, 18).toUpperCase() } : {}),
      };
    } else if (kind === "map") {
      mapCount += 1;
      const mp = (item.map && typeof item.map === "object" ? item.map : {}) as Obj;
      const rawCalls = Array.isArray(mp.callouts) ? (mp.callouts as Obj[]) : [];
      const callouts = rawCalls
        .slice(0, 2)
        .map((c, idx) => ({ text: str(c?.text, 22).toUpperCase(), t: Math.max(t0 + 0.55 + idx * 0.4, resolveWordTime(words, lineCount, c, li)) }))
        .filter((c) => c.text.length > 0);
      beat.map = {
        from: str(mp.from || ln.screen || "ORIGIN", 24),
        ...(mp.to ? { to: str(mp.to, 24) } : {}),
        ...(mp.title ? { title: str(mp.title, 34) } : {}),
        ...(mp.sub ? { sub: str(mp.sub, 38) } : {}),
        ...(callouts.length ? { callouts } : {}),
        ...(mp.stamp ? { stamp: str(mp.stamp, 18).toUpperCase() } : {}),
        t: t0,
      };
    } else if (kind === "tv") {
      const tv = (item.tv && typeof item.tv === "object" ? item.tv : {}) as Obj;
      const tvPanel = str(tv.scenePrompt || item.scenePrompt || ln.idea, 320);
      const bgId = tvPanel ? registerPanel(tvPanel, heroStage, supIds) : undefined;
      beat.tv = {
        channel: str(tv.channel || (job.channel.language === "vi" ? "TIN KHẨN" : "BREAKING"), 16),
        headline: str(tv.headline || ln.screen || script.title, 44),
        ...(tv.sub || ln.sub ? { sub: str(tv.sub || ln.sub, 62) } : {}),
        ...(bgId ? { bg: bgId } : {}),
        modern: job.channel.topic === "modern" || job.channel.topic === "game",
      };
    } else if (kind === "split") {
      const sp = (item.split && typeof item.split === "object" ? item.split : {}) as Obj;
      const lp = str(sp.leftPrompt || item.scenePrompt || `${ln.idea}, left perspective`, 320);
      const rp = str(sp.rightPrompt || `${ln.idea}, contrasting right perspective`, 320);
      const leftBg = registerPanel(lp, heroStage === "hero_iconic" ? "hero_prime" : heroStage, supIds);
      const rightBg = registerPanel(rp, heroStage, supIds, { pairWithPrev: true });
      beat.split = {
        leftBg,
        leftTone: sp.leftTone === "fire" || sp.leftTone === "cool" ? sp.leftTone : "warm",
        rightBg,
        rightTone: sp.rightTone === "warm" || sp.rightTone === "fire" ? sp.rightTone : "cool",
        ...(sp.rightLabel ? { rightLabel: str(sp.rightLabel, 22) } : {}),
      };
    } else if (kind === "comic") {
      comicCount += 1;
      const cm = (item.comic && typeof item.comic === "object" ? item.comic : {}) as Obj;
      const rawP = (Array.isArray(cm.panels) ? cm.panels : []).map((p) => str(p, 300)).filter(Boolean);
      const prompts3 = [
        rawP[0] || `Close-up dramatic tension: ${ln.idea || ln.text}`,
        rawP[1] || `Sudden turning action: ${ln.idea || ln.text}`,
        rawP[2] || `Climactic wide aftermath: ${ln.idea || ln.text}`,
      ];
      const pIds = prompts3.map((pr, idx) => registerPanel(pr, heroStage, supIds, idx > 0 ? { pairWithPrev: idx === 1 } : undefined));
      beat.comic = {
        panels: pIds,
        ...(cm.caption || ln.screen ? { caption: str(cm.caption || ln.screen, 28) } : {}),
        t: t0,
      };
    } else if (kind === "montage") {
      const mt = (item.montage && typeof item.montage === "object" ? item.montage : {}) as Obj;
      const caps = (Array.isArray(mt.caps) ? mt.caps : []).map((c) => str(c, 20)).filter(Boolean);
      while (caps.length < 4) caps.push(["ORIGIN", "TRIAL", "RISE", "LEGACY"][caps.length]);
      beat.montage = { bgs: [], caps: caps.slice(0, 4), capT: [] };
    } else if (kind === "panel") {
      const basePrompt = str(item.scenePrompt || `Cinematic medium-wide 2D graphic-novel frame: ${ln.idea || ln.text}, rich period setting and moody lighting`, 380);
      const wantTarget =
        beat.label?.targetDesc ||
        (beat.bubble ? `mouth/face of speaker (${beat.bubble.speakerDesc || "speaking character"})` : undefined) ||
        (MARK_DETAIL_RE.test(ln.text) ? `exact focal prop or feature mentioned in: ${str(ln.text, 64)}` : undefined);
      const panelA = registerPanel(basePrompt, heroStage, supIds, { wantTarget });
      beat.panel = panelA;
      beat.bg = panelA;

      const nextPrompt = str(item.actionNextPrompt, 360);
      if (nextPrompt && nextPrompt.length > 12) {
        const panelB = registerPanel(
          `Same exact camera angle, room, and characters as previous panel, split-second later: ${nextPrompt}`,
          heroStage,
          supIds,
          { pairWithPrev: true },
        );
        beat.panelB = panelB;
        beat.flipT = item.flip && typeof item.flip === "object" ? resolveWordTime(words, lineCount, item.flip, li) : _.round(t0 + 1.25, 3);
      }
      if (item.foreshadow === true && heroStage === "hero_baby") {
        beat.foreshadow = pickPortraitSprite(video, "hero_iconic");
      }
    }

    parsed.push({ beat, lineIdx: li });
  }

  // Sort strictly by timestamp and deduplicate near-identical timestamps
  parsed.sort((a, b) => a.beat.t0 - b.beat.t0);
  const beats: BornasBeat[] = [];
  for (const { beat } of parsed) {
    const prev = _.last(beats);
    if (prev && beat.t0 - prev.t0 < 0.45) {
      beat.t0 = _.round(prev.t0 + 0.55, 3);
    }
    if (beat.t0 < total - 0.35) beats.push(beat);
  }

  // Ensure beat[0] starts at 0.000
  if (beats.length) beats[0].t0 = 0;

  // Guarantee VHS Rewind ("rew") right before turnT when Hook has >= 2 panels, always rewinding ONLY strictly prior panels
  const hookPanelIds = beats.filter((b) => b.t0 < turnT - 0.2 && b.panel).map((b) => b.panel!);
  const hasRew = beats.some((b) => b.kind === "rew");
  if (!hasRew && hookPanelIds.length >= 2 && turnT >= 3.0) {
    const turnBeatIdx = beats.findIndex((b) => b.t0 >= turnT - 0.15);
    if (turnBeatIdx > 0) {
      const rewDur = 1.15;
      const rewStart = _.round(Math.max(beats[turnBeatIdx - 1].t0 + 0.6, beats[turnBeatIdx].t0 - rewDur), 3);
      if (beats[turnBeatIdx].t0 - rewStart >= 0.65) {
        beats.splice(turnBeatIdx, 0, {
          t0: rewStart,
          kind: "rew",
          rew: hookPanelIds.slice(-4).reverse(),
          cast: [],
          subject: 0,
          frame: "wide",
          cam: "pull",
        });
      }
    }
  } else if (hasRew) {
    const rw = beats.find((b) => b.kind === "rew")!;
    const priorPanels = beats.filter((b) => b.t0 < rw.t0 - 0.05 && b.panel).map((b) => b.panel!);
    rw.rew = (priorPanels.length ? priorPanels : hookPanelIds).slice(-4).reverse();
  }

  // Guarantee newborn X-ray foreshadow hologram on the first baby beat right after turnT
  const firstBabyBeat = beats.find((b) => b.t0 >= turnT - 0.2 && b.t0 <= turnT + 14 && b.kind === "panel");
  if (firstBabyBeat && !firstBabyBeat.foreshadow && BIRTH_LINE_RE.test(script.lines[turnLineIdx]?.text || "")) {
    firstBabyBeat.foreshadow = pickPortraitSprite(video, "hero_iconic");
  }

  // Populate montage Polaroids from real story panels across the timeline
  const storyPanels = beats.filter((b) => b.kind === "panel" && b.panel && b.t0 >= turnT).map((b) => b.panel!);
  for (let i = 0; i < beats.length; i++) {
    const b = beats[i];
    if (b.kind === "montage" && b.montage) {
      const nextT = beats[i + 1]?.t0 ?? total;
      const dur = Math.max(1.2, nextT - b.t0);
      const pool = storyPanels.length >= 4 ? [0.1, 0.38, 0.66, 0.9].map((q) => storyPanels[Math.min(storyPanels.length - 1, Math.floor(q * storyPanels.length))]) : [...hookPanelIds, ...storyPanels].slice(0, 4);
      while (pool.length < 4 && panels[0]) pool.push(panels[pool.length % panels.length].id);
      b.montage.bgs = pool.slice(0, 4);
      b.montage.capT = b.montage.bgs.map((_bg, k) => _.round(b.t0 + k * Math.min(0.45, (dur * 0.65) / 4), 3));
    }
  }

  // Insert Chapter Cards from script chapter headings (never place right on turnT or collide within 10s of a prior chapter)
  const chapLines = bornasChapterLines(script.lines, job.channel.seconds);
  const chapLabelFn = BORNAS_CHAPTER_LABEL[job.channel.language] || BORNAS_CHAPTER_LABEL.en;
  const chapterMeta: { t: number; title: string }[] = [];
  let chapOrd = 0;
  chapLines.forEach((lineIdx) => {
    const lineStart = words[lineIdx]?.[0]?.[0];
    const title = str(script.lines[lineIdx]?.chapter, BORNAS_CHAPTER.TITLE_MAX);
    if (!Number.isFinite(lineStart) || !title) return;
    if (lineStart <= turnT + 3.0) return;
    const cardStart = _.round(lineStart - BORNAS_CHAPTER.CARD_SECONDS - BORNAS_CHAPTER.LEAD, 3);
    if (cardStart < turnT + 1.8) return;
    if (chapterMeta.length && cardStart - _.last(chapterMeta)!.t < 10.0) return;
    chapOrd += 1;
    const nextStoryPanel = beats.find((b) => b.t0 >= lineStart - 0.2 && b.panel)?.panel || storyPanels[0];
    chapterMeta.push({ t: cardStart, title });
    const hitIdx = beats.findIndex((b) => Math.abs(b.t0 - cardStart) < 0.75);
    if (hitIdx > 0 && beats[hitIdx].kind === "panel") {
      beats[hitIdx].t0 = _.round(cardStart + BORNAS_CHAPTER.CARD_SECONDS, 3);
    }
    beats.push({
      t0: cardStart,
      kind: "chapter",
      chapter: {
        label: chapLabelFn(chapOrd),
        title,
        num: bornasRoman(chapOrd),
        variant: (chapOrd - 1) % 4,
        ...(nextStoryPanel ? { bg: nextStoryPanel } : {}),
      },
      cast: [],
      subject: 0,
      frame: "wide",
      cam: "push",
    });
  });

  beats.sort((a, b) => a.t0 - b.t0);

  // Ghost Visual Diversity & Rhythm Director: enrich static panel runs with live weather, callback Polaroids, red marker circles, field notes, 2.5D portrait parallax, and mixed-media documentary inserts
  const lineStarts = words.map((lw) => lw[0]?.[0] ?? 0);
  const lineEnds = words.map((lw) => _.last(lw)?.[1] ?? 0);
  const lineIdxAt = (t: number): number => {
    let best = 0;
    for (let k = 0; k < lineStarts.length; k++) {
      if (lineStarts[k] <= t + 0.18) best = k;
    }
    return best;
  };
  const beatSpanLines = (t0: number, t1: number) =>
    script.lines.filter((_l, k) => lineEnds[k] > t0 + 0.12 && lineStarts[k] < t1 - 0.12);
  const beatSpanText = (t0: number, t1: number): string =>
    beatSpanLines(t0, t1)
      .map((l) => `${l.text} ${l.screen || ""} ${l.idea || ""}`)
      .join(" ");

  const panelPromptMap = new Map(panels.map((p) => [p.id, p.prompt]));
  const isInsertedGraphic = (k: BornasBeatKind): boolean =>
    k !== "panel" && k !== "scene" && k !== "chapter" && k !== "split" && k !== "rew";
  const nearGraphic = (atT: number, minGap = 4.5): boolean =>
    beats.some((x) => isInsertedGraphic(x.kind) && Math.abs(x.t0 - atT) < minGap);
  const canPromotePanel = (b: BornasBeat, idx: number, allowNearEnd = false): boolean => {
    const nextT = beats[idx + 1]?.t0 ?? total;
    return (
      b.kind === "panel" &&
      b.t0 > turnT + 4.5 &&
      b.t0 < (allowNearEnd ? total - 3.5 : total - 6.5) &&
      !b.foreshadow &&
      !b.panelB &&
      !b.bubble &&
      !b.counter &&
      !b.poll &&
      nextT - b.t0 >= 2.1 &&
      !nearGraphic(b.t0, 4.5)
    );
  };

  if (total >= 55) {
    // 1) Guarantee a Tactical Theater Map on invasion / border / front-line movement (after childhood setup)
    if (!beats.some((b) => b.kind === "map")) {
      let mIdx = beats.findIndex((b, idx) => canPromotePanel(b, idx) && b.t0 > turnT + 18 && MAP_CUE_RE.test(beatSpanText(b.t0, beats[idx + 1]?.t0 ?? total)));
      if (mIdx < 0) {
        mIdx = beats.findIndex((b, idx) => canPromotePanel(b, idx) && b.t0 >= total * 0.28 && b.t0 <= total * 0.46);
      }
      if (mIdx >= 0) {
        const b = beats[mIdx];
        const nextT = beats[mIdx + 1]?.t0 ?? total;
        const spanLns = beatSpanLines(b.t0, nextT);
        const ln = spanLns.find((l) => MAP_CUE_RE.test(l.text)) || spanLns[0] || script.lines[lineIdxAt(b.t0)] || script.lines[0];
        const prevLoc =
          _.findLast(beats.slice(0, mIdx), (p) => Boolean(p.label?.text || p.plate?.text))?.label?.text ||
          _.findLast(beats.slice(0, mIdx), (p) => Boolean(p.plate?.text))?.plate?.text ||
          "HOMELAND";
        const destLoc = str(b.plate?.text || ln.screen || "BORDER FRONT", 20).toUpperCase();
        const pinBg = b.panel;
        b.kind = "map";
        b.map = {
          from: str(prevLoc, 20).toUpperCase(),
          to: destLoc === str(prevLoc, 20).toUpperCase() ? "FRONT LINE" : destLoc,
          title: "THEATER OF OPERATIONS",
          sub: str(ln.text, 40).toUpperCase(),
          ...(pinBg ? { pinBg } : {}),
          callouts: [{ text: str(ln.screen || "INVASION FRONT", 20).toUpperCase(), t: _.round(b.t0 + 0.52, 3) }],
          stamp: "WAR ZONE",
          t: b.t0,
        };
        delete b.plate;
        delete b.label;
      }
    }

    // 2) Guarantee an Archive Subject File ("dossier") with wax seal, portrait & rubber stamp zoom
    if (!beats.some((b) => b.kind === "paper" && b.paper?.variant === "dossier")) {
      let dIdx = beats.findIndex((b, idx) => canPromotePanel(b, idx) && b.t0 > turnT + 16 && DOSSIER_CUE_RE.test(beatSpanText(b.t0, beats[idx + 1]?.t0 ?? total)));
      if (dIdx < 0) {
        dIdx = beats.findIndex((b, idx) => canPromotePanel(b, idx) && b.t0 >= total * 0.5 && b.t0 <= total * 0.68);
      }
      if (dIdx >= 0) {
        const b = beats[dIdx];
        const nextT = beats[dIdx + 1]?.t0 ?? total;
        const ln = beatSpanLines(b.t0, nextT)[0] || script.lines[lineIdxAt(b.t0)] || script.lines[0];
        b.kind = "paper";
        b.paper = {
          variant: "dossier",
          portrait: pickPortraitSprite(video, b.t0 > total * 0.65 ? "hero_iconic" : "hero_prime"),
          lines: [
            { text: "MILITARY INTELLIGENCE // SUBJECT FILE", size: "h", t: b.t0 },
            { text: bible.heroName.toUpperCase().slice(0, 28), size: "n", t: _.round(b.t0 + 0.14, 3) },
            { text: `CALLSIGN: ${str(script.series.split("·")[0] || b.plate?.text || "PRIMARY TARGET", 26).toUpperCase()}`, size: "l", t: _.round(b.t0 + 0.3, 3) },
            { text: str(ln.text, 44).toUpperCase(), size: "l", t: _.round(b.t0 + 0.48, 3) },
          ],
          stamp: { text: /hunt|target|wanted|sniper/i.test(ln.text) ? "HUNTED" : "CLASSIFIED", t: _.round(b.t0 + 0.72, 3) },
        };
        delete b.plate;
        delete b.label;
      }
    }

    // 3) Guarantee a Claustrophobic Eyes-in-the-Dark Slit on ambush / trench / darkness beats
    if (!beats.some((b) => b.kind === "eyes")) {
      const eIdx = beats.findIndex((b, idx) => canPromotePanel(b, idx) && EYES_CUE_RE.test(beatSpanText(b.t0, beats[idx + 1]?.t0 ?? total)));
      if (eIdx >= 0) {
        const b = beats[eIdx];
        const nextT = beats[eIdx + 1]?.t0 ?? total;
        const ln = beatSpanLines(b.t0, nextT)[0] || script.lines[lineIdxAt(b.t0)] || script.lines[0];
        b.kind = "eyes";
        b.eyes = {
          sprite: pickPortraitSprite(video, b.t0 > total * 0.65 ? "hero_iconic" : "hero_prime"),
          tone: /blood|wound|fire/i.test(ln.text) ? "blood" : "cool",
          sweat: true,
        };
        delete b.plate;
        delete b.label;
      }
    }

    // 4) Guarantee a Tabletop Polaroid Evidence Slam ("polaroids") with 2 distinct panels & bright red stamp
    if (!beats.some((b) => b.kind === "polaroids")) {
      let pIdx = beats.findIndex((b, idx) => canPromotePanel(b, idx, true) && b.t0 > turnT + 24 && POLAROIDS_CUE_RE.test(beatSpanText(b.t0, beats[idx + 1]?.t0 ?? total)));
      if (pIdx < 0) {
        pIdx = beats.findIndex((b, idx) => canPromotePanel(b, idx, true) && b.t0 >= total * 0.74 && b.t0 <= total * 0.88);
      }
      if (pIdx >= 0) {
        const b = beats[pIdx];
        const nextT = beats[pIdx + 1]?.t0 ?? total;
        const ln = beatSpanLines(b.t0, nextT)[0] || script.lines[lineIdxAt(b.t0)] || script.lines[0];
        const curP = b.panel || _.last(storyPanels) || panels[0]?.id;
        const prevP =
          _.findLast(beats.slice(0, pIdx), (x) => Boolean(x.panel) && x.panel !== curP)?.panel ||
          storyPanels.find((pid) => pid !== curP) ||
          panels[0]?.id;
        b.kind = "polaroids";
        b.polaroids = {
          title: "DECLASSIFIED ARCHIVE EVIDENCE",
          cards: [
            { bg: prevP, caption: str(b.plate?.text || ln.screen || "CONFIRMED RECORD", 22).toUpperCase(), crossed: true, t: _.round(b.t0 + 0.12, 3) },
            { bg: curP, caption: str(bible.heroName, 22).toUpperCase(), crossed: false, t: _.round(b.t0 + 0.48, 3) },
          ],
          stamp: "ARCHIVED",
        };
        delete b.plate;
        delete b.label;
      }
    }

    // 5) Guarantee a 4-Polaroid Life Recap Montage near the final summary if none exists yet
    if (!beats.some((b) => b.kind === "montage")) {
      const lastSplitIdx = _.findLastIndex(beats, (b) => b.kind === "split");
      const searchEnd = lastSplitIdx > 2 ? lastSplitIdx - 1 : beats.length - 1;
      let candIdx = -1;
      for (let k = searchEnd; k >= Math.max(2, searchEnd - 3); k--) {
        if (beats[k].kind === "panel" && beats[k].t0 >= total * 0.72 && !nearGraphic(beats[k].t0, 2.5)) {
          candIdx = k;
          break;
        }
      }
      if (candIdx >= 0) {
        const mb = beats[candIdx];
        const nextT = beats[candIdx + 1]?.t0 ?? total;
        const dur = Math.max(1.4, nextT - mb.t0);
        const pool =
          storyPanels.length >= 4
            ? [0.08, 0.36, 0.68, 0.92].map((q) => storyPanels[Math.min(storyPanels.length - 1, Math.floor(q * storyPanels.length))])
            : [...hookPanelIds, ...storyPanels].slice(0, 4);
        while (pool.length < 4 && panels[0]) pool.push(panels[pool.length % panels.length].id);
        mb.kind = "montage";
        mb.montage = {
          bgs: pool.slice(0, 4),
          caps: ["ORIGIN", "TRIAL", "LEGEND", "LEGACY"],
          capT: [0, 1, 2, 3].map((k) => _.round(mb.t0 + k * Math.min(0.42, (dur * 0.65) / 4), 3)),
        };
        delete mb.plate;
        delete mb.label;
      }
    }

    // 6) Guarantee an Archive Personnel Roster ("records") OR wide-scene 2.5D Fire/Pinboard insert so mid-story beats never feel repetitive
    if (!beats.some((b) => b.kind === "records" || b.kind === "board")) {
      const rIdx = beats.findIndex(
        (b, idx) =>
          canPromotePanel(b, idx) &&
          b.t0 > total * 0.44 &&
          b.t0 < total * 0.84,
      );
      if (rIdx >= 0) {
        const rb = beats[rIdx];
        const rivalSup = bible.supporting.find((s) => /rival|enemy|commander|soviet|target|antagonist|general|boss|traitor|killer|officer/i.test(`${s.role} ${s.desc}`));
        rb.kind = "board";
        rb.board = {
          title: `${str(script.series.split("·")[0] || bible.heroName, 24).toUpperCase()} // DOSSIER NETWORK`,
          nodes: [
            { sprite: pickPortraitSprite(video, "hero_iconic"), label: str(bible.heroName, 20), crossed: false, t: rb.t0 },
            { sprite: pickPortraitSprite(video, "hero_prime"), label: str(rivalSup?.name || "ENEMY COMMAND", 20), crossed: true, t: _.round(rb.t0 + 0.24, 3) },
          ],
          stamp: "PRIMARY TARGET",
        };
        delete rb.plate;
        delete rb.label;
      }
    }
  }

  // Ensure any AI-authored polaroids have concrete panel backgrounds
  for (let i = 0; i < beats.length; i++) {
    const b = beats[i];
    if (b.kind === "polaroids" && b.polaroids) {
      b.polaroids.cards.forEach((cd, idx) => {
        if (!cd.bg) {
          cd.bg = storyPanels[Math.min(storyPanels.length - 1, Math.max(0, idx * 2))] || panels[0]?.id || "sc_001";
        }
      });
    }
  }

  // Layer live weather, "Remember..." callback Polaroids, hand-drawn red marker circles, sliding field notes & subscribe scroll toast onto remaining panel beats
  let lastMarkT = -99;
  let lastNoteT = -99;
  let lastMemT = -99;
  let subToastPlaced = false;
  for (let i = 0; i < beats.length; i++) {
    const b = beats[i];
    if (b.kind !== "panel") continue;
    const t1 = beats[i + 1]?.t0 ?? total;
    const dur = Math.max(0.4, t1 - b.t0);
    const li = lineIdxAt(b.t0);
    const ln = script.lines[li] || script.lines[0];
    const spanText = beatSpanText(b.t0, t1) || ln.text;
    const pText = `${spanText} ${b.panel ? panelPromptMap.get(b.panel) || "" : ""}`;

    // Per-scene atmospheric particles
    if (!b.weather) {
      if (SNOW_RE.test(pText)) b.weather = "snow";
      else if (EMBERS_RE.test(pText)) b.weather = "embers";
      else if (DUST_RE.test(pText)) b.weather = "dust";
    }

    // "Remember..." callback Polaroid inset
    if (!b.memory && b.t0 > turnT + 14 && dur >= 2.1 && b.t0 - lastMemT >= 20 && CALLBACK_RE.test(spanText)) {
      const earlier = beats
        .slice(0, i)
        .filter((x) => x.t0 >= turnT && x.t0 < b.t0 - 8 && Boolean(x.panel))
        .map((x) => x.panel!);
      const refPanel = earlier[Math.min(1, Math.max(0, earlier.length - 1))] || storyPanels[0];
      if (refPanel) {
        b.memory = {
          bg: refPanel,
          caption: str(ln.screen || "EARLIER MEMORY", 20).toUpperCase(),
          t: _.round(b.t0 + 0.24, 3),
        };
        lastMemT = b.t0;
      }
    }

    // Hand-drawn red marker circle (or spotlight focus when unmeasured) around key props/details
    if (!b.mark && !b.label && !b.bubble && !b.foreshadow && dur >= 1.9 && b.t0 - lastMarkT >= 16 && MARK_DETAIL_RE.test(spanText)) {
      b.mark = { r: 86, t: _.round(b.t0 + 0.34, 3) };
      lastMarkT = b.t0;
    }

    // Sliding yellow ruled Archive / Medical / Field Note
    if (!b.note && !b.memory && !b.bubble && !b.counter && !b.foreshadow && b.t0 > turnT + 12 && dur >= 2.2 && b.t0 - lastNoteT >= 16 && NOTE_OBSERVE_RE.test(spanText)) {
      const noteLine = beatSpanLines(b.t0, t1).find((l) => NOTE_OBSERVE_RE.test(l.text)) || ln;
      b.note = {
        header: /hospital|wake|doctor|psychiatrist/i.test(noteLine.text) ? "MEDICAL ARCHIVE // RECORD" : "ARCHIVE FIELD NOTE",
        quote: str(noteLine.text, 54),
        sub: bible.heroName.toUpperCase().slice(0, 24),
        t: _.round(b.t0 + 0.14, 3),
      };
      lastNoteT = b.t0;
    }

    // One subtle Ghost parchment Subscribe Scroll Toast around ~38% of the video
    if (!subToastPlaced && total >= 60 && b.t0 >= total * 0.34 && b.t0 <= total * 0.52 && dur >= 2.5 && !b.note && !b.memory && !b.counter && !b.poll) {
      b.subToast = { t: _.round(b.t0 + 0.28, 3) };
      subToastPlaced = true;
    }
  }

  // Clamp flipT and overlay timestamps strictly inside each beat's [t0, t1) window, plus attach Ghost contextPill & auto counters
  const seriesShort = str(script.series || bornasHeroName(script.hero) || script.title, 24).toUpperCase();
  let lastCounterT = -99;
  for (let i = 0; i < beats.length; i++) {
    const b = beats[i];
    delete b.endCard;
    const t1 = beats[i + 1]?.t0 ?? total;
    const dur = Math.max(0.4, t1 - b.t0);
    if (b.panelB) {
      if (dur < 1.1) {
        delete b.panelB;
        delete b.flipT;
      } else {
        b.flipT = _.round(_.clamp(b.flipT ?? b.t0 + dur * 0.48, b.t0 + 0.42, t1 - 0.38), 3);
      }
    }
    for (const ov of [b.tag, b.plate, b.label, b.bubble, b.counter, b.memory, b.note, b.mark, b.subToast]) {
      if (ov) ov.t = _.round(_.clamp(ov.t, b.t0 + 0.08, Math.max(b.t0 + 0.1, t1 - 0.35)), 3);
    }
    if (b.counter && b.plate) {
      if (!b.counter.sub && b.plate.sub) b.counter.sub = b.plate.sub.slice(0, 22);
      delete b.plate;
    }
    // Auto big counter on dramatic numeric tolls
    if (b.kind === "panel" && !b.counter && dur >= 2.1 && b.t0 - lastCounterT >= 32) {
      const mStat = (b.plate?.text || "").match(STAT_COUNTER_RE);
      if (mStat) {
        const val = (mStat[3] || `${mStat[1]} ${mStat[2]}`).toUpperCase().slice(0, 16);
        b.counter = { value: val, ...(b.plate?.sub ? { sub: b.plate.sub.slice(0, 22) } : {}), t: _.round(b.t0 + 0.22, 3) };
        delete b.plate;
        lastCounterT = b.t0;
      }
    }
    // Attach Ghost top-right context pill ("SERIES · CHAPTER") on clean story beats
    if (b.kind === "panel" && b.t0 >= turnT) {
      const activeChap = _.findLast(chapterMeta, (cm) => cm.t <= b.t0 + 0.1);
      b.contextPill = activeChap ? `${seriesShort} · ${activeChap.title.toUpperCase().slice(0, 20)}` : seriesShort;
    }
  }

  // Attach mid-roll interactive Poll Card around ~50% on videos >= 210s
  const pollText = BORNAS_POLL_TEXT[job.channel.language] || BORNAS_POLL_TEXT.en;
  if (total >= 210 && !beats.some((b) => b.poll)) {
    const midTarget = total * 0.5;
    const cand = _.minBy(
      beats.filter((b, idx) => {
        const nextT = beats[idx + 1]?.t0 ?? total;
        return b.kind === "panel" && !b.counter && b.t0 > turnT + 25 && b.t0 < total - 35 && nextT - b.t0 >= 3.2;
      }),
      (b) => Math.abs(b.t0 - midTarget),
    );
    if (cand) {
      cand.poll = {
        question: pollText.QUESTION,
        placeholder: pollText.PLACEHOLDER,
        support: pollText.SUPPORT,
        items: pollText.ITEMS,
        t: _.round(cand.t0 + 0.25, 3),
        dur: 4.2,
      };
    }
  }

  // Append a dedicated standalone closing beat for the two-page candle Lore Book AFTER the final spoken line finishes so the climax visual beat plays 100% unobstructed
  const closingQuestion =
    _.findLast(script.lines, (l) => l.text.includes("?"))?.text ||
    _.last(script.lines)?.text ||
    pollText.QUESTION;
  const lastSpokenEnd = _.last(_.last(words))?.[1] ?? Math.max(4, total - BORNAS_LIMITS.END_HOLD);
  const prevEndBeatT0 = _.last(beats)?.t0 ?? 0;
  const endBeatT0 = _.round(Math.max(prevEndBeatT0 + 1.5, lastSpokenEnd + 0.15), 3);
  const finalTotal = _.round(Math.max(total, endBeatT0 + 3.8), 3);
  const closingPanel = _.findLast(beats, (b) => Boolean(b.panel))?.panel || _.last(panels)?.id;
  const cta = BORNAS_CTA[job.channel.language] || BORNAS_CTA.en;
  beats.push({
    t0: endBeatT0,
    kind: "panel",
    ...(closingPanel ? { panel: closingPanel, bg: closingPanel } : {}),
    dark: 0.35,
    cast: [],
    subject: 0,
    frame: "wide",
    cam: "pull",
    endCard: {
      text: cta.TITLE,
      sub: cta.SUB,
      question: str(closingQuestion, 96),
      t: endBeatT0,
    },
  });

  const recap = beats.find((b) => b.kind === "montage" && b.t0 > turnT);
  const bookText = BORNAS_BOOK_TEXT[job.channel.language] || BORNAS_BOOK_TEXT.en;
  const channelName = job.channel.name || "Born in Lore";
  const channelHandle = "@" + (channelName.toLowerCase().replace(/[^a-z0-9]+/g, "") || "borninlore");

  video.panels = panels;
  log(BORNAS_LOG.SHOTS_DONE(beats.length));

  return {
    total: finalTotal,
    series: script.series || script.title.toUpperCase().slice(0, BORNAS_LIMITS.SERIES_MAX),
    channelHandle,
    look: job.channel.topic,
    art: job.channel.topic === "anime" ? "anime" : "",
    lang: job.channel.language,
    channelName,
    endQuestion: str(closingQuestion, 96),
    bookText,
    pollText,
    subtitles: job.channel.subtitles !== false,
    sfxEnabled: job.channel.sfxEnabled !== false,
    words: words.map((w, i) => {
      const toks = bornasTokens(script.lines[i]?.text || "");
      return w.map(([s, e], j) => [s, e, toks[j] || ""] as [number, number, string]);
    }),
    turnT,
    recapT: recap ? recap.t0 : _.round(total * 0.86, 3),
    pxPerM: BORNAS_LIMITS.PX_PER_M,
    panels,
    ground: {},
    bgDesc: Object.fromEntries(panels.map((p) => [p.id, p.prompt])),
    sprites: Object.fromEntries(
      (video.sprites || []).map((s) => [
        s.name,
        {
          kind: s.kind,
          heightM: s.heightM,
          ...(s.ann ? { ann: s.ann } : {}),
          ...(s.char ? { char: s.char, person: s.person } : {}),
        },
      ]),
    ),
    bgAnn: {},
    onsets: _.sortBy(words.flatMap((w) => w.map((x) => x[0]))),
    beats,
  };
};

export const planBornasShots = async (job: BornasJob, video: BornasVideo, script: BornasScript, log: Log, signal?: AbortSignal): Promise<BornasPlan> => {
  const words = video.words || [];
  const bible = defaultBibleFor(script, video);
  const raw: Obj[] = [];
  const chunks = _.chunk(
    script.lines.map((_l, i) => i),
    STORYBOARD_CHUNK_LINES,
  );
  const explicitBirthIdx = script.lines.findIndex((l, idx) => idx > 0 && idx <= Math.min(16, Math.floor(script.lines.length * 0.4)) && BIRTH_LINE_RE.test(l.text));
  const pauseIdx = script.lines.findIndex((l) => l.pause);
  const turnLineIdx =
    explicitBirthIdx >= 0
      ? explicitBirthIdx
      : pauseIdx >= 0 && pauseIdx <= Math.ceil(script.lines.length * 0.25) && pauseIdx + 1 < script.lines.length
        ? pauseIdx + 1
        : Math.min(4, Math.max(1, Math.floor(script.lines.length * 0.1)));

  const fallbackAnalysis = job.analysis || {
    key: "default",
    transcript: "",
    wordsPerMinute: 155,
    shotMedian: 3.2,
    shotCount: 60,
    sentenceSeconds: 2.8,
    formula: "",
    narration: "",
    shots: "Brisk hook cuts, VHS rewind at birth turn, unified full-frame dark documentary illustrations.",
    texts: "Uppercase location plates, curved white arrow labels, speech bubbles on quotes.",
    art: bornasStyleLine(job.channel.topic),
  };

  for (const [k, idx] of chunks.entries()) {
    signal?.throwIfAborted();
    log(BORNAS_LOG.STORYBOARD_CHUNK(idx[0] + 1, _.last(idx)! + 1));
    const isFirst = k === 0;
    const isLast = k === chunks.length - 1;
    const prompt = BORNAS_PROMPT.STORYBOARD_PLAN({
      lines: idx.map((i) => ({
        index: i,
        text: script.lines[i].text,
        idea: script.lines[i].idea,
        screen: script.lines[i].screen,
        sub: script.lines[i].sub,
        kind: script.lines[i].kind,
        words: bornasTokens(script.lines[i].text),
        start: words[i]?.[0]?.[0] ?? 0,
        end: _.last(words[i])?.[1] ?? 0,
      })),
      bible,
      analysis: fallbackAnalysis,
      first: isFirst,
      last: isLast,
      topic: job.channel.topic,
    });

    const res = await bornasAiCached<{ beats?: unknown } | null>({
      dir: bornasVideoDir(job, video, BORNAS_DIR.SHOTS),
      prefix: `${BORNAS_AI_CACHE.SHOTS_PREFIX}sb_`,
      ai: job.ai.directAi,
      prompt,
      artifact: BORNAS_ARTIFACT.STORYBOARD,
      log,
      signal,
      ok: (r) => Array.isArray(r?.beats) && r!.beats.length > 0,
    }).catch(() => null);

    const chunkBeats = Array.isArray(res?.beats) && res!.beats.length ? (res!.beats as Obj[]) : fallbackBeatsForChunk(idx, script, isFirst, isLast, turnLineIdx);
    raw.push(...chunkBeats);
  }

  return buildBornasPlanFromRaw(raw, job, video, script, log);
};
