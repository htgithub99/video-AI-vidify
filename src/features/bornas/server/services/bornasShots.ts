import _ from "lodash";
import { BORNAS_AI_CACHE, BORNAS_BOOK_TEXT, BORNAS_BUSTS, BORNAS_CHAPTER, BORNAS_CHAPTER_LABEL, BORNAS_CTA, BORNAS_DIR, BORNAS_LIMITS, BORNAS_POLL_TEXT, BORNAS_ROTATION, bornasChapterLines, bornasHeroName, bornasRoman, bornasTokens } from "../../constants/bornasConfig.js";
import { BORNAS_ARTIFACT, BORNAS_PROMPT } from "../../constants/bornasPrompts.js";
import { BORNAS_ERROR, BORNAS_LOG } from "../../constants/bornasServerText.js";
import type { BornasBackground, BornasBgAnn, BornasSpriteAnn, BornasJob, BornasLine, BornasScript, BornasTopic, BornasVideo } from "../../types/bornas.js";
import { rotateBornasBeats } from "./bornasRotate.js";
import { bornasAiCached } from "./bornasAiCache.js";
import { bornasVideoDir } from "./bornasVoice.js";
type Log = (text: string, level?: "info" | "warn" | "error") => void;
type Obj = Record<string, unknown>;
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
type At = { t: number };
export interface BornasBeat {
  t0: number;
  kind: "scene" | "bust" | "rew" | "eyes" | "paper" | "map" | "board" | "tv" | "comms" | "records" | "split" | "montage" | "black" | "chapter";
  chapter?: { label: string; title: string; num?: string; variant?: number; bg?: string };
  bg?: string;
  stage?: "full" | "waist";
  fg?: "desk" | "bars" | "fire" | "ots";
  silhouette?: "warm" | "cool" | "fire";
  cast: BornasCast[];
  subject: number;
  frame: "wide" | "medium" | "close";
  cam: "push" | "pull";
  tag?: At & { text: string; sub: string; corner: "tl" | "tr" };
  plate?: At & { text: string; sub: string; at: number | null };
  label?: At & { text: string; sub: string; cast: number };
  bubble?: At & { text: string; cast: number };
  counter?: At & { value: string; sub?: string };
  memory?: At & { bg?: string; sprite?: string; caption?: string };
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
  map?: { from: string; to?: string; title?: string; sub?: string; stamp?: string; t: number };
  board?: { title?: string; nodes: (At & { sprite: string; label: string; crossed?: boolean })[]; stamp?: string };
  tv?: { channel?: string; headline: string; sub?: string; bg?: string; sprite?: string; modern?: boolean };
  comms?: { bg?: string; caller: string; callerLabel: string; listener?: string; bubble?: string };
  records?: { title?: string; cards: (At & { sprite: string; name: string; status: string; stamp?: string })[] };
  split?: { leftBg: string; leftSprite: string; leftTone?: "fire" | "warm" | "cool"; rightBg: string; rightSprite: string; rightTone?: "cool" | "warm" | "fire"; rightLabel?: string };
  montage?: { bgs: string[]; caps: string[]; capT: number[] };
  endCard?: At & { text: string; sub: string; question?: string };
}
export interface BornasPlan {
  total: number;
  series: string;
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
  ground: Record<string, number>;
  sprites: Record<string, { kind: string; heightM: number; ann?: BornasSpriteAnn; char?: string; person?: string; posture?: string; pool?: string }>;
  bgAnn: Record<string, BornasBgAnn>;
  bgDesc: Record<string, string>;
  onsets: number[];
  beats: BornasBeat[];
}
const num = (v: unknown, d: number, lo = -Infinity, hi = Infinity): number => (Number.isFinite(Number(v)) ? _.clamp(Number(v), lo, hi) : d);
const SLOTS = ["l", "cl", "c", "cr", "r"];
const PLACES = ["ground", "wall", "table", "near", "sky"];
const KINDS = ["scene", "bust", "rew", "eyes", "paper", "map", "board", "tv", "comms", "records", "split", "montage", "black"];
const PRESS_TOPICS = new Set<BornasTopic>(["world", "ww", "vietnam", "modern", "game", "wildwest"]);
const MODERN_SCREEN_TOPICS = new Set<BornasTopic>(["world", "ww", "vietnam", "modern", "game"]);
const bustStemOf = (s: string): string => s.split(BORNAS_BUSTS.SUFFIX)[0];
const samePerson = (a: string, b: string): boolean => !a.includes("__") && !b.includes("__") && (a.includes(BORNAS_BUSTS.SUFFIX) && b.includes(BORNAS_BUSTS.SUFFIX) ? bustStemOf(a) === bustStemOf(b) : a.split("_").slice(0, 2).join("_") === b.split("_").slice(0, 2).join("_"));
const str = (v: unknown, max = 80): string =>
  String(v ?? "")
    .trim()
    .slice(0, max);
const TEXT_RULE = { DATE: /(\b\d{1,2}\/\d{1,2}\/\d{3,4}\b|\b\d{1,2}\/\d{4}\b|\b1[0-9]{3}\b|\b20\d\d\b|tuổi|\bage\b|years? old)/i, TITLE: /^(chương|chapter|phần|part)\b|:/i, MANY: /\s[·&,]\s|,|&/, QUOTE: /["“”«»]/, TAG_MAX: 26, LABEL_MAX: 22 };
const LIVING = new Set(["person", "animal"]);
const typeTexts = (beat: BornasBeat, kindOf: (cast: number) => string, quote: boolean): void => {
  const moveToPlate = (text: string, sub: string, t: number, at: number | null = null) => {
    if (!beat.plate) beat.plate = { text, sub, t, at };
  };
  if (beat.label) {
    const l = beat.label;
    const bad = TEXT_RULE.TITLE.test(l.text) || TEXT_RULE.MANY.test(l.text) || l.text.length > TEXT_RULE.LABEL_MAX || kindOf(l.cast) !== "person";
    if (TEXT_RULE.DATE.test(l.text) && !beat.tag && l.text.length <= TEXT_RULE.TAG_MAX && !/[a-zà-ỹ]{4,}\s+[a-zà-ỹ]{4,}/i.test(l.text.replace(TEXT_RULE.DATE, ""))) {
      beat.tag = { text: l.text, sub: l.sub, corner: "tl", t: l.t };
      delete beat.label;
    } else if (bad) {
      moveToPlate(l.text, l.sub, l.t);
      delete beat.label;
    }
  }
  if (beat.plate) {
    const p = beat.plate;
    if (quote && (TEXT_RULE.QUOTE.test(p.text) || /[!?]$/.test(p.text.trim()))) {
      const speaker = beat.cast.findIndex((_c, i) => kindOf(i) === "person");
      if (speaker >= 0 && !beat.bubble) {
        beat.bubble = { text: p.text.replace(/["“”«»]/g, "").slice(0, 48), cast: speaker, t: p.t };
        delete beat.plate;
      } else p.at = null;
    } else if (TEXT_RULE.DATE.test(p.text) && p.text.length <= TEXT_RULE.TAG_MAX && !beat.tag && p.at === null) {
      beat.tag = { text: p.text, sub: p.sub, corner: "tl", t: p.t };
      delete beat.plate;
    } else if (p.at !== null && (LIVING.has(kindOf(p.at)) || TEXT_RULE.TITLE.test(p.text))) p.at = null;
  }
  if (beat.tag) beat.tag.corner = "tl";
  if (beat.bubble && !quote) {
    if (!beat.plate) beat.plate = { text: beat.bubble.text, sub: "", at: null, t: beat.bubble.t };
    delete beat.bubble;
  }
  if (beat.bubble) beat.bubble.text = beat.bubble.text.replace(/["“”«»]/g, "");
  if (beat.kind === "bust" && beat.plate && beat.cast.length === 1) {
    beat.plate.at = null;
  }
};

const SLOT_X: Record<string, number> = { l: 520, cl: 760, c: 960, cr: 1160, r: 1400 };
const STAND_STATIC_RE = /(?:^|_)(?:stand|standing|sit|sitting|seated|kneel|kneeling|lie|lying|watch|idle|wait)(?:_|$)/i;
const WALK_MOVE_RE = /(?:^|_)(?:walk|walking|run|running|ride|riding|gallop|march|marching|charge|charging)(?:_|$)/i;
const WEAPON_RE = /(?:mp40|rifle|gun|pistol|revolver|musket|carbine|bow|spear|sword|katana|aim|shoot|firing)/i;
const ESCAPE_TEXT_RE = /\b(?:gets? .* out|smuggl\w*|sneak\w*|slip\w* past|escap\w* past|leaves? the gate|past the guard)\b/i;
const HANDOFF_INTERACT_RE = /\b(?:brib\w*|hand\w* over|give|gives|pay|pays|trade\w*|examin\w*|treat\w*|confront\w*|interrogat\w*)\b/i;
const VERDICT_PAPER_RE = /\b(?:sentenced? to death|sentence you to death|death sentence|execution order|royal decree|imperial edict|court verdict|condemned to death)\b/i;
const TABLETOP_BG_RE = /(?:tabletop|desk_top|wood_table|parchment_map|map_table|altar_top)/i;
const CELL_BG_RE = /(?:^|_)(?:cell|dungeon|interrogat\w*|prison|jail|lockup)(?:_|$)/i;
const ARREST_TORTURE_RE = /\b(?:tortur\w*|interrogat\w*|arrest\w*)\b/i;
const BIRTH_LINE_RE = /\b(?:you are born|born in|born into|you are a baby|still a baby|just a baby|newborn|as an infant|as a baby)\b/i;
const ENV_PROP_RE = /(?:barbed_wire|rubble|brick|crate|barrel|fence|bush|rock|stone|puddle|debris|wall_ruin)/i;
const TEACH_SPEAK_RE = /\b(?:father|mother|master|teacher|mentor|general|commander|he|she)\b.*\b(?:taught|teaches|told|said|warns?|orders?)\b/i;
const DEFIANT_SPEAK_RE = /\b(?:name no one|tell you nothing|say nothing|refuse to speak|never betray|never surrender)\b/i;
const GUARD_ROLE_RE = /(?:soldier|guard|policeman|officer|gestapo|inquisitor|sheriff|marshal|jailer|warrior|sentry)/i;
const OWN_FURNITURE_POSE_RE = /(?:sit_desk|write|lie_sick|sit_bedside|wheelchair|armchair|throne)/i;
const MONTH_ONLY_RE = /^(?:JANUARY|FEBRUARY|MARCH|APRIL|MAY|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER)$/i;

const spokenYearOf = (text: string): string => {
  const digits = text.match(/\b(1[0-9]{3}|20[0-2][0-9])\b/);
  if (digits) return digits[1];
  const DECADES: Record<string, string> = { ten: "10", eleven: "11", twelve: "12", thirteen: "13", fourteen: "14", fifteen: "15", sixteen: "16", seventeen: "17", eighteen: "18", nineteen: "19", twenty: "20", thirty: "30", forty: "40", fifty: "50", sixty: "60", seventy: "70", eighty: "80", ninety: "90" };
  const ONES: Record<string, string> = { one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9" };
  const m = text.toLowerCase().match(/\b(eighteen|nineteen)\s+(ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[-\s]+(one|two|three|four|five|six|seven|eight|nine))?\b/);
  if (!m) return "";
  const cen = m[1] === "eighteen" ? "18" : "19";
  const dec = DECADES[m[2]] || "00";
  const one = m[3] ? ONES[m[3]] || "0" : "";
  return one && dec.endsWith("0") ? `${cen}${dec[0]}${one}` : `${cen}${dec}`;
};

const ageTierOf = (spriteOrChar: string): number => {
  const s = spriteOrChar.toLowerCase();
  if (/\b(?:baby|infant|newborn|cradle|crib)\b/.test(s)) return 0;
  if (/(?:^|_)(?:child|kid|boy|girl|young)(?:_|$)/.test(s)) return 1;
  if (/(?:^|_)(?:teen|teenager|youth|early)(?:_|$)/.test(s)) return 2;
  if (/(?:^|_)(?:old|elder|elderly|aged|late)(?:_|$)/.test(s)) return 4;
  return 3;
};

interface SanitizeState {
  usedCradle: boolean;
  mapCount: number;
  erasedMapUsed: boolean;
  boardCount: number;
  cellCount: number;
  dossierCount: number;
  eyesCount: number;
  tvCount: number;
  commsCount: number;
  recordsCount: number;
  splitCount: number;
}

interface SanitizeCtx {
  sprites: Map<string, { kind: string; heightM: number; ann?: BornasSpriteAnn; char?: string; person?: string; posture?: string }>;
  bgs: Map<string, BornasBackground>;
  line?: BornasLine;
  nextLines?: BornasLine[];
  state?: SanitizeState;
  topic?: BornasTopic;
  heroName: string;
  heroPerson?: string;
}

const AIRCRAFT_SPRITE_RE = /(?:^|_)(?:stuka|spitfire|messerschmitt|biplane|triplane|fighter_plane|bomber|zeppelin|airship|helicopter|chopper|huey|zero_fighter|mustang|b17|b29|fokker|albatros|flying_saucer|ufo|space_fighter|jet_fighter)(?:_|$)|^ww[12]_air__/i;
const ROOM_FURN_PROP_RE = /(?:^|_)(?:map_table|low_table|office_desk|writing_desk|study_desk|desk|chair|stool|bench|bed|cot|bunk|cabinet|filing_cabinet|wardrobe|bookshelf|shelf|flag_pole|flagpole|sacred_pole|banner|cannon|artillery|cart|wagon)(?:_|$)/i;
const CRADLE_SPRITE_RE = /(?:cradle|crib|swaddled|newborn|infant)/i;
const CLIMAX_SILHOUETTE_RE = /\b(?:you are shot|firing squad|executed|assassinat\w*|pull\w* the trigger|gunned down|burned at the stake)\b/i;

const sanitizeBeatBlocking = (beat: BornasBeat, ctx: SanitizeCtx): void => {
  const { sprites, bgs, line, nextLines = [], state, topic, heroName, heroPerson } = ctx;
  const lineText = line?.text || "";
  const lineIdea = line?.idea || "";
  const lineScreen = line?.screen || "";
  const isQuote = line?.kind === "quote";
  const combinedText = `${lineText} ${lineIdea}`;
  const heroPortrait =
    [...sprites.keys()].find((n) => sprites.get(n)?.kind === "bust" && /_b_(?:r|fierce)(?:_[rl])?$/i.test(n)) ||
    [...sprites.keys()].find((n) => sprites.get(n)?.kind === "bust") ||
    [...sprites.keys()].find((n) => sprites.get(n)?.kind === "person" && (!heroPerson || sprites.get(n)?.person === heroPerson) && ageTierOf(n) >= 2);

  // 0. Universal Aircraft Sky Layer & Duplicate Cavalry Mount Guard:
  for (const c of beat.cast) {
    const sp = sprites.get(c.sprite);
    if (sp?.kind === "aircraft" || AIRCRAFT_SPRITE_RE.test(c.sprite)) {
      c.place = "sky";
      c.move ||= "l";
    }
  }
  const hasMountedPerson = beat.cast.some((c) => {
    const sp = sprites.get(c.sprite);
    return sp?.kind === "person" && (sp.posture === "ride" || /(?:ride|riding|mounted|cavalry|horseback|gallop)/i.test(c.sprite));
  });
  if (hasMountedPerson) {
    beat.cast = beat.cast.filter((c) => {
      const sp = sprites.get(c.sprite);
      return !(sp?.kind !== "person" && /(?:horse|stallion|mare|cavalry_horse|pony|camel_mount)/i.test(c.sprite));
    });
  }

  // 1. Formal Verdict / Decree / Death Sentence Paper Law & Era-Safe Paper Variants:
  if (VERDICT_PAPER_RE.test(lineText) && beat.kind !== "paper" && (TABLETOP_BG_RE.test(beat.bg || "") || /DEATH SENTENCE|EXECUTION|DECREE|VERDICT/i.test(beat.plate?.text || lineScreen))) {
    const cleanHero = bornasHeroName(heroName || "THE ACCUSED").toUpperCase();
    const isInitial = /\bwill be\b/i.test(lineText);
    const stampText = (beat.plate?.text || lineScreen || "DEATH SENTENCE").toUpperCase().slice(0, 26);
    beat.kind = "paper";
    beat.keep = true;
    beat.cast = [];
    delete beat.plate;
    delete beat.tag;
    beat.paper = {
      variant: "decree",
      lines: [
        { text: isInitial ? "HIGH TRIBUNAL" : "OFFICIAL ORDER", size: "h", t: beat.t0 },
        { text: cleanHero, size: "n", t: _.round(beat.t0 + 0.25, 3) },
        { text: isInitial ? "CAPITAL CONVICTION" : "EXECUTION ORDER", size: "l", t: _.round(beat.t0 + 0.5, 3) },
      ],
      stamp: { text: stampText, t: _.round(beat.t0 + 0.65, 3) },
    };
    return;
  }
  if (beat.kind === "paper" && beat.paper) {
    const paperText = `${combinedText} ${beat.paper.lines.map((l) => l.text).join(" ")} ${beat.paper.stamp?.text || ""}`;
    if (beat.paper.variant === "press" && topic && !PRESS_TOPICS.has(topic)) {
      beat.paper.variant = "decree";
    }
    if (!beat.paper.variant) {
      if ((state?.dossierCount ?? 0) < 1 && /\b(?:dossier|record|cleared|annulled|rehabilitat\w*|prisoner|file|callsign|identity|supreme court)\b/i.test(paperText)) {
        beat.paper.variant = "dossier";
        if (state) state.dossierCount += 1;
      } else if ((!topic || PRESS_TOPICS.has(topic)) && /\b(?:newspaper|press|headline|gazette|herald|times|breaking|war declared)\b/i.test(paperText)) {
        beat.paper.variant = "press";
      } else {
        beat.paper.variant = "decree";
      }
    }
    if ((beat.paper.variant === "press" || beat.paper.variant === "dossier") && (!beat.paper.portrait || !sprites.has(beat.paper.portrait)) && heroPortrait) {
      beat.paper.portrait = heroPortrait;
    }
    return;
  }
  if (beat.kind === "map") {
    if (!beat.map?.from) {
      beat.kind = "scene";
    } else {
      if (state) state.mapCount += 1;
      return;
    }
  }
  if (beat.kind === "board") {
    const validNodes = (beat.board?.nodes || []).filter((nd) => sprites.has(nd.sprite));
    if (validNodes.length < 2) {
      beat.kind = "scene";
      delete beat.board;
    } else {
      beat.board!.nodes = validNodes.slice(0, 4);
      if (state) state.boardCount += 1;
      return;
    }
  }
  if (beat.kind === "eyes") {
    const eyeSprite = (beat.eyes?.sprite && sprites.has(beat.eyes.sprite) ? beat.eyes.sprite : undefined) || heroPortrait;
    beat.eyes = {
      ...(eyeSprite ? { sprite: eyeSprite } : {}),
      tone: beat.eyes?.tone || (beat.warm ? "warm" : "cool"),
      sweat: beat.eyes?.sweat !== false,
    };
    beat.cast = [];
    if (state) state.eyesCount += 1;
    return;
  }
  if (beat.kind === "tv") {
    if ((topic && !MODERN_SCREEN_TOPICS.has(topic)) || !beat.tv?.headline) {
      beat.kind = "scene";
      delete beat.tv;
    } else {
      const tvBg = (beat.tv.bg && bgs.has(beat.tv.bg) && !TABLETOP_BG_RE.test(beat.tv.bg) ? beat.tv.bg : undefined) || [...bgs.keys()].find((k) => !TABLETOP_BG_RE.test(k));
      beat.tv = {
        ...beat.tv,
        ...(tvBg ? { bg: tvBg } : {}),
        ...(beat.tv.sprite && sprites.has(beat.tv.sprite) ? { sprite: beat.tv.sprite } : {}),
        modern: topic === "modern" || topic === "game" || /\b20[0-2]\d\b/.test(combinedText),
      };
      beat.cast = [];
      delete beat.plate;
      if (state) state.tvCount += 1;
      return;
    }
  }
  if (beat.kind === "comms") {
    if ((topic && !MODERN_SCREEN_TOPICS.has(topic)) || !beat.comms?.caller || !sprites.has(beat.comms.caller)) {
      beat.kind = "scene";
      delete beat.comms;
    } else {
      const comBg = (beat.comms.bg && bgs.has(beat.comms.bg) && !TABLETOP_BG_RE.test(beat.comms.bg) ? beat.comms.bg : undefined) || (beat.bg && !TABLETOP_BG_RE.test(beat.bg) ? beat.bg : undefined) || [...bgs.keys()].find((k) => !TABLETOP_BG_RE.test(k));
      const listener =
        (beat.comms.listener && sprites.has(beat.comms.listener) && beat.comms.listener !== beat.comms.caller ? beat.comms.listener : undefined) ||
        [...sprites.keys()].find((n) => n !== beat.comms!.caller && sprites.get(n)?.kind === "person" && (!heroPerson || sprites.get(n)?.person === heroPerson) && ageTierOf(n) >= 2);
      beat.comms = {
        ...beat.comms,
        ...(comBg ? { bg: comBg } : {}),
        ...(listener ? { listener } : {}),
      };
      beat.cast = [];
      delete beat.plate;
      if (state) state.commsCount += 1;
      return;
    }
  }
  if (beat.kind === "records") {
    const validCards = (beat.records?.cards || []).filter((cd) => sprites.has(cd.sprite));
    if (validCards.length < 2) {
      beat.kind = "scene";
      delete beat.records;
    } else {
      beat.records!.cards = validCards.slice(0, 4);
      beat.cast = [];
      delete beat.plate;
      if (state) state.recordsCount += 1;
      return;
    }
  }
  if (beat.kind === "split") {
    const sp = beat.split;
    const valid = !!(sp && bgs.has(sp.leftBg) && bgs.has(sp.rightBg) && sprites.has(sp.leftSprite) && sprites.has(sp.rightSprite));
    if (!valid) {
      beat.kind = "scene";
      delete beat.split;
    } else {
      beat.cast = [];
      delete beat.plate;
      if (state) state.splitCount += 1;
      return;
    }
  }

  // 2. Escape Action vs Bust Guard: never allow an escape/smuggling action beat to stay as a static portrait bust.
  if (beat.kind === "bust" && ESCAPE_TEXT_RE.test(combinedText)) {
    const guard = [...sprites.keys()].find((n) => sprites.get(n)?.kind === "person" && GUARD_ROLE_RE.test(n));
    const escapee = [...sprites.keys()].find((n) => sprites.get(n)?.kind === "person" && (!heroPerson || sprites.get(n)?.person === heroPerson) && /with_child|carry|walk|run/i.test(n));
    if (guard && escapee) {
      beat.kind = "scene";
      beat.keep = true;
      beat.cast = [
        { sprite: guard, slot: "cl", place: "ground", dir: "l", swap: [] },
        { sprite: escapee, slot: "cr", place: "ground", dir: "r", move: "r", swap: [] },
      ];
      beat.subject = 1;
    }
  }

  // 3. Bust Mood & Defiant Quote Bubble Law
  if (beat.kind === "bust") {
    if (beat.endCard && (!beat.bg || TABLETOP_BG_RE.test(beat.bg))) {
      const outroBg = [...bgs.keys()].find((b) => !TABLETOP_BG_RE.test(b) && /clean.*room|room|steppe|camp|street|gate/i.test(b)) || [...bgs.keys()].find((b) => !TABLETOP_BG_RE.test(b));
      if (outroBg) beat.bg = outroBg;
    }
    if ((isQuote || DEFIANT_SPEAK_RE.test(lineText)) && !beat.bubble && beat.cast.length) {
      const quoteText = isQuote && lineScreen ? lineScreen : DEFIANT_SPEAK_RE.test(lineText) ? "I'll tell you nothing!" : "";
      if (quoteText) beat.bubble = { text: quoteText.replace(/["“”«»]/g, "").slice(0, 44), cast: 0, t: _.round(beat.t0 + 0.35, 3) };
    }
    return;
  }

  if (beat.kind !== "scene") return;

  // 3b. Documentary Motion Graphic Upgrades (Map Route & Red-String Corkboard Network) to break plain-room repetition:
  if (beat.tag) beat.tag.corner = "tl";
  if (beat.plate && beat.plate.at === null && !beat.tag && beat.plate.text.length <= 18 && (/\b(?:1[0-9]{3}|20[0-2][0-9]|AGE\s*\d+|BC|AD)\b/i.test(`${beat.plate.text} ${beat.plate.sub}`) || /^[A-Z][A-Z\s·.-]{2,15}$/.test(beat.plate.text) && !!beat.plate.sub)) {
    beat.tag = { text: beat.plate.text, sub: beat.plate.sub, corner: "tl", t: beat.plate.t };
    delete beat.plate;
  }
  if (!beat.endCard && beat.t0 > 4) {
    const isErasedMap = /\b(?:on any map|from maps|off the map|vanished from maps)\b/i.test(combinedText);
    const isRouteMap = /\b(?:exiled? to|banished to|deported to|march\w* across)\b/i.test(combinedText);
    if ((state?.mapCount ?? 0) < 2 && ((isErasedMap && !state?.erasedMapUsed) || isRouteMap)) {
      const stopWords = /^(?:You|Your|The|Then|But|And|Now|In|On|At|For|From|Like|When|Where|Who|What|How|After|Before|Inside|Outside|Once|Hero|Man|Woman|Child|Boy|Girl|Soldier)$/;
      const caps = (combinedText.match(/\b[A-Z][a-zA-Z]{2,}(?:\s+[A-Z][a-zA-Z]{2,})?\b/g) || []).filter((w) => !stopWords.test(w));
      const erased = isErasedMap && /\b(?:not exist|vanish\w*|off the map|erased)\b/i.test(combinedText);
      beat.kind = "map";
      beat.keep = true;
      beat.cast = [];
      beat.map = {
        from: (caps[0] || beat.plate?.text || beat.tag?.text || "HOMELAND").toUpperCase().slice(0, 22),
        ...(!erased && caps[1] ? { to: caps[1].toUpperCase().slice(0, 22) } : !erased && /\bexile\w*\b/i.test(lineText) ? { to: "EXILE" } : {}),
        title: (beat.plate?.text || lineScreen || caps[0] || "TERRITORY").toUpperCase().slice(0, 28),
        sub: (erased ? "BORDERS ERASED" : beat.plate?.sub || beat.tag?.sub || "").toUpperCase().slice(0, 28),
        ...(erased ? { stamp: "ERASED" } : {}),
        t: beat.t0,
      };
      delete beat.plate;
      delete beat.tag;
      delete beat.label;
      if (state) {
        state.mapCount += 1;
        if (erased) state.erasedMapUsed = true;
      }
      return;
    }
    if ((state?.boardCount ?? 0) < 1 && /\b(?:secret network|build a network|underground network|found a secret army|conspiracy|syndicate|cell network)\b/i.test(combinedText)) {
      const castPeople = beat.cast.map((c) => c.sprite).filter((n) => sprites.get(n)?.kind === "person" && ageTierOf(n) >= 2);
      const extraAllies = [...sprites.keys()].filter((n) => sprites.get(n)?.kind === "person" && ageTierOf(n) >= 2 && !OWN_FURNITURE_POSE_RE.test(n) && !/(?:aim|prone|ride|dead)/i.test(n) && !castPeople.includes(n));
      const cands = _.uniq([heroPortrait, ...castPeople, ...extraAllies].filter((x): x is string => !!x && sprites.has(x)));
      const seenIdentity = new Set<string>();
      const picked: string[] = [];
      for (const spName of cands) {
        const idKey = sprites.get(spName)?.person || sprites.get(spName)?.char || spName.split("__").pop() || spName;
        if (seenIdentity.has(idKey)) continue;
        seenIdentity.add(idKey);
        picked.push(spName);
        if (picked.length >= 4) break;
      }
      if (picked.length >= 2) {
        const heroShort = bornasHeroName(heroName || "LEADER").split(" ").slice(-1)[0].toUpperCase();
        beat.kind = "board";
        beat.keep = true;
        beat.cast = [];
        beat.board = {
          title: (beat.plate?.text || beat.tag?.text || lineScreen || "SECRET NETWORK").toUpperCase().slice(0, 28),
          nodes: picked.map((spName, idx) => ({
            sprite: spName,
            label: idx === 0 ? heroShort : GUARD_ROLE_RE.test(spName) ? `WATCH 0${idx}` : `CELL 0${idx}`,
            crossed: false,
            t: _.round(beat.t0 + 0.2 * idx, 3),
          })),
          stamp: "CLASSIFIED",
        };
        delete beat.plate;
        delete beat.tag;
        delete beat.label;
        if (state) state.boardCount += 1;
        return;
      }
    }
  }

  // 4. Confined Cell Interrogation / Arrest / Torture Law: use dramatic two-figure bust composition (hero shock/fierce + captor) to avoid cell table/cot collisions.
  if (CELL_BG_RE.test(beat.bg || "") && ARREST_TORTURE_RE.test(lineText)) {
    const shockBust =
      [...sprites.keys()].find((n) => sprites.get(n)?.kind === "bust" && /_b_shock(?:_[rl])?$/i.test(n)) ||
      [...sprites.keys()].find((n) => sprites.get(n)?.kind === "bust" && /_b_(?:fierce|l)(?:_[rl])?$/i.test(n));
    const captor = [...sprites.keys()].find((n) => sprites.get(n)?.kind === "person" && /(?:officer|gestapo|inquisitor|interrogat|guard|sheriff|jailer|general)/i.test(n));
    if (shockBust && captor) {
      beat.kind = "bust";
      beat.keep = true;
      beat.cast = [
        { sprite: shockBust, slot: "l", place: "ground", dir: "r", swap: [] },
        { sprite: captor, slot: "r", place: "ground", dir: "l", swap: [] },
      ];
      beat.subject = 0;
      return;
    }
  }

  // 5. Tabletop Close-up Law: strip stray people and large room furniture, keep unblurred, and pair 2 genuine small tabletop props.
  if (beat.bg && TABLETOP_BG_RE.test(beat.bg) && !beat.endCard) {
    beat.keep = true;
    const isSmallTableProp = (n: string): boolean => {
      const sp = sprites.get(n);
      if (!sp || !["prop", "weapon"].includes(sp.kind) || ENV_PROP_RE.test(n)) return false;
      if (sp.heightM > 0.48) return false;
      return sp.ann?.place === "table" || (!ROOM_FURN_PROP_RE.test(n) && /(?:list|register|ledger|dossier|folder|report|page|letter|envelope|scroll|jar|pass|card|stamp|seal|medal|book|photo|portrait|pliers|cutter|lamp|lantern|watch|coin|key)/i.test(n));
    };
    beat.cast = beat.cast.filter((c) => isSmallTableProp(c.sprite));
    const tableCands = [...sprites.keys()].filter(isSmallTableProp);
    if (!beat.cast.length && tableCands.length) {
      beat.cast.push({ sprite: tableCands[0], slot: "cl", place: "table", dir: "r", swap: [] });
    }
    for (const c of beat.cast) {
      c.place = "table";
      delete c.move;
    }
    if (beat.cast.length === 1 && tableCands.length > 1) {
      const first = beat.cast[0];
      first.slot = "cl";
      const preferOfficial = /accounts|execution|differ|order|warrant|pass|report|vanish/i.test(`${lineText} ${beat.plate?.text || ""} ${beat.plate?.sub || ""}`);
      const partner =
        tableCands.find((n) => n !== first.sprite && (preferOfficial ? /pass|warrant|ledger|dossier|folder|report|stamp|seal|lamp/i.test(n) : /jar|canister|box|seal|medal|book|photo|lamp/i.test(n))) ||
        tableCands.find((n) => n !== first.sprite);
      if (partner) {
        beat.cast.push({ sprite: partner, slot: "cr", place: "table", dir: "l", swap: [] });
      }
    }
    return;
  }

  // 6. Strict Single Birth Cradle Guard: show the newborn cradle AT MOST ONCE on the actual birth line; strip duplicate cradles on later family/exile lines.
  if (BIRTH_LINE_RE.test(lineText) && (!state || !state.usedCradle)) {
    if (state) state.usedCradle = true;
    if (heroPerson) {
      beat.cast = beat.cast.filter((c) => {
        const sp = sprites.get(c.sprite);
        return !(sp?.person === heroPerson && ageTierOf(sp.char || c.sprite) >= 2);
      });
    }
    beat.cast = beat.cast.filter((c) => !GUARD_ROLE_RE.test(c.sprite) && !ENV_PROP_RE.test(c.sprite));
    const cradle = [...sprites.keys()].find((n) => CRADLE_SPRITE_RE.test(n) && sprites.get(n)?.kind !== "bust");
    if (cradle && !beat.cast.some((c) => c.sprite === cradle)) {
      beat.cast = [{ sprite: cradle, slot: "c", place: "ground", dir: "r", swap: [] }];
    }
    const cleanRoom = [...bgs.keys()].find((b) => /clean.*room|bedroom|interior|villa|cabin/i.test(b) && !bgs.get(b)?.ann?.seats?.length);
    if (cleanRoom) beat.bg = cleanRoom;
    // Pull misplaced "AGE 0" tag from a following family/grandfather line onto the actual birth beat if this beat lacks a tag.
    if (!beat.tag && !beat.plate) {
      const displacedBirthLine = nextLines.find((nl) => /\bage\s*0\b|\b0\s*tuổi\b/i.test(`${nl.screen} ${nl.sub}`));
      if (displacedBirthLine && displacedBirthLine.screen) {
        beat.tag = { text: displacedBirthLine.screen.toUpperCase().slice(0, 24), sub: (displacedBirthLine.sub || "AGE 0").toUpperCase().slice(0, 20), corner: "tl", t: _.round(beat.t0 + 0.25, 3) };
      }
    }
    const yr = spokenYearOf(lineText);
    if (yr) {
      if (beat.plate && MONTH_ONLY_RE.test(beat.plate.text.trim())) {
        beat.tag = { text: `${beat.plate.text.trim().toUpperCase()} ${yr}`, sub: beat.plate.sub || "", corner: "tl", t: beat.plate.t };
        delete beat.plate;
      } else if (beat.tag && MONTH_ONLY_RE.test(beat.tag.text.trim())) {
        beat.tag.text = `${beat.tag.text.trim().toUpperCase()} ${yr}`;
      }
    }
    beat.keep = true;
    return;
  }
  if (state?.usedCradle && beat.cast.some((c) => CRADLE_SPRITE_RE.test(c.sprite))) {
    beat.cast = beat.cast.filter((c) => !CRADLE_SPRITE_RE.test(c.sprite));
    if (beat.plate && /\bage\s*0\b/i.test(beat.plate.sub)) beat.plate.sub = "";
    if (beat.tag && /\bage\s*0\b/i.test(beat.tag.sub)) beat.tag.sub = "";
    if (!beat.cast.some((c) => sprites.get(c.sprite)?.kind === "person")) {
      const elder =
        [...sprites.keys()].find((n) => sprites.get(n)?.kind === "person" && /(?:grandfather|father|mother|exile|elder)/i.test(n) && !/sick|dead|wheelchair/i.test(n)) ||
        [...sprites.keys()].find((n) => sprites.get(n)?.kind === "person" && sprites.get(n)?.person !== heroPerson && !GUARD_ROLE_RE.test(n));
      const young = [...sprites.keys()].find((n) => sprites.get(n)?.kind === "person" && n !== elder && /(?:child|boy|girl|woman|mother)/i.test(n));
      const exileBg = /\b(?:exile|siberia|tsar|north|snow|olonets)\b/i.test(combinedText) ? [...bgs.keys()].find((b) => /snow|winter|steppe|forest|village/i.test(b)) : undefined;
      if (exileBg) beat.bg = exileBg;
      if (elder) {
        beat.cast = [
          { sprite: elder, slot: young ? "cl" : "c", place: "ground", dir: "r", swap: [] },
          ...(young ? [{ sprite: young, slot: "cr", place: "ground", dir: "l" as const, swap: [] }] : []),
        ];
      }
    }
  } else if (state && beat.cast.some((c) => CRADLE_SPRITE_RE.test(c.sprite))) {
    state.usedCradle = true;
  }

  // 7. Opening Hook Interaction Law (t0 === 0): ensure the opening frame shows human interaction when narration mentions others.
  if (beat.t0 === 0 && beat.cast.length === 1 && /\b(?:children|people|soldiers|prisoners|lives|patients|men)\b/i.test(lineText)) {
    const foil =
      (/\bchildren\b/i.test(lineText) && [...sprites.keys()].find((n) => sprites.get(n)?.kind === "person" && /(?:crying_child|boy|girl|orphan)/i.test(n) && sprites.get(n)?.person !== heroPerson)) ||
      [...sprites.keys()].find((n) => sprites.get(n)?.kind === "person" && sprites.get(n)?.person !== heroPerson && n !== beat.cast[0].sprite);
    if (foil) {
      beat.cast[0].slot = "cl";
      beat.cast[0].dir = "r";
      beat.cast.push({ sprite: foil, slot: "cr", place: "ground", dir: "l", swap: [] });
    }
  }

  // 8. EndCard Hero Law: never leave the final CTA beat on a tabletop or empty without the main hero.
  if (beat.endCard) {
    if (!beat.bg || TABLETOP_BG_RE.test(beat.bg)) {
      const outroBg = [...bgs.keys()].find((b) => !TABLETOP_BG_RE.test(b) && /clean.*room|room|steppe|camp|street|gate/i.test(b)) || [...bgs.keys()].find((b) => !TABLETOP_BG_RE.test(b));
      if (outroBg) beat.bg = outroBg;
    }
    const heroBust = [...sprites.keys()].find((n) => sprites.get(n)?.kind === "bust" && (!heroPerson || sprites.get(n)?.person === heroPerson) && /_b_(?:r|smile)(?:_[rl])?$/i.test(n));
    if (heroBust && !beat.cast.some((c) => sprites.get(c.sprite)?.kind === "person")) {
      beat.kind = "bust";
      beat.cast = [{ sprite: heroBust, slot: "c", place: "ground", dir: "r", swap: [] }];
      beat.subject = 0;
      return;
    }
    if (!beat.cast.some((c) => ["person", "bust"].includes(sprites.get(c.sprite)?.kind || ""))) {
      const heroWalk =
        [...sprites.keys()].find((n) => sprites.get(n)?.kind === "person" && (!heroPerson || sprites.get(n)?.person === heroPerson) && WALK_MOVE_RE.test(n) && !/with_child/i.test(n)) ||
        [...sprites.keys()].find((n) => sprites.get(n)?.kind === "person" && (!heroPerson || sprites.get(n)?.person === heroPerson));
      if (heroWalk) {
        beat.cast = [{ sprite: heroWalk, slot: "c", place: "ground", dir: "r", move: WALK_MOVE_RE.test(heroWalk) ? "r" : undefined, swap: [] }];
        beat.cam = "push";
      }
    }
  }

  if (!beat.cast.length) return;

  // 9. Companion Landmark Law: when narration explicitly names a tree, campfire, or grave landmark (or burying/digging jars when a tree landmark exists), pair ONLY the acting hero + landmark on a full-scale outdoor garden/nature background.
  const landmarkTokenRe = /(?:^|_)(?:apple_tree|oak_tree|pine_tree|tree|campfire|grave|well|altar|monument)(?:_|$)/i;
  const landmarkMatch = combinedText.match(/\b(?:under (?:a|an|the) ([a-z]+) tree|([a-z]+) tree|by the (campfire)|at the (grave\w*))\b/i);
  const buryDigJar = /\b(?:bury|buried|dig|dug)\b.*\bjars?\b|\bjars?\b.*\b(?:bury|buried|dig|dug)\b/i.test(lineText);
  if (landmarkMatch || buryDigJar) {
    const kw = (landmarkMatch?.[1] || landmarkMatch?.[2] || landmarkMatch?.[3] || landmarkMatch?.[4] || "tree").toLowerCase();
    const landmarkSprite = [...sprites.keys()].find((n) => sprites.get(n)?.kind !== "person" && sprites.get(n)?.kind !== "bust" && ((kw !== "tree" && n.toLowerCase().includes(kw)) || landmarkTokenRe.test(n)));
    const actorSprite =
      [...sprites.keys()].find((n) => sprites.get(n)?.kind === "person" && (!heroPerson || sprites.get(n)?.person === heroPerson) && /kneel|dig|crouch/i.test(n) && !OWN_FURNITURE_POSE_RE.test(n)) ||
      beat.cast.find((c) => sprites.get(c.sprite)?.kind === "person" && !GUARD_ROLE_RE.test(c.sprite) && !OWN_FURNITURE_POSE_RE.test(c.sprite))?.sprite ||
      [...sprites.keys()].find((n) => sprites.get(n)?.kind === "person" && (!heroPerson || sprites.get(n)?.person === heroPerson) && !OWN_FURNITURE_POSE_RE.test(n));
    if (landmarkSprite && actorSprite) {
      const gardenBg =
        [...bgs.keys()].find((b) => /garden|orchard|yard|courtyard|woods|park|forest/i.test(b) && (bgs.get(b)?.ann?.person?.[1] ?? 400) >= 240) ||
        [...bgs.keys()].find((b) => /garden|orchard|yard|courtyard|woods|park|forest/i.test(b));
      if (gardenBg) beat.bg = gardenBg;
      beat.keep = true;
      beat.cast = [
        { sprite: actorSprite, slot: "c", place: "ground", dir: "r", swap: [] },
        { sprite: landmarkSprite, slot: "c", place: "ground", dir: "l", swap: [] },
      ];
      beat.subject = 0;
    }
  }

  // 10. Quote & Teaching Speech Bubble Law: ensure both speaker and listener + speech bubble appear on teaching/quote beats.
  if (isQuote || TEACH_SPEAK_RE.test(lineText)) {
    const peopleNow = beat.cast.filter((c) => sprites.get(c.sprite)?.kind === "person");
    const listener = peopleNow.find((p) => ageTierOf(sprites.get(p.sprite)?.char || p.sprite) <= 2)?.sprite || peopleNow[peopleNow.length - 1]?.sprite;
    const listenerStem = (listener || "").split("_")[0];
    const hasWrongAgeHero = peopleNow.some((p) => p.sprite !== listener && p.sprite.startsWith(`${listenerStem}_`) && ageTierOf(p.sprite) >= 4);
    if (listener && (peopleNow.length === 1 || hasWrongAgeHero)) {
      const speakerRoleMatch = lineText.match(/\b(father|mother|master|teacher|mentor|doctor|general|commander)\b/i)?.[1]?.toLowerCase();
      const speaker =
        (speakerRoleMatch && [...sprites.keys()].find((n) => sprites.get(n)?.kind === "person" && n !== listener && !n.startsWith(`${listenerStem}_`) && n.toLowerCase().includes(speakerRoleMatch) && !/lie_sick|sick_bed|dead|wheelchair/i.test(n))) ||
        [...sprites.keys()].find((n) => sprites.get(n)?.kind === "person" && n !== listener && !n.startsWith(`${listenerStem}_`) && /(?:father|mother|master|teacher|mentor|doctor)/i.test(n) && !/lie_sick|sick_bed|dead|wheelchair/i.test(n)) ||
        [...sprites.keys()].find((n) => sprites.get(n)?.kind === "person" && n !== listener && !n.startsWith(`${listenerStem}_`) && sprites.get(n)?.person !== sprites.get(listener)?.person && !GUARD_ROLE_RE.test(n) && !/lie_sick|sick_bed|dead|wheelchair/i.test(n));
      if (speaker) {
        beat.keep = true;
        beat.cast = [
          { sprite: speaker, slot: "cl", place: "ground", dir: "r", swap: [] },
          { sprite: listener, slot: "cr", place: "ground", dir: "l", swap: [] },
        ];
        beat.subject = 0;
      }
    }
    if (!beat.bubble && beat.cast.some((c) => sprites.get(c.sprite)?.kind === "person")) {
      const bubbleTxt = lineScreen && !TEXT_RULE.DATE.test(lineScreen) ? lineScreen : /\bdrowning\b/i.test(lineText) ? "Always jump in to save them." : "";
      if (bubbleTxt) {
        const spkIdx = Math.max(0, beat.cast.findIndex((c) => sprites.get(c.sprite)?.kind === "person"));
        beat.bubble = { text: bubbleTxt.replace(/["“”«»]/g, "").slice(0, 46), cast: spkIdx, t: _.round(beat.t0 + 0.4, 3) };
      }
    }
  }

  // 11. Environmental Prop & Room Furniture Companion Guard: strip stray outdoor clutter props; ensure non-tabletop rooms/scenes with large props (desks, map tables, filing cabinets, flagpoles) always include human presence.
  if (beat.cast.some((c) => ENV_PROP_RE.test(c.sprite))) {
    beat.cast = beat.cast.filter((c) => !ENV_PROP_RE.test(c.sprite));
  }
  if (!beat.cast.length || (!beat.keep && !beat.cast.some((c) => ["person", "animal", "vehicle", "aircraft", "ship"].includes(sprites.get(c.sprite)?.kind || "")) && !TABLETOP_BG_RE.test(beat.bg || ""))) {
    const roomProps = beat.cast
      .filter((c) => sprites.get(c.sprite)?.kind === "prop" && (ROOM_FURN_PROP_RE.test(c.sprite) || (sprites.get(c.sprite)?.heightM ?? 0) > 0.48))
      .slice(0, 1)
      .map((c) => ({ ...c, slot: "cr", place: "ground", swap: [] }));
    const guard = [...sprites.keys()].find((n) => sprites.get(n)?.kind === "person" && GUARD_ROLE_RE.test(n) && WEAPON_RE.test(n)) || [...sprites.keys()].find((n) => sprites.get(n)?.kind === "person" && GUARD_ROLE_RE.test(n));
    const officer = [...sprites.keys()].find((n) => sprites.get(n)?.kind === "person" && n !== guard && /(?:politician|minister|commissar|judge|officer|commander|gestapo|general|sheriff)/i.test(n));
    const civilian = [...sprites.keys()].find((n) => sprites.get(n)?.kind === "person" && !GUARD_ROLE_RE.test(n) && sprites.get(n)?.person !== heroPerson);
    const heroMapPose =
      (/\bmap\b/i.test(combinedText) && [...sprites.keys()].find((n) => sprites.get(n)?.kind === "person" && sprites.get(n)?.person === heroPerson && /map|point|plan/i.test(n))) ||
      [...sprites.keys()].find((n) => sprites.get(n)?.kind === "person" && sprites.get(n)?.person === heroPerson && ageTierOf(n) > 0 && !OWN_FURNITURE_POSE_RE.test(n) && !/(?:aim|prone|dead|corpse|sleep|kneel)/i.test(n));
    if (/\b(?:rulers?|communist|soviet|regime|government|party|ministry|tribunal|state)\b/i.test(combinedText) && (officer || guard)) {
      const leadOfficial = officer || guard!;
      beat.cast = [
        { sprite: leadOfficial, slot: "cl", place: "ground", dir: "r", swap: [] },
        ...(roomProps.length ? roomProps : guard && guard !== leadOfficial ? [{ sprite: guard, slot: "cr", place: "ground", dir: "l" as const, swap: [] }] : []),
      ];
      beat.subject = 0;
    } else if (/\b(?:sealed|lockdown|wall|blockade|curfew|gate)\b/i.test(combinedText) && civilian && guard) {
      beat.cast = [
        { sprite: civilian, slot: "cl", place: "ground", dir: "r", swap: [] },
        { sprite: guard, slot: "cr", place: "ground", dir: "l", swap: [] },
      ];
      beat.subject = 0;
    } else if (roomProps.length && heroMapPose) {
      beat.cast = [{ sprite: heroMapPose, slot: "cl", place: "ground", dir: "r", swap: [] }, ...roomProps];
      beat.subject = 0;
    } else if (guard && /\b(?:war|army|soldiers?|guards?|patrol|occup\w*|ghetto|camp|1939|194\d)\b/i.test(combinedText)) {
      beat.cast = [
        ...(officer ? [{ sprite: officer, slot: "cl", place: "ground", dir: "r" as const, swap: [] }] : []),
        { sprite: guard, slot: "cr", place: "ground", dir: "l", swap: [] },
      ];
      beat.subject = 0;
    } else if (roomProps.length && (officer || civilian || guard)) {
      const actor = officer || civilian || guard!;
      beat.cast = [{ sprite: actor, slot: "cl", place: "ground", dir: "r", swap: [] }, ...roomProps];
      beat.subject = 0;
    }
  }

  // 12. Indoor/Outdoor Harmony, Miniature Scale Guard & Cluttered Floor Background Swap
  if (beat.bg) {
    const curBg = bgs.get(beat.bg);
    const outdoorBgRe = /(?:street|gate|wall|road|field|forest|woods|garden|courtyard|alley|bridge|trench|battlefield|beach|river|harbor|market|camp|yard|square|ruin|village|town|cellar|passage|sewer|tunnel|dungeon|cave)/i;
    const indoorOnlyPoseRe = /(?:cradle|crib|bed|sick_bed|bedridden|desk|write_desk|study_desk|examine|surgery)/i;
    const bgHasFurn = !TABLETOP_BG_RE.test(beat.bg) && !!(curBg?.ann?.seats?.length || curBg?.ann?.table || /sickroom|bedroom|furnished|shack/i.test(beat.bg));
    const personCast = beat.cast.filter((c) => sprites.get(c.sprite)?.kind === "person" || indoorOnlyPoseRe.test(c.sprite));
    const hasIndoorOnly = personCast.some((c) => indoorOnlyPoseRe.test(c.sprite));
    const hasOwnFurn = personCast.some((c) => OWN_FURNITURE_POSE_RE.test(c.sprite) || indoorOnlyPoseRe.test(c.sprite));
    const cleanIndoorBg =
      [...bgs.keys()].find((b) => !TABLETOP_BG_RE.test(b) && /clean.*room|empty.*room/i.test(b)) ||
      [...bgs.keys()].find((b) => !TABLETOP_BG_RE.test(b) && /room|interior|apartment|house|hall|villa|office|clinic|cabin/i.test(b) && !outdoorBgRe.test(b) && !bgs.get(b)?.ann?.seats?.length && !bgs.get(b)?.ann?.table && !/sickroom|bedroom|furnished|shack/i.test(b));
    if (hasIndoorOnly && outdoorBgRe.test(beat.bg) && cleanIndoorBg) {
      beat.bg = cleanIndoorBg;
    } else if (bgHasFurn && (personCast.length >= 3 || hasOwnFurn)) {
      const replacementBg = hasOwnFurn
        ? cleanIndoorBg
        : cleanIndoorBg || [...bgs.keys()].find((b) => !TABLETOP_BG_RE.test(b) && /street|road|village|courtyard|town|square/i.test(b) && !bgs.get(b)?.ann?.seats?.length);
      if (replacementBg) beat.bg = replacementBg;
    } else if (!beat.keep && personCast.length >= 1 && (curBg?.ann?.person?.[1] ?? 400) < 200) {
      const normalScaleBg = [...bgs.keys()].find((b) => !TABLETOP_BG_RE.test(b) && /street|gate|alley|cellar|road|square/i.test(b) && (bgs.get(b)?.ann?.person?.[1] ?? 400) >= 260);
      if (normalScaleBg) beat.bg = normalScaleBg;
    }
  }

  // 13. Static Pose Anti-Slide Rule
  for (const c of beat.cast) {
    if (c.move && STAND_STATIC_RE.test(c.sprite) && !WALK_MOVE_RE.test(c.sprite)) {
      delete c.move;
    }
  }

  // 13b. Cinematic Silhouette Climax & Foreground Depth Occluders (Desk, Prison Bars, Fire)
  if (!beat.endCard && CLIMAX_SILHOUETTE_RE.test(combinedText)) {
    beat.silhouette = beat.warm ? "fire" : "cool";
    beat.stage = "full";
    beat.dark = Math.max(beat.dark || 0, 0.35);
    beat.flash ||= _.round(beat.t0 + 1.15, 3);
    beat.shake ||= beat.flash;
  } else if (!beat.endCard && !TABLETOP_BG_RE.test(beat.bg || "")) {
    const hasAttachedPose = beat.cast.some((c) => OWN_FURNITURE_POSE_RE.test(c.sprite) || CRADLE_SPRITE_RE.test(c.sprite) || /(?:ride|prone|aim|cut_wire|cot|bed)/i.test(c.sprite));
    const isDeskContext = /\b(?:court|judge|trial|tribunal|ministry|headquarters|briefing|parliament|senate|council)\b/i.test(combinedText) || beat.cast.some((c) => /judge|minister/i.test(c.sprite));
    if (!hasAttachedPose && isDeskContext && !/cellar|street|gate|camp|forest|field|courtyard|alley/i.test(beat.bg || "")) {
      const onlyPeople = beat.cast.filter((c) => sprites.get(c.sprite)?.kind === "person").slice(0, 3);
      if (onlyPeople.length >= 1) {
        for (const p of onlyPeople) {
          delete p.move;
          delete p.crowd;
        }
        beat.cast = onlyPeople;
        beat.subject = Math.min(beat.subject, onlyPeople.length - 1);
        beat.fg = "desk";
        beat.stage = "waist";
        beat.frame = "medium";
      }
    } else if (CELL_BG_RE.test(beat.bg || "")) {
      if (state) state.cellCount += 1;
      const hasCotPose = beat.cast.some((c) => /cot|bed/i.test(c.sprite));
      if (!hasCotPose || (state?.cellCount ?? 0) >= 2) {
        const heroStand = [...sprites.keys()].find((n) => sprites.get(n)?.kind === "person" && (!heroPerson || sprites.get(n)?.person === heroPerson || /prisoner/i.test(n)) && /(?:stand|worn|striped)/i.test(n) && !/cot|bed|desk/i.test(n));
        if (hasCotPose && heroStand) {
          beat.cast = [{ sprite: heroStand, slot: "c", place: "ground", dir: "r", swap: [] }];
          beat.subject = 0;
        }
        const cellPeople = beat.cast.filter((c) => sprites.get(c.sprite)?.kind === "person").slice(0, 2);
        if (cellPeople.length >= 1) {
          for (const p of cellPeople) {
            delete p.move;
            delete p.crowd;
          }
          beat.cast = cellPeople;
          beat.fg = "bars";
          beat.stage = "waist";
          beat.frame = "medium";
          beat.dark = Math.max(beat.dark || 0, 0.28);
        }
      }
    }
    if (!beat.fg && /\b(?:burn\w*|ablaze|flames|inferno|raze\w*|set fire|bombard\w*)\b/i.test(combinedText)) {
      beat.fg = "fire";
      beat.warm = true;
    }
  }

  const people = beat.cast.filter((c) => sprites.get(c.sprite)?.kind === "person" && !(c.crowd && c.crowd > 1));
  if (people.length < 2) return;
  const sorted = [...people].sort((a, b) => (SLOT_X[a.slot] ?? 960) - (SLOT_X[b.slot] ?? 960));
  const left = sorted[0];
  const right = sorted[sorted.length - 1];

  // 14. Handoff / Bribe / Examination Rule: face each other and never drop tiny hand-held props onto the floor between people.
  if (HANDOFF_INTERACT_RE.test(combinedText)) {
    beat.cast = beat.cast.filter((c) => {
      const sp = sprites.get(c.sprite);
      if (!sp || sp.kind === "person") return true;
      return !(sp.ann?.place === "hand" || sp.heightM <= 0.22);
    });
    left.slot = "cl";
    left.dir = "r";
    delete left.move;
    right.slot = "cr";
    right.dir = "l";
    delete right.move;
    return;
  }

  // 15. Sneaking / Escaping Past a Guard Rule
  const guardIdx = people.findIndex((p) => GUARD_ROLE_RE.test(p.sprite));
  const heroIdx = people.findIndex((p, idx) => idx !== guardIdx && !GUARD_ROLE_RE.test(p.sprite));
  if (guardIdx >= 0 && heroIdx >= 0 && ESCAPE_TEXT_RE.test(combinedText)) {
    const guard = people[guardIdx];
    const hero = people[heroIdx];
    guard.slot = "cl";
    guard.dir = "l";
    delete guard.move;
    hero.slot = "cr";
    hero.dir = "r";
    if (WALK_MOVE_RE.test(hero.sprite)) hero.move = "r";
    return;
  }

  // 16. Ally Weapon Safety Rule
  if (people.length === 2 && people.every((p) => GUARD_ROLE_RE.test(p.sprite))) {
    const armed = people.find((p) => WEAPON_RE.test(p.sprite) || sprites.get(p.sprite)?.ann?.aims);
    const officer = people.find((p) => p !== armed);
    if (armed && officer) {
      const ax = SLOT_X[armed.slot] ?? 960;
      const ox = SLOT_X[officer.slot] ?? 960;
      if (ax > ox && armed.dir === "l") armed.dir = "r";
      if (ax < ox && armed.dir === "r") armed.dir = "l";
    }
    return;
  }

  // 17. Universal Face-to-Face Interaction Law (Anti-Train Rule)
  if (left !== right && (SLOT_X[left.slot] ?? 960) <= (SLOT_X[right.slot] ?? 960)) {
    if ((SLOT_X[left.slot] ?? 960) === (SLOT_X[right.slot] ?? 960)) {
      left.slot = "cl";
      right.slot = "cr";
    }
    const leftMovingRight = left.move === "r" || WALK_MOVE_RE.test(left.sprite);
    const rightStationary = !right.move && !WALK_MOVE_RE.test(right.sprite);
    if (leftMovingRight && rightStationary) {
      left.dir = "r";
      for (const p of sorted.slice(1)) {
        if (!p.move) p.dir = "l";
      }
    }
  }
};

export const planBornasShots = async (job: BornasJob, video: BornasVideo, script: BornasScript, log: Log, signal?: AbortSignal): Promise<BornasPlan> => {
  const words = video.words!;
  const total = video.seconds! + BORNAS_LIMITS.END_HOLD;
  const sprites = new Map(video.sprites!.map((s) => [s.name, s]));
  const bgs = new Map(video.backgrounds!.map((b) => [b.name, b]));
  const busts = video.sprites!.filter((s) => s.kind === "bust").map((s) => s.name);
  const heroPerson = video.sprites!.find((s) => s.kind === "bust" && s.person)?.person || video.sprites!.find((s) => s.person)?.person;
  const firstBg = video.backgrounds![0]?.name;
  const at = (ref: unknown, fallback: number): number => {
    const r = (ref || {}) as Obj;
    const line = Math.round(num(r.line, -1));
    if (line < 0 || line >= words.length) return fallback;
    const w = words[line];
    return w[_.clamp(Math.round(num(r.word, 0)), 0, Math.max(0, w.length - 1))]?.[0] ?? fallback;
  };
  const raw: Obj[] = [];
  const chunks = _.chunk(
    script.lines.map((_l, i) => i),
    BORNAS_LIMITS.SHOT_LINES,
  );
  for (const [k, idx] of chunks.entries()) {
    log(BORNAS_LOG.SHOTS(idx[0] + 1, _.last(idx)! + 1));
    const prompt = BORNAS_PROMPT.SHOTS({
      lines: idx.map((i) => ({ index: i, text: script.lines[i].text, idea: script.lines[i].idea, screen: script.lines[i].screen, sub: script.lines[i].sub, kind: script.lines[i].kind, words: bornasTokens(script.lines[i].text), start: words[i][0]?.[0] ?? 0, end: _.last(words[i])?.[1] ?? 0 })),
      sprites: video.sprites!.filter((s) => !s.pool),
      backgrounds: video.backgrounds!,
      analysis: job.analysis!,
      first: k === 0,
      last: k === chunks.length - 1,
      topic: job.channel.topic,
    });
    const res = await bornasAiCached<{ beats?: unknown } | null>({ dir: bornasVideoDir(job, video, BORNAS_DIR.SHOTS), prefix: BORNAS_AI_CACHE.SHOTS_PREFIX, ai: job.ai.directAi, prompt, artifact: BORNAS_ARTIFACT.SHOTS, log, signal, ok: (r) => Array.isArray(r?.beats) });
    raw.push(...((Array.isArray(res?.beats) ? res.beats : []) as Obj[]));
  }
  const beats: BornasBeat[] = [];
  const lineAtT = new Map<number, BornasLine>();
  const seenT = new Set<number>();
  const sanitizeState: SanitizeState = {
    usedCradle: false,
    mapCount: 0,
    erasedMapUsed: false,
    boardCount: 0,
    cellCount: 0,
    dossierCount: 0,
    eyesCount: 0,
    tvCount: 0,
    commsCount: 0,
    recordsCount: 0,
    splitCount: 0,
  };
  const isDocuBeat = (k: BornasBeat["kind"]) => k === "paper" || k === "map" || k === "board" || k === "tv" || k === "comms" || k === "records" || k === "split" || k === "eyes";
  const clampBeatEventTimes = (b: BornasBeat) => {
    if (b.tag && b.tag.t < b.t0) b.tag.t = b.t0;
    if (b.plate && b.plate.t < b.t0) b.plate.t = b.t0;
    if (b.label && b.label.t < b.t0) b.label.t = b.t0;
    if (b.bubble && b.bubble.t < b.t0) b.bubble.t = b.t0;
    if (b.counter && b.counter.t < b.t0) b.counter.t = b.t0;
    if (b.memory && b.memory.t < b.t0) b.memory.t = b.t0;
    if (b.ruler && b.ruler.t < b.t0) b.ruler.t = b.t0;
    if (b.poll && b.poll.t < b.t0) b.poll.t = b.t0;
    if (b.endCard && b.endCard.t < b.t0) b.endCard.t = b.t0;
    if (b.map && b.map.t < b.t0) b.map.t = b.t0;
    if (b.board) for (const nd of b.board.nodes) if (nd.t < b.t0) nd.t = b.t0;
    if (b.records) for (const cd of b.records.cards) if (cd.t < b.t0) cd.t = b.t0;
    if (b.paper) {
      for (const l of b.paper.lines) if (l.t < b.t0) l.t = b.t0;
      if (b.paper.stamp && b.paper.stamp.t < b.t0) b.paper.stamp.t = b.t0;
    }
    for (const c of b.cast) {
      if (c.enter && c.enter.t < b.t0) c.enter.t = b.t0;
      for (const sw of c.swap || []) if (sw.t < b.t0) sw.t = b.t0;
    }
  };
  const enforceMinBeatDurations = (list: BornasBeat[]) => {
    const MIN_BEAT_SEC = 1.45;
    const MIN_PAPER_SEC = 1.75;
    let bi = 0;
    while (bi < list.length - 1) {
      const cur = list[bi];
      const next = list[bi + 1];
      if (cur.kind === "chapter") {
        bi += 1;
        continue;
      }
      const minDur = isDocuBeat(cur.kind) ? MIN_PAPER_SEC : MIN_BEAT_SEC;
      const dur = next.t0 - cur.t0;
      if (dur >= minDur) {
        bi += 1;
        continue;
      }
      if (next.kind === "chapter") {
        if (bi > 0 && list[bi - 1].kind !== "chapter") {
          if (cur.endCard && !list[bi - 1].endCard) list[bi - 1].endCard = cur.endCard;
          list.splice(bi, 1);
          continue;
        }
        bi += 1;
        continue;
      }
      const afterNextT = list[bi + 2]?.t0 ?? total;
      if (isDocuBeat(cur.kind) || cur.t0 === 0) {
        const pushedT0 = _.round(cur.t0 + minDur, 3);
        const nextMin = isDocuBeat(next.kind) ? MIN_PAPER_SEC : MIN_BEAT_SEC;
        if (afterNextT - pushedT0 >= nextMin) {
          next.t0 = pushedT0;
          clampBeatEventTimes(next);
          bi += 1;
        } else {
          if (next.endCard && !cur.endCard) cur.endCard = next.endCard;
          list.splice(bi + 1, 1);
        }
      } else {
        next.t0 = cur.t0;
        if (cur.tag && !next.tag) next.tag = cur.tag;
        if (cur.endCard && !next.endCard) next.endCard = cur.endCard;
        clampBeatEventTimes(next);
        list.splice(bi, 1);
      }
    }
    if (list.length >= 2) {
      const tail = list[list.length - 1];
      const prev = list[list.length - 2];
      if (tail.kind !== "chapter" && prev.kind !== "chapter" && total - tail.t0 < MIN_BEAT_SEC && !tail.endCard) {
        list.pop();
      }
    }
  };
  const closingLine = [...script.lines].reverse().find((l) => /\?/.test(l.text))?.text || script.lines.at(-1)?.text || "";
  for (const [n, b] of _.sortBy(raw, (s) => at(s, Infinity)).entries()) {
    const t0 = n === 0 ? 0 : at(b, NaN);
    if (!Number.isFinite(t0) || seenT.has(Math.round(t0 * 100))) {
      log(BORNAS_LOG.SHOT_SKIP(JSON.stringify(b).slice(0, 80)), "warn");
      continue;
    }
    seenT.add(Math.round(t0 * 100));
    const tAt = (ref: unknown) => _.round(Math.max(t0, at(ref, t0)), 3);
    let kind = (KINDS.includes(String(b.kind)) ? String(b.kind) : "scene") as BornasBeat["kind"];
    const cast: BornasCast[] = _.uniqBy(
      ((Array.isArray(b.cast) ? b.cast : []) as Obj[]).filter((c) => sprites.has(String(c.sprite)) && (kind === "bust" || sprites.get(String(c.sprite))!.kind !== "bust")),
      (c) => String(c.sprite),
    )
      .slice(0, 5)
      .map((c) => {
        const spKind = sprites.get(String(c.sprite))?.kind || "";
        const swapList = ((Array.isArray(c.swap) ? c.swap : []) as Obj[])
          .filter((w) => {
            const wk = sprites.get(String(w.sprite))?.kind;
            if (!wk) return false;
            if (kind === "bust") return wk === "bust" && samePerson(String(c.sprite), String(w.sprite)) && String(w.sprite) !== String(c.sprite);
            return wk !== "bust" && samePerson(String(c.sprite), String(w.sprite));
          })
          .map((w) => ({ sprite: String(w.sprite), t: tAt(w) }));
        const enterObj = c.enter && typeof c.enter === "object" ? { t: _.round(Math.max(t0 + 0.25, at(c.enter, t0 + 0.55)), 3) } : undefined;
        return {
          sprite: String(c.sprite),
          slot: SLOTS.includes(String(c.slot)) ? String(c.slot) : "c",
          place: PLACES.includes(String(c.place)) ? String(c.place) : "ground",
          ...(c.dir === "l" || c.dir === "r" ? { dir: c.dir as "l" | "r" } : {}),
          ...(c.move === "l" || c.move === "r" ? { move: c.move as "l" | "r" } : {}),
          ...(Number(c.crowd) > 1 ? { crowd: Math.round(num(c.crowd, 2, 2, 6)) } : {}),
          ...(enterObj ? { enter: enterObj } : {}),
          ...(c.ghost === true && (spKind === "prop" || spKind === "weapon") ? { ghost: true } : {}),
          swap: swapList,
        };
      });
    if (kind === "bust" && !busts.includes(cast[0]?.sprite)) {
      const hero = busts[0];
      if (hero) cast.unshift({ sprite: hero, slot: "c", place: "ground", swap: [] });
      else kind = "scene";
    }
    const rawBg = String(b.bg || "");
    const bg = bgs.has(rawBg)
      ? rawBg
      : (/room|apartment|interior|house|shack|bedroom|office|clinic|sickroom/i.test(rawBg) && [...bgs.keys()].find((k) => !TABLETOP_BG_RE.test(k) && /clean.*room|room|interior|apartment|house/i.test(k))) || _.last(beats)?.bg || firstBg;
    if ((kind === "scene" || kind === "bust") && !bg) continue;
    const beat: BornasBeat = {
      t0: _.round(t0, 3),
      kind,
      bg,
      ...(b.stage === "waist" || b.stage === "full" ? { stage: b.stage } : {}),
      ...(b.fg === "desk" || b.fg === "bars" || b.fg === "fire" || b.fg === "ots" ? { fg: b.fg } : {}),
      ...(b.silhouette === "warm" || b.silhouette === "cool" || b.silhouette === "fire" ? { silhouette: b.silhouette } : {}),
      cast,
      subject: Math.round(num(b.subject, 0, 0, Math.max(0, cast.length - 1))),
      frame: b.frame === "close" || b.frame === "medium" ? b.frame : "wide",
      cam: b.cam === "pull" ? "pull" : "push",
    };
    const tag = b.tag as Obj | undefined;
    if (tag?.text) beat.tag = { text: str(tag.text), sub: str(tag.sub), corner: tag.corner === "tr" ? "tr" : "tl", t: tAt(tag) };
    const plate = b.plate as Obj | undefined;
    if (plate?.text) beat.plate = { text: str(plate.text), sub: str(plate.sub), at: Number.isInteger(plate.at) && cast[Number(plate.at)] ? Number(plate.at) : null, t: tAt(plate) };
    const label = b.label as Obj | undefined;
    if (label?.text && cast[Number(label.cast)]) beat.label = { text: str(label.text), sub: str(label.sub), cast: Number(label.cast), t: tAt(label) };
    const bubble = b.bubble as Obj | undefined;
    if (bubble?.text && cast[Number(bubble.cast)]) beat.bubble = { text: str(bubble.text, 46), cast: Number(bubble.cast), t: tAt(bubble) };
    const cnt = b.counter as Obj | undefined;
    if (cnt?.value) beat.counter = { value: str(cnt.value, 18), ...(cnt.sub ? { sub: str(cnt.sub, 26) } : {}), t: tAt(cnt) };
    const mem = b.memory as Obj | undefined;
    if (mem && ((mem.bg && bgs.has(String(mem.bg))) || (mem.sprite && sprites.has(String(mem.sprite))))) {
      beat.memory = {
        ...(mem.bg && bgs.has(String(mem.bg)) ? { bg: String(mem.bg) } : {}),
        ...(mem.sprite && sprites.has(String(mem.sprite)) ? { sprite: String(mem.sprite) } : {}),
        ...(mem.caption ? { caption: str(mem.caption, 28) } : {}),
        t: tAt(mem),
      };
    }
    if (b.focus) beat.focusT = tAt(b.focus);
    if (Number(b.dark) > 0) beat.dark = num(b.dark, 0, 0, 0.45);
    if (b.warm === true) beat.warm = true;
    if (b.cool === true) beat.cool = true;
    if (b.smoke === true) beat.smoke = true;
    if (b.flash) beat.flash = tAt(b.flash);
    if (b.shake) beat.shake = tAt(b.shake);
    const bar = b.bar as Obj | undefined;
    if (bar?.label) beat.bar = { label: str(bar.label, 30), from: Math.round(num(bar.from, 100, 0, 100)), to: Math.round(num(bar.to, 50, 0, 100)), t: tAt(bar) };
    if (kind === "eyes") {
      const ey = (b.eyes || {}) as Obj;
      const tone = ["cool", "warm", "blood"].includes(String(ey.tone)) ? (String(ey.tone) as "cool" | "warm" | "blood") : undefined;
      beat.eyes = {
        ...(ey.sprite && sprites.has(String(ey.sprite)) ? { sprite: String(ey.sprite) } : {}),
        ...(tone ? { tone } : {}),
        sweat: ey.sweat !== false,
      };
    }
    if (kind === "paper") {
      const p = (b.paper || {}) as Obj;
      const key = (v: string) => v.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
      const lines = _.uniqBy(
        ((Array.isArray(p.lines) ? p.lines : []) as Obj[]).slice(0, 4).map((l) => ({ text: str(l.text, 60), size: ["h", "n", "l", "s"].includes(String(l.size)) ? String(l.size) : "l", t: tAt(l) })),
        (l) => key(l.text),
      ).filter((l) => l.text);
      const stamp = str((p.stamp as Obj)?.text, 30);
      const variant = ["decree", "press", "dossier"].includes(String(p.variant)) ? (String(p.variant) as "decree" | "press" | "dossier") : undefined;
      const portrait = p.portrait && sprites.has(String(p.portrait)) ? String(p.portrait) : undefined;
      beat.paper = { ...(variant ? { variant } : {}), ...(portrait ? { portrait } : {}), lines, ...(stamp && !lines.some((l) => key(l.text) === key(stamp)) ? { stamp: { text: stamp, t: tAt(p.stamp) } } : {}) };
    }
    if (kind === "map") {
      const mp = (b.map || {}) as Obj;
      const from = str(mp.from, 24);
      const to = str(mp.to, 24);
      const title = str(mp.title, 30);
      const sub = str(mp.sub, 30);
      const stamp = str(mp.stamp, 24);
      if (from) {
        beat.map = { from, ...(to ? { to } : {}), ...(title ? { title } : {}), ...(sub ? { sub } : {}), ...(stamp ? { stamp } : {}), t: tAt(mp) };
      } else {
        beat.kind = "scene";
      }
    }
    if (kind === "board") {
      const bd = (b.board || {}) as Obj;
      const nodes = ((Array.isArray(bd.nodes) ? bd.nodes : []) as Obj[])
        .filter((nd) => sprites.has(String(nd.sprite)))
        .slice(0, 4)
        .map((nd) => ({ sprite: String(nd.sprite), label: str(nd.label || String(nd.sprite).split("__").pop(), 18), crossed: nd.crossed === true, t: tAt(nd) }));
      const title = str(bd.title, 30);
      const stamp = str(bd.stamp, 24);
      if (nodes.length >= 2) {
        beat.board = { ...(title ? { title } : {}), nodes, ...(stamp ? { stamp } : {}) };
      } else {
        beat.kind = "scene";
      }
    }
    if (kind === "tv") {
      const tv = (b.tv || {}) as Obj;
      const headline = str(tv.headline || (b.plate as Obj)?.text, 44);
      const sub = str(tv.sub || (b.plate as Obj)?.sub, 64);
      const channel = str(tv.channel || "BREAKING", 18);
      const tvBg = tv.bg && bgs.has(String(tv.bg)) ? String(tv.bg) : bg;
      const tvSp = tv.sprite && sprites.has(String(tv.sprite)) ? String(tv.sprite) : undefined;
      if (headline) {
        beat.tv = { channel, headline, ...(sub ? { sub } : {}), ...(tvBg ? { bg: tvBg } : {}), ...(tvSp ? { sprite: tvSp } : {}) };
      } else {
        beat.kind = "scene";
      }
    }
    if (kind === "comms") {
      const cm = (b.comms || {}) as Obj;
      const caller = cm.caller && sprites.has(String(cm.caller)) ? String(cm.caller) : undefined;
      if (caller) {
        beat.comms = {
          caller,
          callerLabel: str(cm.callerLabel || caller.split("_")[0], 22),
          ...(cm.bg && bgs.has(String(cm.bg)) ? { bg: String(cm.bg) } : bg ? { bg } : {}),
          ...(cm.listener && sprites.has(String(cm.listener)) ? { listener: String(cm.listener) } : {}),
          ...(cm.bubble ? { bubble: str(cm.bubble, 44) } : {}),
        };
      } else {
        beat.kind = "scene";
      }
    }
    if (kind === "records") {
      const rc = (b.records || {}) as Obj;
      const cards = ((Array.isArray(rc.cards) ? rc.cards : []) as Obj[])
        .filter((cd) => sprites.has(String(cd.sprite)))
        .slice(0, 4)
        .map((cd) => ({
          sprite: String(cd.sprite),
          name: str(cd.name || String(cd.sprite).split("__").pop(), 20),
          status: str(cd.status || "ACTIVE", 14).toUpperCase(),
          ...(cd.stamp ? { stamp: str(cd.stamp, 16).toUpperCase() } : {}),
          t: tAt(cd),
        }));
      if (cards.length >= 2) {
        beat.records = { ...(rc.title ? { title: str(rc.title, 28) } : {}), cards };
      } else {
        beat.kind = "scene";
      }
    }
    if (kind === "split") {
      const sp = (b.split || {}) as Obj;
      const leftBg = sp.leftBg && bgs.has(String(sp.leftBg)) ? String(sp.leftBg) : undefined;
      const rightBg = sp.rightBg && bgs.has(String(sp.rightBg)) ? String(sp.rightBg) : undefined;
      const leftSprite = sp.leftSprite && sprites.has(String(sp.leftSprite)) ? String(sp.leftSprite) : undefined;
      const rightSprite = sp.rightSprite && sprites.has(String(sp.rightSprite)) ? String(sp.rightSprite) : undefined;
      if (leftBg && rightBg && leftSprite && rightSprite) {
        const toneOf = (v: unknown, d: "fire" | "warm" | "cool") => (["fire", "warm", "cool"].includes(String(v)) ? (String(v) as "fire" | "warm" | "cool") : d);
        beat.split = {
          leftBg,
          leftSprite,
          leftTone: toneOf(sp.leftTone, "warm"),
          rightBg,
          rightSprite,
          rightTone: toneOf(sp.rightTone, "cool"),
          ...(sp.rightLabel ? { rightLabel: str(sp.rightLabel, 18) } : {}),
        };
      } else {
        beat.kind = "scene";
      }
    }
    if (kind === "montage") {
      const m = (b.montage || {}) as Obj;
      const list = ((m.bgs as unknown[]) || [])
        .map(String)
        .filter((x) => bgs.has(x))
        .slice(0, 4);
      const caps = ((m.caps as unknown[]) || []).map((c) => str(c, 30));
      beat.montage = { bgs: list, caps: list.map((_x, i) => caps[i] || ""), capT: list.map((_x, i) => t0 + 0.3 + i * 0.6) };
      if (!list.length) beat.kind = "black";
    }
    const lineIdx = Math.round(num((b.at as Obj)?.line ?? b.line, -1));
    const lineObj = script.lines[lineIdx];
    if (lineObj) lineAtT.set(Math.round(beat.t0 * 100), lineObj);
    typeTexts(beat, (i) => sprites.get(cast[i]?.sprite || "")?.kind || "", lineObj?.kind === "quote");
    const end = b.endCard as Obj | undefined;
    if (end) {
      const cta = BORNAS_CTA[job.channel.language] || BORNAS_CTA.en;
      beat.endCard = { text: cta.TITLE, sub: cta.SUB, question: str(closingLine || cta.SUB, 92), t: tAt(end) };
    }
    sanitizeBeatBlocking(beat, {
      sprites,
      bgs,
      line: lineObj,
      nextLines: lineIdx >= 0 ? script.lines.slice(lineIdx + 1, lineIdx + 3) : [],
      heroName: script.hero || "",
      heroPerson,
      topic: job.channel.topic,
      state: sanitizeState,
    });
    if (beat.paper) {
      const key = (v: string) => v.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
      const shown = new Set([...beat.paper.lines.map((l) => key(l.text)), key(beat.paper.stamp?.text || "")]);
      if (beat.plate && (shown.has(key(beat.plate.text)) || shown.has(key(beat.plate.sub)))) delete beat.plate;
      if (beat.tag && (shown.has(key(beat.tag.text)) || shown.has(key(beat.tag.sub)))) delete beat.tag;
    }
    beats.push(beat);
  }
  if (!beats.length) throw new Error(BORNAS_ERROR.NO_SHOTS);
  enforceMinBeatDurations(beats);
  const label = BORNAS_CHAPTER_LABEL[job.channel.language] || BORNAS_CHAPTER_LABEL.en;
  const videoChapterVariant =
    [...`${job.id}:${video.index}:${script.title || ""}`].reduce((acc, ch) => ((acc * 31 + ch.charCodeAt(0)) >>> 0), 7) % 4;
  for (const [n, i] of bornasChapterLines(script.lines, job.channel.seconds).entries()) {
    const start = video.lineStarts?.[i];
    if (start === undefined) continue;
    const t0 = _.round(start - BORNAS_CHAPTER.CARD_SECONDS - BORNAS_CHAPTER.LEAD, 3);
    for (const b of beats) {
      if (b.t0 >= t0 && b.t0 < start) {
        b.t0 = start;
        clampBeatEventTimes(b);
      }
    }
    const nextBg = beats.find((b) => b.t0 >= start - 0.05 && b.bg && !TABLETOP_BG_RE.test(b.bg))?.bg || firstBg;
    beats.push({
      t0,
      kind: "chapter",
      cast: [],
      subject: 0,
      frame: "wide",
      cam: "push",
      chapter: {
        label: label(n + 1),
        title: script.lines[i].chapter!,
        num: bornasRoman(n + 1),
        variant: videoChapterVariant,
        ...(nextBg ? { bg: nextBg } : {}),
      },
    });
  }
  beats.splice(
    0,
    beats.length,
    ..._.uniqBy(
      _.sortBy(beats, (b) => b.t0),
      (b) => b.t0,
    ),
  );
  enforceMinBeatDurations(beats);
  const rotated = rotateBornasBeats(beats, new Map(video.sprites!.map((s) => [s.name, s.kind])), total);
  log(BORNAS_LOG.ROTATION(JSON.stringify(rotated.stats)));
  log(BORNAS_LOG.BUSTS(rotated.busts), rotated.busts.share > BORNAS_ROTATION.BUST_WARN ? "warn" : "info");

  // Post-rotation Born-in-Lore / Ghost Parity Enrichment (0 extra AI requests):
  // 1) Multi-expression bust swaps, 2) Height-ruler childhood->adulthood match-cut,
  // 3) Mid-shot 2nd-beat entrances, 4) Anti-repetition tabletop/room upgrades,
  // 5) Over-the-shoulder foregrounds, big counters & >=300s mid-roll poll card.
  const bustMoodMap = new Map<string, Record<string, string>>();
  for (const sName of sprites.keys()) {
    const m = sName.match(/^(.+)_b_(r|l|talk|fierce|shock|smile)(?:_[rl])?$/i);
    if (!m) continue;
    const bag = bustMoodMap.get(m[1]) || {};
    const moodKey = m[2].toLowerCase();
    if (!bag[moodKey] || !/_[rl]$/i.test(sName)) bag[moodKey] = sName;
    bustMoodMap.set(m[1], bag);
  }
  const lineForBeat = (t: number): BornasLine | undefined => {
    const exact = lineAtT.get(Math.round(t * 100));
    if (exact) return exact;
    const li = _.findLastIndex(words, (w) => (w[0]?.[0] ?? Infinity) <= t + 0.08);
    return li >= 0 ? script.lines[li] : undefined;
  };
  let lastTableT = -Infinity;
  let lastCounterT = -Infinity;
  let lastOtsT = -Infinity;
  let otsCount = 0;
  let enterCount = 0;
  let rulerUsed = false;
  let seenChildHero: string | undefined;
  const nonTableBgs = [...bgs.keys()].filter((k) => !TABLETOP_BG_RE.test(k));
  const SHOCK_MOOD_RE = /\b(?:shock\w*|betray\w*|arrest\w*|tortur\w*|shot|kill\w*|dead|die|dies|dying|blood|wound\w*|trap\w*|ambush\w*|scream\w*|burn\w*|bị bắt|phản bội|tra tấn|bắn|chết|tử hình|máu|phục kích|kinh hoàng|chôn sống)\b/i;
  const FIERCE_MOOD_RE = /\b(?:fight\w*|refus\w*|never|vow\w*|attack\w*|escap\w*|defy|defiant|war|strike|command\w*|chiến đấu|không khai|thề|vượt ngục|tấn công|chống trả|quyết|mệnh lệnh)\b/i;
  const SMILE_MOOD_RE = /\b(?:save\w*|free|rescue\w*|home|survive\w*|peace|hope|smile|win|victory|cứu sống|tự do|trở về|sống sót|hy vọng|chiến thắng)\b/i;
  const STAT_COUNTER_RE = /\b(\d{1,3}(?:,\d{3})+|\d{2,4})\s+(DAYS?|HRS?|HOURS?|YEARS?|MILES?|MEN|LIVES|CHILDREN|PAGES?|SOLDIERS?|NGÀY|GIỜ|NĂM|NGƯỜI|TRANG|TRẺ EM)\b|\b(DAY\s+\d{1,4}|NGÀY\s+\d{1,4})\b/i;

  for (let bi = 0; bi < beats.length; bi++) {
    const b = beats[bi];
    const dur = (beats[bi + 1]?.t0 ?? total) - b.t0;
    const ln = lineForBeat(b.t0);
    const txt = `${ln?.text || ""} ${ln?.idea || ""} ${b.plate?.text || ""}`;

    // Track childhood hero for height-ruler growth match-cut:
    for (const c of b.cast) {
      const sp = sprites.get(c.sprite);
      if (sp?.kind === "person" && (!heroPerson || sp.person === heroPerson)) {
        const tier = ageTierOf(sp.char || c.sprite);
        if (tier === 1 && !OWN_FURNITURE_POSE_RE.test(c.sprite)) {
          seenChildHero = c.sprite;
        } else if (tier >= 2 && seenChildHero && !rulerUsed && b.kind === "scene" && !b.fg && !b.silhouette && !b.endCard && dur >= 1.9 && !OWN_FURNITURE_POSE_RE.test(c.sprite)) {
          b.ruler = {
            fromSprite: seenChildHero,
            toSprite: c.sprite,
            fromLabel: job.channel.language === "vi" ? "THỜI THƠ ẤU" : "CHILDHOOD",
            toLabel: b.tag?.text || (job.channel.language === "vi" ? "TRƯỞNG THÀNH" : "ADULTHOOD"),
            t: _.round(b.t0 + Math.min(0.85, dur * 0.38), 3),
          };
          rulerUsed = true;
        }
      }
    }

    // Cap tabletop close-up repetition (at most 1 per 55s): upgrade excess tabletop beats into TV / Records / Memory scene:
    if (b.kind === "scene" && b.bg && TABLETOP_BG_RE.test(b.bg) && !b.endCard) {
      if (b.t0 - lastTableT < 55) {
        if (MODERN_SCREEN_TOPICS.has(job.channel.topic) && sanitizeState.tvCount < 2 && /\b(?:news|broadcast|television|headline|world|war|declared|attack|manhunt|tin tức|truyền hình|thế giới|báo chí|chiến tranh|truy nã)\b/i.test(txt)) {
          const tvBg = nonTableBgs.find((k) => /street|city|square|gate|camp|battle/i.test(k)) || nonTableBgs[0];
          b.kind = "tv";
          b.cast = [];
          b.tv = {
            channel: job.channel.language === "vi" ? "TIN KHẨN" : "BREAKING",
            headline: (b.plate?.text || ln?.screen || script.hero || "BREAKING DISPATCH").toUpperCase().slice(0, 40),
            sub: (b.plate?.sub || ln?.sub || ln?.text || "").slice(0, 62),
            ...(tvBg ? { bg: tvBg } : {}),
            modern: job.channel.topic === "modern" || job.channel.topic === "game",
          };
          delete b.plate;
          sanitizeState.tvCount += 1;
          continue;
        }
        const altBg = nonTableBgs.find((k) => /office|room|archive|hall|street|cellar/i.test(k)) || nonTableBgs[0];
        const heroStand = [...sprites.keys()].find((n) => sprites.get(n)?.kind === "person" && (!heroPerson || sprites.get(n)?.person === heroPerson) && ageTierOf(n) >= 2 && !OWN_FURNITURE_POSE_RE.test(n));
        if (altBg && heroStand) {
          const propSp = b.cast[0]?.sprite;
          b.bg = altBg;
          b.stage = "waist";
          b.frame = "medium";
          b.cast = [{ sprite: heroStand, slot: "cl", place: "ground", dir: "r", swap: [] }];
          b.subject = 0;
          if (propSp && !b.memory) {
            b.memory = { sprite: propSp, caption: (b.plate?.text || ln?.screen || "").slice(0, 24), t: _.round(b.t0 + 0.35, 3) };
          }
        }
      } else {
        lastTableT = b.t0;
      }
    }

    // Auto Slit-Eye darkness cut on claustrophobic darkness/buried/blindfold lines (up to 2 per video):
    if (b.kind === "scene" && b.t0 > 3 && !b.endCard && !b.silhouette && sanitizeState.eyesCount < 2 && /\b(?:buried alive|pitch black|in the dark|blindfold\w*|waking in the dark|coffin|chôn sống|tối đen|bóng tối|bịt mắt|trong hòm|ngạt thở)\b/i.test(txt)) {
      const eyeHero = [...sprites.keys()].find((n) => sprites.get(n)?.kind === "bust" && (!heroPerson || sprites.get(n)?.person === heroPerson)) || busts[0];
      b.kind = "eyes";
      b.cast = [];
      b.eyes = { ...(eyeHero ? { sprite: eyeHero } : {}), tone: b.warm ? "warm" : "cool", sweat: true };
      delete b.plate;
      sanitizeState.eyesCount += 1;
      continue;
    }

    // Auto Over-the-Shoulder foreground depth on tense waist-up confrontations/briefings:
    if (b.kind === "scene" && b.stage === "waist" && !b.fg && !b.silhouette && !b.endCard && b.cast.length >= 1 && b.cast.length <= 2 && otsCount < 3 && b.t0 - lastOtsT >= 32 && /\b(?:confront\w*|interrogat\w*|commander|general|officer|judge|orders?|report\w*|đối mặt|thẩm vấn|chỉ huy|tướng|sĩ quan|báo cáo|ra lệnh)\b/i.test(txt)) {
      b.fg = "ots";
      otsCount += 1;
      lastOtsT = b.t0;
    }

    // Auto in-shot multi-expression swaps on bust beats:
    if (b.kind === "bust" && b.cast[0] && dur >= 1.85 && !b.cast[0].swap?.length) {
      const openSp = b.cast[0].sprite;
      const stem = bustStemOf(openSp);
      const moods = bustMoodMap.get(stem);
      if (moods) {
        const wantMood = SHOCK_MOOD_RE.test(txt) ? "shock" : FIERCE_MOOD_RE.test(txt) ? "fierce" : SMILE_MOOD_RE.test(txt) ? "smile" : bi % 2 === 0 ? "fierce" : "l";
        const reactSp = [moods[wantMood], moods.fierce, moods.shock, moods.l, moods.r, moods.smile].find((cand) => !!cand && cand !== openSp);
        const talkSp = moods.talk && moods.talk !== openSp && moods.talk !== reactSp ? moods.talk : undefined;
        if (dur >= 3.1 && talkSp && reactSp && !b.bubble) {
          b.cast[0].swap = [
            { sprite: talkSp, t: _.round(b.t0 + 0.55, 3) },
            { sprite: reactSp, t: _.round(b.t0 + _.clamp(dur * 0.56, 1.35, 2.35), 3) },
          ];
        } else if (reactSp) {
          b.cast[0].swap = [{ sprite: reactSp, t: _.round(b.t0 + _.clamp(dur * 0.48, 0.8, 1.85), 3) }];
        }
      }
    }

    // Auto two-beat mid-shot entrance for secondary figure on multi-person scenes:
    if (b.kind === "scene" && !b.silhouette && !b.endCard && dur >= 2.3 && enterCount < Math.max(2, Math.ceil(total / 35))) {
      const personIdxs = b.cast.map((c, idx) => ({ c, idx })).filter(({ c }) => sprites.get(c.sprite)?.kind === "person" && !c.crowd);
      if (personIdxs.length >= 2 && personIdxs.every(({ c }) => !c.enter)) {
        const sec = personIdxs.find(({ idx, c }) => idx !== b.subject && (GUARD_ROLE_RE.test(c.sprite) || c.slot === "r" || c.slot === "cr" || c.slot === "l"));
        if (sec && /\b(?:enter\w*|step\w*|arriv\w*|stop\w*|arrest\w*|catch\w*|guard\w*|soldier\w*|officer|general|bước vào|ập vào|chặn|bắt|lính|sĩ quan|xuất hiện)\b/i.test(txt)) {
          sec.c.enter = { t: _.round(b.t0 + _.clamp(dur * 0.34, 0.55, 1.15), 3) };
          enterCount += 1;
        }
      }
    }

    // Auto giant numeric counter overlay on dramatic endurance/casualty stats:
    if ((b.kind === "scene" || b.kind === "bust") && !b.counter && !b.bar && !b.endCard && dur >= 2.0 && b.t0 - lastCounterT >= 28) {
      const mStat = `${b.plate?.text || ""} ${ln?.screen || ""} ${ln?.text || ""}`.match(STAT_COUNTER_RE);
      if (mStat) {
        const val = (mStat[3] || `${mStat[1]} ${mStat[2]}`).toUpperCase().slice(0, 16);
        b.counter = { value: val, ...(b.plate?.sub ? { sub: b.plate.sub.slice(0, 22) } : {}), t: _.round(b.t0 + 0.25, 3) };
        if (b.plate && b.plate.text.toUpperCase().includes(val.split(" ")[0])) delete b.plate;
        lastCounterT = b.t0;
      }
    }
  }

  const lastSceneBeat = _.findLast(beats, (b) => b.kind !== "chapter");
  if (lastSceneBeat?.endCard && !lastSceneBeat.endCard.question) {
    const cta = BORNAS_CTA[job.channel.language] || BORNAS_CTA.en;
    lastSceneBeat.endCard.question = str(closingLine || cta.SUB, 92);
  }

  const pause = script.lines.findIndex((l) => l.pause);
  const turnT = pause >= 0 && words[pause + 1]?.[0] ? words[pause + 1][0][0] : Math.min(12, total * 0.1);
  const recap = beats.find((b) => b.kind === "montage" && b.t0 > turnT);
  const bookText = BORNAS_BOOK_TEXT[job.channel.language] || BORNAS_BOOK_TEXT.en;
  const pollText = BORNAS_POLL_TEXT[job.channel.language] || BORNAS_POLL_TEXT.en;
  log(BORNAS_LOG.SHOTS_DONE(beats.length));
  return {
    total,
    series: script.series || script.title.toUpperCase().slice(0, BORNAS_LIMITS.SERIES_MAX),
    look: job.channel.topic,
    art: job.channel.topic === "anime" ? "anime" : "",
    lang: job.channel.language,
    channelName: job.channel.name || "Born in Lore",
    endQuestion: str(closingLine, 92),
    bookText,
    pollText,
    subtitles: job.channel.subtitles !== false,
    sfxEnabled: job.channel.sfxEnabled !== false,
    words: words.map((w, i) => {
      const toks = bornasTokens(script.lines[i].text);
      return w.map(([s, e], j) => [s, e, toks[j] || ""] as [number, number, string]);
    }),
    turnT,
    recapT: recap ? recap.t0 : total * 0.86,
    pxPerM: BORNAS_LIMITS.PX_PER_M,
    ground: Object.fromEntries(video.backgrounds!.map((b) => [b.name, b.ground])),
    bgDesc: Object.fromEntries(video.backgrounds!.map((b) => [b.name, b.desc || ""])),
    sprites: Object.fromEntries(video.sprites!.map((s) => [s.name, { kind: s.kind, heightM: s.heightM, ...(s.ann ? { ann: s.ann } : {}), ...(s.pool ? { pool: s.pool } : {}), ...(s.char ? { char: s.char, person: s.person } : {}), ...(s.posture ? { posture: s.posture } : {}) }])),
    bgAnn: Object.fromEntries(video.backgrounds!.filter((b) => b.ann).map((b) => [b.name, b.ann!])),
    onsets: _.sortBy(words.flatMap((w) => w.map((x) => x[0]))),
    beats,
  };
};
