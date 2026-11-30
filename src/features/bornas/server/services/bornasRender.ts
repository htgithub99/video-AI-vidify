import crypto from "crypto";
import fs from "fs";
import path from "path";
import _ from "lodash";
import { reupFfmpeg, reupProbe } from "../../../reup/server/services/reupFfmpeg.js";
import {
  BORNAS_AI_CACHE,
  BORNAS_BUSTS,
  BORNAS_DIR,
  BORNAS_LIMITS,
  BORNAS_RENDER,
  BORNAS_REVIEW,
  BORNAS_SHORT,
  BORNAS_SHORT_TEXT,
  bornasHeroName,
  bornasOutputSize,
  bornasStyleLine,
} from "../../constants/bornasConfig.js";
import { BORNAS_ARTIFACT, BORNAS_PROMPT } from "../../constants/bornasPrompts.js";
import { BORNAS_ERROR, BORNAS_LOG } from "../../constants/bornasServerText.js";
import type {
  BornasCharacterBible,
  BornasJob,
  BornasPanelAnchor,
  BornasScenePanelSpec,
  BornasScript,
  BornasVideo,
} from "../../types/bornas.js";
import { bornasAiCached } from "./bornasAiCache.js";
import type { BornasPlan } from "./bornasShots.js";
import { bornasUrl } from "./bornasStore.js";
import { bornasVideoDir } from "./bornasVoice.js";
import { mixBornasVoice } from "./bornasMusic.js";
import { bornasDraw, bornasKit, playwrightEnv, readJson, runKitNode, runKitPy, runTool, writeJson } from "./bornasTools.js";

type Log = (text: string, level?: "info" | "warn" | "error") => void;

const copyRuntime = (dir: string): void => {
  for (const name of BORNAS_RENDER.RUNTIME) {
    const from = bornasKit(name);
    if (!fs.existsSync(from)) throw new Error(BORNAS_ERROR.KIT(from));
    fs.cpSync(from, path.join(dir, name), { recursive: true });
  }
};

const packPanelGrids = (panels: BornasScenePanelSpec[]): BornasScenePanelSpec[][] => {
  const grids: BornasScenePanelSpec[][] = [];
  let cur: BornasScenePanelSpec[] = [];
  for (let i = 0; i < panels.length; i++) {
    const p = panels[i];
    const nextIsPair = panels[i + 1]?.pairWithPrev === true;
    // Never split a Frame-A / Frame-B pair across two separate 2x2 grids
    if (cur.length === 4 || (cur.length === 3 && nextIsPair)) {
      grids.push(cur);
      cur = [];
    }
    cur.push(p);
  }
  if (cur.length) grids.push(cur);
  return grids;
};

const fallbackPanelJpg = async (dst: string, width: number, height: number, signal?: AbortSignal): Promise<void> => {
  await reupFfmpeg(
    [
      "-y",
      "-f",
      "lavfi",
      "-i",
      `color=c=#141118:s=${width}x${height}:d=0.1`,
      "-vf",
      "vignette=PI/4",
      "-frames:v",
      "1",
      "-q:v",
      "3",
      dst,
    ],
    { signal },
  );
};

const drawAndSlicePanels = async (
  job: BornasJob,
  video: BornasVideo,
  plan: BornasPlan,
  renderDir: string,
  log: Log,
  signal?: AbortSignal,
): Promise<void> => {
  const panels = plan.panels || [];
  if (!panels.length) return;

  const aspect = job.channel.aspect || "16:9";
  const panelSize = bornasOutputSize(aspect, "standard");
  const rawGridsDir = bornasVideoDir(job, video, BORNAS_DIR.ASSETS, BORNAS_DIR.RAW, "grids");
  fs.mkdirSync(rawGridsDir, { recursive: true });
  fs.mkdirSync(renderDir, { recursive: true });

  const fallbackHero = bornasHeroName(job.scripts?.[video.index]?.hero || video.title) || "Protagonist";
  const bible: BornasCharacterBible = video.bible || {
    heroName: fallbackHero,
    visualLocks: `${fallbackHero}, realistic 6.5-to-7-head mature adult proportions, consistent facial identity`,
    stages: [],
    supporting: [],
  };
  const refs = bible.sheetFile && fs.existsSync(bible.sheetFile) ? [bible.sheetFile] : [];
  const style = bornasStyleLine(job.channel.topic);
  const grids = packPanelGrids(panels);
  const manifestFile = path.join(rawGridsDir, "grid_manifest.json");
  const gridManifest = readJson<Record<string, string>>(manifestFile, {});
  let consecutiveDown = 0;

  for (let gi = 0; gi < grids.length; gi++) {
    signal?.throwIfAborted();
    const group = grids[gi];
    const gridKey = `grid_${String(gi + 1).padStart(3, "0")}`;
    const rawGridFile = path.join(rawGridsDir, `${gridKey}.png`);
    const promptSlots = [0, 1, 2, 3].map((slotIdx) => {
      const p = group[slotIdx];
      if (!p) {
        return {
          slot: slotIdx + 1,
          prompt: "Atmospheric dark empty architectural interior room of the period, warm dim lamp shadow, zero people, zero text",
        };
      }
      return {
        slot: slotIdx + 1,
        prompt: p.prompt,
        ...(p.pairWithPrev
          ? {
              pairNote:
                "EXACT SAME camera angle, framing, room architecture, lighting, and character outfit as the immediately preceding panel — only the sudden split-second action changes",
            }
          : {}),
      };
    });
    const prompt = BORNAS_PROMPT.SCENE_GRID_2X2(style, aspect, bible, promptSlots);
    const sig = crypto.createHash("sha1").update(`${aspect}|${prompt}`).digest("hex").slice(0, 16);
    const filesReady = group.every((p) => {
      const dst = path.join(renderDir, `${p.id}.jpg`);
      return fs.existsSync(dst) && fs.statSync(dst).size > 2000;
    });
    const ready = filesReady && (!gridManifest[gridKey] || gridManifest[gridKey] === sig);

    if (!ready) {
      log(BORNAS_LOG.GRID_DRAW(gi + 1, grids.length, group.length));
      if (gridManifest[gridKey] && gridManifest[gridKey] !== sig) {
        fs.rmSync(rawGridFile, { force: true });
      }
      if (!fs.existsSync(rawGridFile) || fs.statSync(rawGridFile).size < 2000) {
        const roomKey = `bornas-grid-${job.id.slice(0, 8)}-${video.index}-${Math.floor(gi / 6)}`;
        let drawn = false;
        for (let attempt = 0; attempt <= BORNAS_LIMITS.DRAW_RETRIES && !drawn; attempt++) {
          try {
            const used = await bornasDraw(prompt, rawGridFile, job.ai.drawAi, refs, attempt > 0 ? `${roomKey}-r${attempt}` : roomKey, aspect);
            if (used !== job.ai.drawAi.provider) log(BORNAS_LOG.DRAW_FALLBACK(`grid_${gi + 1}`, used), "warn");
            drawn = fs.existsSync(rawGridFile) && fs.statSync(rawGridFile).size > 2000;
            consecutiveDown = 0;
          } catch (error) {
            if (signal?.aborted) throw error;
            if (attempt === BORNAS_LIMITS.DRAW_RETRIES) {
              consecutiveDown += 1;
              log(BORNAS_LOG.DRAW_FAIL(`grid_${gi + 1}`, String((error as Error)?.message || error)), "warn");
              if (consecutiveDown >= BORNAS_LIMITS.DRAW_DOWN) throw new Error(BORNAS_ERROR.DRAW_DOWN(consecutiveDown));
            }
          }
        }
      }

      if (fs.existsSync(rawGridFile) && fs.statSync(rawGridFile).size > 2000) {
        const tempPads: string[] = [];
        const dst4 = [0, 1, 2, 3].map((slotIdx) => {
          const p = group[slotIdx];
          if (p) return path.join(renderDir, `${p.id}.jpg`);
          const padPath = path.join(rawGridsDir, `_pad_${gi}_${slotIdx}.jpg`);
          tempPads.push(padPath);
          return padPath;
        });
        await runKitPy("panel_tools.py", ["slice_grid", rawGridFile, String(panelSize.width), String(panelSize.height), ...dst4], log, signal);
        for (const padPath of tempPads) fs.rmSync(padPath, { force: true });
        gridManifest[gridKey] = sig;
        writeJson(manifestFile, gridManifest);
      } else {
        for (const p of group) {
          await fallbackPanelJpg(path.join(renderDir, `${p.id}.jpg`), panelSize.width, panelSize.height, signal);
        }
      }
    } else if (!gridManifest[gridKey]) {
      gridManifest[gridKey] = sig;
      writeJson(manifestFile, gridManifest);
    }

    for (const p of group) {
      p.file = path.join(renderDir, `${p.id}.jpg`);
    }
  }
};

const clampPct = (v: unknown, fallback: number, lo = 8, hi = 92): number =>
  Number.isFinite(Number(v)) ? _.round(_.clamp(Number(v), lo, hi), 1) : fallback;

const measurePanelAnchors = async (
  job: BornasJob,
  video: BornasVideo,
  plan: BornasPlan,
  renderDir: string,
  log: Log,
  signal?: AbortSignal,
): Promise<void> => {
  const panels = plan.panels || [];
  if (!panels.length) return;

  const shortTrackIds = new Set<string>();
  if (job.channel.short !== false && (job.channel.aspect || "16:9") === "16:9") {
    for (const b of plan.beats) {
      if (b.t0 <= BORNAS_SHORT.CUT + 5 && b.panel) shortTrackIds.add(b.panel);
    }
  }

  const shotsDir = bornasVideoDir(job, video, BORNAS_DIR.SHOTS);
  fs.mkdirSync(shotsDir, { recursive: true });
  const cacheFile = path.join(shotsDir, "panel_anchors.json");
  const anchorMap = readJson<Record<string, BornasPanelAnchor>>(cacheFile, {});

  const needed = panels.filter(
    (p) =>
      !anchorMap[p.id] &&
      (Boolean(p.wantTarget) || shortTrackIds.has(p.id)) &&
      fs.existsSync(path.join(renderDir, `${p.id}.jpg`)),
  );

  if (needed.length) {
    log(BORNAS_LOG.ANCHOR_CHECK(needed.length));
    const manifestFile = path.join(shotsDir, "anchor_manifest.json");
    writeJson(
      manifestFile,
      needed.map((p) => ({ id: p.id, file: path.join(renderDir, `${p.id}.jpg`) })),
    );
    const out = await runKitPy("panel_tools.py", ["anchors", manifestFile, path.join(shotsDir, "anchor_sheet")], log, signal).catch(() => "[]");
    const sheets = (() => {
      try {
        return JSON.parse(_.last(out.trim().split(/\r?\n/)) || "[]") as { file: string; start: number; count: number }[];
      } catch {
        return [];
      }
    })();

    for (const sheet of sheets) {
      signal?.throwIfAborted();
      const sliceItems = _.range(sheet.start, sheet.start + sheet.count).map((n, localIdx) => ({
        globalIdx: n - 1,
        n: localIdx + 1,
        want: needed[n - 1]?.wantTarget,
      }));
      const res = await bornasAiCached<{ panels?: Record<string, unknown>[] } | null>({
        dir: shotsDir,
        prefix: `${BORNAS_AI_CACHE.REVIEW_PREFIX}anc_`,
        ai: job.ai.visionAi,
        prompt: BORNAS_PROMPT.PANEL_ANCHORS(sliceItems.map((it) => ({ n: it.n, want: it.want }))),
        artifact: BORNAS_ARTIFACT.PANEL_ANCHORS,
        log,
        signal,
        images: [{ name: path.basename(sheet.file), mimeType: "image/jpeg", path: sheet.file }],
        ok: (r) => Array.isArray(r?.panels),
      }).catch(() => null);

      for (const row of res?.panels || []) {
        const localN = Number(row?.n);
        const entry = sliceItems.find((it) => it.n === localN);
        const panelSpec = entry ? needed[entry.globalIdx] : undefined;
        if (!panelSpec) continue;
        const focus = Array.isArray(row.focus) ? row.focus : [];
        const target = Array.isArray(row.target) ? row.target : null;
        const box = Array.isArray(row.box) ? row.box : null;
        anchorMap[panelSpec.id] = {
          focusX: clampPct(focus[0], 50, 14, 86),
          focusY: clampPct(focus[1], 48, 16, 84),
          ...(target ? { targetX: clampPct(target[0], 52, 12, 88), targetY: clampPct(target[1], 44, 14, 84) } : {}),
          ...(box ? { boxX: clampPct(box[0], 28, 14, 86), boxY: clampPct(box[1], 22, 12, 46) } : {}),
        };
      }
    }
    writeJson(cacheFile, anchorMap);
  }

  for (const p of panels) {
    if (anchorMap[p.id]) p.anchor = anchorMap[p.id];
  }
  for (const b of plan.beats) {
    if (b.panel && anchorMap[b.panel]) b.anchor = anchorMap[b.panel];
  }
  video.panels = panels;
};

export const buildBornasVideo = async (job: BornasJob, video: BornasVideo, plan: BornasPlan, log: Log, signal?: AbortSignal): Promise<void> => {
  const dir = bornasVideoDir(job, video, BORNAS_DIR.RENDER);
  fs.mkdirSync(dir, { recursive: true });

  if (plan.panels?.length) {
    await drawAndSlicePanels(job, video, plan, dir, log, signal);
    await measurePanelAnchors(job, video, plan, dir, log, signal);
  }

  log(BORNAS_LOG.BUILD);
  copyRuntime(dir);
  await mixBornasVoice(job, video, bornasVideoDir(job, video, "voice.wav"), path.join(dir, "voice.wav"), log, signal, plan);
  const planFile = bornasVideoDir(job, video, "plan.json");
  writeJson(planFile, plan);
  const spec = bornasOutputSize(job.channel.aspect, job.channel.quality);
  const out = await runKitNode(
    "born_build.mjs",
    [planFile, dir],
    {
      BORN_ASSETS: bornasVideoDir(job, video, BORNAS_DIR.ASSETS),
      ...(spec.vert ? { BORN_VERT: "1", BORN_NATIVE_VERT: "1", BORN_ASPECT: job.channel.aspect } : {}),
    },
    signal,
  );
  const res = JSON.parse(_.last(out.trim().split(/\r?\n/)) || "{}") as { shots?: number; png?: number; warns?: string[] };
  for (const w of res.warns || []) log(BORNAS_LOG.BUILD_WARN(w), "warn");
  log(BORNAS_LOG.BUILD_DONE(res.shots || 0, res.png || 0));
  video.shotCount = res.shots || 0;
  video.jobDir = dir;
};

export const buildBornasShort = async (job: BornasJob, video: BornasVideo, plan: BornasPlan, script: BornasScript, log: Log, signal?: AbortSignal): Promise<void> => {
  // Skip separate Short extraction when the main channel is already 9:16 or shorter than ~58s
  if ((job.channel.aspect || "16:9") === "9:16" || plan.total <= 58) return;
  const ends = (video.words || []).map((w) => _.last(w)?.[1] ?? 0).filter((t) => t > 0);
  if (!ends.length || !video.jobDir) return;
  const cut = _.round(_.minBy(ends, (t) => Math.abs(t - BORNAS_SHORT.CUT))! + BORNAS_SHORT.CUT_PAD, 3);
  const kept = plan.beats
    .filter((b) => b.t0 < cut - BORNAS_SHORT.BEAT_GAP && b.kind !== "chapter")
    .map((b) => ({ ...b, poll: undefined, endCard: undefined }));
  if (!kept.length) return;

  const t = BORNAS_SHORT_TEXT[job.channel.language] || BORNAS_SHORT_TEXT.en;
  const lastPanelBeat = _.findLast(kept, (b) => Boolean(b.panel || b.bg));
  const total = _.round(cut + BORNAS_SHORT.END_HOLD, 3);

  let closingBeat: BornasPlan["beats"][number];
  if (lastPanelBeat?.panel) {
    closingBeat = {
      t0: cut,
      kind: "panel",
      panel: lastPanelBeat.panel,
      bg: lastPanelBeat.panel,
      anchor: lastPanelBeat.anchor,
      cast: [],
      subject: 0,
      frame: "wide",
      cam: "push",
      dark: 0.28,
      endCard: { text: t.END, sub: t.END_SUB, t: _.round(cut + BORNAS_SHORT.END_LEAD, 3) },
    };
  } else {
    const counts = _.countBy(
      plan.beats
        .flatMap((b) => b.cast.map((c) => c.sprite))
        .filter((n) => n.includes(BORNAS_BUSTS.SUFFIX))
        .map((n) => n.split(BORNAS_BUSTS.SUFFIX)[0]),
    );
    const hero = _.maxBy(Object.keys(counts), (id) => counts[id]);
    const bust =
      (hero && plan.sprites[`${hero}${BORNAS_BUSTS.SUFFIX}${BORNAS_SHORT.TALK}`]
        ? `${hero}${BORNAS_BUSTS.SUFFIX}${BORNAS_SHORT.TALK}`
        : undefined) ||
      (plan.sprites.hero_iconic ? "hero_iconic" : Object.keys(plan.sprites).find((n) => plan.sprites[n].kind === "bust"));
    if (!bust) return;
    closingBeat = {
      t0: cut,
      kind: "bust",
      bg: lastPanelBeat?.bg,
      cast: [{ sprite: bust, slot: "c", place: "ground", swap: [] }],
      subject: 0,
      frame: "wide",
      cam: "push",
      endCard: { text: t.END, sub: t.END_SUB, t: _.round(cut + BORNAS_SHORT.END_LEAD, 3) },
    };
  }

  const short: BornasPlan = {
    ...plan,
    isShort: true,
    subtitles: job.channel.subtitles !== false,
    total,
    recapT: total,
    onsets: plan.onsets.filter((o) => o < cut),
    beats: [...kept, closingBeat],
  };

  const dir = bornasVideoDir(job, video, BORNAS_DIR.SHORT);
  fs.mkdirSync(dir, { recursive: true });
  copyRuntime(dir);
  for (const f of fs.readdirSync(video.jobDir)) {
    if (BORNAS_SHORT.BG_FILE.test(f)) fs.copyFileSync(path.join(video.jobDir, f), path.join(dir, f));
  }
  await reupFfmpeg(
    [
      "-y",
      "-i",
      path.join(video.jobDir, "voice.wav"),
      "-af",
      `atrim=0:${cut},afade=t=out:st=${Math.max(0, cut - BORNAS_SHORT.FADE)}:d=${BORNAS_SHORT.FADE},apad=whole_dur=${total}`,
      path.join(dir, "voice.wav"),
    ],
    { signal },
  );
  const name = (script.series.split(BORNAS_SHORT.SERIES_SPLIT)[0].trim() || script.hero.split(BORNAS_SHORT.HERO_SPLIT)[0].trim() || script.title).trim().toUpperCase();
  await runKitNode("short_overlay.mjs", [name, dir, t.LINE, t.CTA], playwrightEnv(), signal);
  const planFile = bornasVideoDir(job, video, "plan_short.json");
  writeJson(planFile, short);
  await runKitNode("born_build.mjs", [planFile, dir], { BORN_ASSETS: bornasVideoDir(job, video, BORNAS_DIR.ASSETS), BORN_VERT: "1" }, signal);
  video.shortDir = dir;
  log(BORNAS_LOG.SHORT_BUILT(cut));
};

type ShotMeta = { id: string; t0: number; t1: number; kind?: string; waist?: boolean; fg?: string | null; silhouette?: string | null; endCard?: boolean };
type Frame = { id: string; t: number; file: string; waist?: boolean; fg?: string | null };

const SNAP_KINDS = new Set(["panel", "scene", "bust", "comic", "split", "paper", "board", "records", "map", "tv"]);

const snapShots = async (dir: string, snaps: string, log: Log, signal?: AbortSignal, env: Record<string, string | undefined> = playwrightEnv()): Promise<Frame[]> => {
  fs.mkdirSync(snaps, { recursive: true });
  for (const f of fs.readdirSync(snaps)) fs.rmSync(path.join(snaps, f), { force: true });
  const shots = readJson<ShotMeta[]>(path.join(dir, "shots.json"), []).filter((s) => (!s.kind || SNAP_KINDS.has(s.kind)) && !s.silhouette && !s.endCard);
  const texts = readJson<{ id: string; t: number; end: number }[]>(path.join(dir, "texts.json"), []);
  const frames = shots.map((s) => {
    const ev = texts.find((e) => e.id === s.id);
    const t = ev ? Math.min(ev.t + BORNAS_REVIEW.TEXT_DELAY, ev.end - 0.05, s.t1 - 0.05) : (s.t0 + s.t1) / 2;
    return { id: s.id, t: _.round(t, 2), file: path.join(snaps, `t${_.round(t, 2).toFixed(2)}.jpg`), waist: s.waist, fg: s.fg };
  });
  for (const part of _.chunk(frames, BORNAS_REVIEW.SNAP_BATCH)) {
    await runKitNode("snap.mjs", [dir, snaps, ...part.map((f) => f.t.toFixed(2))], env, signal).catch((error) => log(String((error as Error)?.message || error), "warn"));
  }
  return frames.filter((f) => fs.existsSync(f.file));
};

export const checkBornasVideo = async (job: BornasJob, video: BornasVideo, log: Log, signal?: AbortSignal): Promise<void> => {
  const dir = video.jobDir!;
  log(BORNAS_LOG.CHECK);
  const out = bornasVideoDir(job, video, "check");
  fs.mkdirSync(out, { recursive: true });
  const spec = bornasOutputSize(job.channel.aspect, job.channel.quality);
  const vertEnv = spec.vert ? { BORN_VERT: "1", BORN_NATIVE_VERT: "1", BORN_ASPECT: job.channel.aspect } : {};
  const envCheck = { ...playwrightEnv(), ...vertEnv };
  const runCheck = async () =>
    (await runKitNode("check.mjs", [dir, out, path.join(dir, "texts.json"), path.join(dir, "faces_all.json")], envCheck, signal).catch((error) => String((error as Error)?.message || error)))
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && l !== "OK");

  let issues = await runCheck();
  const fixFile = bornasVideoDir(job, video, "fix.json");
  const fix: Record<string, string[]> = {};
  const rebuild = async () => {
    writeJson(fixFile, fix);
    await runKitNode(
      "born_build.mjs",
      [bornasVideoDir(job, video, "plan.json"), dir],
      {
        BORN_ASSETS: bornasVideoDir(job, video, BORNAS_DIR.ASSETS),
        BORN_FIX: fixFile,
        ...vertEnv,
      },
      signal,
    );
    issues = await runCheck();
  };

  const fixIds = _.uniq(issues.flatMap((l) => l.match(/\[(s\d+)\]/)?.[1] || []));
  if (fixIds.length) {
    log(BORNAS_LOG.CHECK_FIX(issues.length, fixIds.length), "warn");
    for (const id of fixIds) fix[id] = ["tag", "wide"];
    await rebuild();
  }

  const snaps = bornasVideoDir(job, video, "snaps");
  await snapShots(dir, snaps, log, signal, envCheck);

  const win = process.platform === "win32";
  const lint = await runTool(win ? "npx.cmd" : "npx", ["-y", BORNAS_RENDER.HYPERFRAMES, "lint", "."], { cwd: dir, signal, shell: win }).catch((error) => String((error as Error)?.message || error));
  const lintErrors = Number(lint.match(/(\d+) error\(s\)/)?.[1] ?? 0);
  if (lintErrors) log(BORNAS_LOG.LINT_ERRORS(lintErrors), "warn");
  video.checkIssues = issues.length;
  if (issues.length) {
    log(BORNAS_LOG.CHECK_ISSUES(issues.length), "warn");
    for (const line of issues.slice(0, 8)) log(line, "warn");
  } else {
    log(BORNAS_LOG.CHECK_OK);
  }

  const list = fs
    .readdirSync(snaps)
    .filter((f) => f.endsWith(".jpg"))
    .sort((a, b) => parseFloat(a.slice(1)) - parseFloat(b.slice(1)));
  if (!list.length) return;
  const stamp = Date.now();
  video.snapUrls = list.map((f) => `${bornasUrl(path.join(snaps, f))}?v=${stamp}`);
  const listFile = path.join(snaps, "list.txt");
  fs.writeFileSync(listFile, list.map((f) => `file '${path.join(snaps, f).replace(/\\/g, "/")}'`).join("\n"));
  const sheet = bornasVideoDir(job, video, "sheet.jpg");
  await reupFfmpeg(["-y", "-f", "concat", "-safe", "0", "-i", listFile, "-vf", `scale=640:-2,tile=3x${Math.ceil(list.length / 3)}`, "-frames:v", "1", "-q:v", "3", sheet], { signal });
  video.sheetUrl = `${bornasUrl(sheet)}?v=${stamp}`;
};

const renderDir = async (dir: string, log: Log, signal?: AbortSignal, opts?: { fps?: number; crf?: number; maxBitrate?: string; width?: number; height?: number }): Promise<string> => {
  const out = path.join(dir, "out.mp4");
  fs.rmSync(out, { force: true });
  const win = process.platform === "win32";
  const tmp = path.join(path.dirname(dir), `${BORNAS_RENDER.TMP_DIR}_${path.basename(dir)}`);
  fs.mkdirSync(tmp, { recursive: true });
  let diskFull = false;
  const fps = opts?.fps || BORNAS_RENDER.FPS;
  const encodeArgs = opts?.crf && opts?.maxBitrate ? ["--crf", String(opts.crf), "--max-bitrate", opts.maxBitrate, "--keyframe-interval", "2"] : BORNAS_RENDER.ENCODE;
  const rawOut =
    opts?.width && opts?.height && ((opts.width !== 1920 && opts.width !== 1080) || (opts.height !== 1080 && opts.height !== 1920 && opts.height !== 1350))
      ? path.join(dir, "out_raw.mp4")
      : out;
  const targetName = path.basename(rawOut);
  const render = (extra: readonly string[]) =>
    runTool(win ? "npx.cmd" : "npx", ["-y", BORNAS_RENDER.HYPERFRAMES, "render", ".", "-f", String(fps), "-w", "auto", ...encodeArgs, ...extra, "-o", targetName], {
      cwd: dir,
      signal,
      shell: win,
      env: { TEMP: tmp, TMP: tmp, TMPDIR: tmp },
      onLine: (line) => (diskFull ||= BORNAS_RENDER.DISK_FULL.test(line)),
    });
  try {
    await render([]).catch((error) => {
      if (!diskFull) throw error;
      log(BORNAS_LOG.RENDER_ONE_WORKER, "warn");
      return render(BORNAS_RENDER.ONE_WORKER);
    });
    if (rawOut !== out && fs.existsSync(rawOut) && opts?.width && opts?.height) {
      await reupFfmpeg(["-y", "-i", rawOut, "-vf", `scale=${opts.width}:${opts.height}:flags=lanczos`, "-c:v", "libx264", "-crf", String(opts.crf || 20), "-preset", "fast", "-c:a", "copy", "-movflags", "+faststart", out], { signal });
      fs.rmSync(rawOut, { force: true });
    }
  } catch (error) {
    throw new Error(BORNAS_ERROR.RENDER(String((error as Error)?.message || error)));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  if (!fs.existsSync(out)) throw new Error(BORNAS_ERROR.RENDER("out.mp4"));
  return out;
};

export const renderBornasVideo = async (video: BornasVideo, log: Log, signal?: AbortSignal, channel?: { aspect?: BornasJob["channel"]["aspect"]; quality?: BornasJob["channel"]["quality"] }): Promise<void> => {
  const dir = video.jobDir!;
  log(BORNAS_LOG.RENDER);
  const spec = bornasOutputSize(channel?.aspect || "16:9", channel?.quality || "draft");
  const out = await renderDir(dir, log, signal, spec);
  log(BORNAS_LOG.RENDER_DONE(video.seconds || 0));
  const probe = await reupProbe(out);
  const loud = await reupFfmpeg(["-i", out, "-af", "volumedetect", "-vn", "-f", "null", "-"], { signal, keepLog: true }).catch(() => "");
  const mean = Number(loud.match(/mean_volume:\s*(-?[\d.]+)/)?.[1]);
  log(BORNAS_LOG.RENDER_PROBE(probe.width, probe.height, probe.duration, Number.isFinite(mean) ? mean : null), probe.width === spec.width && probe.height === spec.height && probe.hasAudio ? "info" : "warn");
  const outUrl = `${bornasUrl(out)}?v=${Date.now()}`;
  video.width = probe.width || spec.width;
  video.height = probe.height || spec.height;
  video.fps = spec.fps;
  video.outputFile = out;
  video.outputUrl = outUrl;
  video.previewUrl = outUrl;
  if (video.shortDir && fs.existsSync(path.join(video.shortDir, "index.html"))) {
    log(BORNAS_LOG.SHORT_RENDER);
    const shortSpec = bornasOutputSize("9:16", channel?.quality || "draft");
    video.shortFile = await renderDir(video.shortDir, log, signal, shortSpec);
    video.shortUrl = `${bornasUrl(video.shortFile)}?v=${Date.now()}`;
  }
};
