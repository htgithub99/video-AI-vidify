import fs from "fs";
import path from "path";
import _ from "lodash";
import { BORNAS_AI_CACHE, BORNAS_DIR, bornasHeroName, bornasStyleLine } from "../../constants/bornasConfig.js";
import { BORNAS_ARTIFACT, BORNAS_PROMPT } from "../../constants/bornasPrompts.js";
import { BORNAS_LOG } from "../../constants/bornasServerText.js";
import type { BornasAiSettings, BornasCharacterBible, BornasCharacterStage, BornasJob, BornasScript, BornasSprite, BornasSupportingChar, BornasVideo } from "../../types/bornas.js";
import { bornasAiCached } from "./bornasAiCache.js";
import { bornasDraw, readJson, runKitPy, writeJson } from "./bornasTools.js";
import { bornasVideoDir } from "./bornasVoice.js";

type Log = (text: string, level?: "info" | "warn" | "error") => void;
type Obj = Record<string, unknown>;

const STAGE_IDS: readonly BornasCharacterStage["id"][] = ["hero_baby", "hero_child", "hero_prime", "hero_iconic"];

const stripChibi = (s: string): string =>
  s
    .replace(/\b(?:chibi[- ]proportioned|chibi|oversized (?:round )?head|bobblehead|super[- ]deformed|very large head,? tiny body|large head,? small(?: compact)? body)\b/gi, "natural realistic human proportions")
    .replace(/\s+/g, " ")
    .trim();

const trimWords = (raw: unknown, max: number): string => {
  const s = stripChibi(String(raw ?? ""));
  if (s.length <= max) return s;
  const slice = s.slice(0, max + 1);
  const lastSpace = slice.lastIndexOf(" ");
  return (lastSpace > Math.floor(max * 0.6) ? slice.slice(0, lastSpace) : slice.slice(0, max)).replace(/[,;:\s]+$/, "").trim();
};

const cleanBible = (raw: Obj | undefined, script: BornasScript): BornasCharacterBible => {
  const heroName = trimWords(raw?.heroName || bornasHeroName(script.hero || script.title) || "Protagonist", 80);
  const visualLocks = trimWords(raw?.visualLocks || `${heroName}, distinctive facial bone structure, consistent eyes and hair`, 440);
  const rawStages = Array.isArray(raw?.stages) ? (raw!.stages as Obj[]) : [];
  const stageMap = new Map<string, Obj>();
  for (const st of rawStages) {
    const id = String(st?.id || "").trim();
    if (id) stageMap.set(id, st);
  }
  const defaults: Record<BornasCharacterStage["id"], { age: string; desc: string }> = {
    hero_baby: { age: "Age 0", desc: `${heroName} as a newborn infant wrapped in a plain period cloth swaddle, natural infant proportions` },
    hero_child: { age: "Age 8", desc: `${heroName} at age 8 in modest period home attire, natural 5.5-head child proportions, never chibi` },
    hero_prime: { age: "Young Adult", desc: `${heroName} in prime adulthood before late-life scars, realistic 6.5-to-7-head mature adult build, broad shoulders, period attire` },
    hero_iconic: { age: "Iconic Peak", desc: `${heroName} in their signature iconic legend look, realistic 6.5-to-7-head mature adult build, dramatic presence` },
  };
  const stages: BornasCharacterStage[] = STAGE_IDS.map((id) => {
    const found = stageMap.get(id);
    return {
      id,
      ageRange: trimWords(found?.ageRange || defaults[id].age, 44),
      desc: trimWords(found?.desc || defaults[id].desc, 480),
    };
  });
  const supporting: BornasSupportingChar[] = (Array.isArray(raw?.supporting) ? (raw!.supporting as Obj[]) : [])
    .slice(0, 5)
    .map((sup, idx) => ({
      id: String(sup?.id || `sup_${idx + 1}`)
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, "_")
        .slice(0, 32),
      name: trimWords(sup?.name || `Character ${idx + 1}`, 48),
      role: trimWords(sup?.role || "supporting role", 56),
      desc: trimWords(sup?.desc || "", 420),
    }))
    .filter((s) => s.desc.length > 4);
  return { heroName, visualLocks, stages, supporting };
};

export const drawBornasSingle = async (
  job: BornasJob,
  prompt: string,
  rawFile: string,
  name: string,
  _want: string,
  log: Log,
  signal?: AbortSignal,
  refs: string[] = [],
  roomKey?: string,
): Promise<string | undefined> => {
  if (!fs.existsSync(rawFile)) {
    log(BORNAS_LOG.DRAW(name));
    try {
      const used = await bornasDraw(prompt, rawFile, job.ai.drawAi, refs, roomKey, "16:9");
      if (used !== job.ai.drawAi.provider) log(BORNAS_LOG.DRAW_FALLBACK(name, used), "warn");
    } catch (error) {
      if (signal?.aborted) throw error;
      log(BORNAS_LOG.DRAW_FAIL(name, String((error as Error)?.message || error)), "warn");
      return undefined;
    }
  }
  const pngFile = rawFile.replace(/\.[^.]+$/, "_keyed.png");
  if (!fs.existsSync(pngFile)) {
    await runKitPy("alpha_key.py", ["--edge", rawFile, pngFile], log, signal);
  }
  return fs.existsSync(pngFile) ? pngFile : undefined;
};

export const prepareBornasAssets = async (job: BornasJob, video: BornasVideo, script: BornasScript, log: Log, signal?: AbortSignal): Promise<void> => {
  log(BORNAS_LOG.PLAN);
  const assetsDir = bornasVideoDir(job, video, BORNAS_DIR.ASSETS);
  const rawDir = path.join(assetsDir, BORNAS_DIR.RAW);
  const pngDir = path.join(assetsDir, "png");
  fs.mkdirSync(rawDir, { recursive: true });
  fs.mkdirSync(pngDir, { recursive: true });

  const bibleFile = path.join(assetsDir, "character_bible.json");
  const cleanArt = stripChibi(job.analysis?.art || "") || bornasStyleLine(job.channel.topic);
  const rawBible = await bornasAiCached<Obj>({
    dir: assetsDir,
    prefix: `${BORNAS_AI_CACHE.PLAN_PREFIX}bible_`,
    ai: job.ai.directAi,
    prompt: BORNAS_PROMPT.CHARACTER_BIBLE({
      script,
      topic: job.channel.topic,
      art: cleanArt,
    }),
    artifact: BORNAS_ARTIFACT.CHARACTER_BIBLE,
    log,
    signal,
    ok: (r) => Array.isArray(r?.stages) && r!.stages.length > 0,
  }).catch(() => undefined);

  const bible = cleanBible(rawBible, script);
  log(BORNAS_LOG.BIBLE_DONE(bible.heroName, bible.supporting.length));

  const sheetFile = path.join(rawDir, "character_bible_sheet.png");
  if (!fs.existsSync(sheetFile) || fs.statSync(sheetFile).size < 2000) {
    const style = bornasStyleLine(job.channel.topic);
    const prompt = BORNAS_PROMPT.CHARACTER_BIBLE_SHEET(style, bible);
    log(BORNAS_LOG.DRAW(`Hồ sơ nhân vật (${bible.heroName})`));
    const roomKey = `bornas-bible-${job.id.slice(0, 8)}-${video.index}`;
    const used = await bornasDraw(prompt, sheetFile, job.ai.drawAi, [], roomKey, "16:9");
    if (used !== job.ai.drawAi.provider) log(BORNAS_LOG.DRAW_FALLBACK(bible.heroName, used), "warn");
  }

  // Slice & key the 4 reference portraits (hero_baby, hero_child, hero_prime, hero_iconic, hero_iconic_l) for dossiers, pinboards, foreshadowing & thumbnails
  const metaFile = path.join(assetsDir, "bible_portraits_meta.json");
  let portraitMeta = readJson<Record<string, any>>(metaFile, {});
  const allExist = STAGE_IDS.every((id) => fs.existsSync(path.join(pngDir, `${id}.png`)));
  const hasBrokenAspect = Object.values(portraitMeta).some((pm: any) => !pm?.aspect || pm.aspect > 2.0 || pm.aspect < 0.28);
  let resliced = false;
  if (!allExist || !Object.keys(portraitMeta).length || hasBrokenAspect) {
    const out = await runKitPy("panel_tools.py", ["bible", sheetFile, pngDir], log, signal);
    portraitMeta = JSON.parse(_.last(out.trim().split(/\r?\n/)) || "{}");
    writeJson(metaFile, portraitMeta);
    resliced = true;
  }

  const sprites: BornasSprite[] = Object.values(portraitMeta).map((pm: any) => ({
    name: pm.name,
    kind: pm.kind || "bust",
    heightM: pm.heightM || 0.88,
    facing: pm.facing === "l" ? "l" : "r",
    aspect: pm.aspect || 0.75,
    desc: `${bible.heroName} (${pm.name})`,
    char: pm.name.replace(/_l$/, ""),
    person: "hero",
    ann: {
      v: 4,
      foot: pm.foot ?? 0.5,
      pad: pm.pad ?? 0,
      aspect: pm.aspect || 0.75,
      face: pm.face,
      mouth: pm.mouth,
      place: "ground",
      facing: pm.facing === "l" ? "l" : "r",
      text: false,
      double: false,
      cut: false,
    },
  }));

  bible.sheetFile = sheetFile;
  bible.portraits = Object.fromEntries(sprites.map((s) => [s.name, path.join(pngDir, `${s.name}.png`)]));
  writeJson(bibleFile, bible);

  // Always refresh thumb_baby.png when re-slicing so bornasPackage.ts reuses the clean baby portrait with 0 extra AI calls
  const babyPng = path.join(pngDir, "hero_baby.png");
  const thumbBabyPng = path.join(pngDir, "thumb_baby.png");
  if (fs.existsSync(babyPng) && (resliced || !fs.existsSync(thumbBabyPng))) {
    fs.copyFileSync(babyPng, thumbBabyPng);
  }

  writeJson(path.join(assetsDir, "catalog.json"), {
    actor: `^(${sprites.map((s) => _.escapeRegExp(s.name)).join("|")})$`,
    facing: Object.fromEntries(sprites.filter((s) => s.facing === "l").map((s) => [s.name, "l"])),
    faceFix: {},
  });
  writeJson(
    path.join(assetsDir, "faces.json"),
    Object.fromEntries(sprites.filter((s) => s.ann?.face).map((s) => [s.name, s.ann!.face])),
  );

  video.bible = bible;
  video.sprites = sprites;
  video.backgrounds = [];
};

export const annotateBornasLibrary = async (_lib: string, _ai: BornasAiSettings, _log: Log, _signal?: AbortSignal): Promise<{ sprites: number; bgs: number }> => ({
  sprites: 0,
  bgs: 0,
});
