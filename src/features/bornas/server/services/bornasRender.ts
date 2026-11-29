import fs from "fs";
import path from "path";
import _ from "lodash";
import { reupFfmpeg, reupProbe } from "../../../reup/server/services/reupFfmpeg.js";
import { BORNAS_AI_CACHE, BORNAS_BUSTS, BORNAS_DIR, BORNAS_LIMITS, BORNAS_RENDER, BORNAS_REVIEW, BORNAS_SHORT, BORNAS_SHORT_TEXT, bornasOutputSize } from "../../constants/bornasConfig.js";
import { BORNAS_ARTIFACT, BORNAS_PROMPT } from "../../constants/bornasPrompts.js";
import { BORNAS_ERROR, BORNAS_LOG } from "../../constants/bornasServerText.js";
import type { BornasJob, BornasScript, BornasVideo } from "../../types/bornas.js";
import { bornasAiCached } from "./bornasAiCache.js";
import type { BornasPlan } from "./bornasShots.js";
import { bornasUrl } from "./bornasStore.js";
import { bornasVideoDir } from "./bornasVoice.js";
import { mixBornasVoice } from "./bornasMusic.js";
import { bornasKit, playwrightEnv, readJson, runKitNode, runKitPy, runTool, writeJson } from "./bornasTools.js";
type Log = (text: string, level?: "info" | "warn" | "error") => void;
const copyRuntime = (dir: string): void => {
  for (const name of BORNAS_RENDER.RUNTIME) {
    const from = bornasKit(name);
    if (!fs.existsSync(from)) throw new Error(BORNAS_ERROR.KIT(from));
    fs.cpSync(from, path.join(dir, name), { recursive: true });
  }
};
export const buildBornasVideo = async (job: BornasJob, video: BornasVideo, plan: BornasPlan, log: Log, signal?: AbortSignal): Promise<void> => {
  log(BORNAS_LOG.BUILD);
  const dir = bornasVideoDir(job, video, BORNAS_DIR.RENDER);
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
      ...(spec.vert ? { BORN_VERT: "1", BORN_ASPECT: job.channel.aspect } : {}),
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
  const ends = (video.words || []).map((w) => _.last(w)?.[1] ?? 0).filter((t) => t > 0);
  if (!ends.length || !video.jobDir) return;
  const cut = _.round(_.minBy(ends, (t) => Math.abs(t - BORNAS_SHORT.CUT))! + BORNAS_SHORT.CUT_PAD, 3);
  const counts = _.countBy(
    plan.beats
      .flatMap((b) => b.cast.map((c) => c.sprite))
      .filter((n) => n.includes(BORNAS_BUSTS.SUFFIX))
      .map((n) => n.split(BORNAS_BUSTS.SUFFIX)[0]),
  );
  const hero = _.maxBy(Object.keys(counts), (id) => counts[id]);
  const bust = hero && plan.sprites[`${hero}${BORNAS_BUSTS.SUFFIX}${BORNAS_SHORT.TALK}`] ? `${hero}${BORNAS_BUSTS.SUFFIX}${BORNAS_SHORT.TALK}` : Object.keys(plan.sprites).find((n) => plan.sprites[n].kind === "bust");
  const kept = plan.beats.filter((b) => b.t0 < cut - BORNAS_SHORT.BEAT_GAP && b.kind !== "chapter");
  if (!bust || !kept.length) return;
  const t = BORNAS_SHORT_TEXT[job.channel.language] || BORNAS_SHORT_TEXT.en;
  const last = _.findLast(kept, (b) => !!b.bg);
  const total = _.round(cut + BORNAS_SHORT.END_HOLD, 3);
  const short: BornasPlan = { ...plan, isShort: true, subtitles: job.channel.subtitles !== false, total, recapT: total, onsets: plan.onsets.filter((o) => o < cut), beats: [...kept, { t0: cut, kind: "bust", bg: last?.bg, cast: [{ sprite: bust, slot: "c", place: "ground", swap: [] }], subject: 0, frame: "wide", cam: "push", endCard: { text: t.END, sub: t.END_SUB, t: _.round(cut + BORNAS_SHORT.END_LEAD, 3) } }] };
  const dir = bornasVideoDir(job, video, BORNAS_DIR.SHORT);
  fs.mkdirSync(dir, { recursive: true });
  copyRuntime(dir);
  for (const f of fs.readdirSync(video.jobDir)) if (BORNAS_SHORT.BG_FILE.test(f)) fs.copyFileSync(path.join(video.jobDir, f), path.join(dir, f));
  await reupFfmpeg(["-y", "-i", path.join(video.jobDir, "voice.wav"), "-af", `atrim=0:${cut},afade=t=out:st=${Math.max(0, cut - BORNAS_SHORT.FADE)}:d=${BORNAS_SHORT.FADE},apad=whole_dur=${total}`, path.join(dir, "voice.wav")], { signal });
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
const snapShots = async (dir: string, snaps: string, log: Log, signal?: AbortSignal, env: Record<string, string | undefined> = playwrightEnv()): Promise<Frame[]> => {
  fs.mkdirSync(snaps, { recursive: true });
  for (const f of fs.readdirSync(snaps)) fs.rmSync(path.join(snaps, f), { force: true });
  const shots = readJson<ShotMeta[]>(path.join(dir, "shots.json"), []).filter((s) => (!s.kind || s.kind === "scene" || s.kind === "bust") && !s.silhouette && !s.endCard);
  const texts = readJson<{ id: string; t: number; end: number }[]>(path.join(dir, "texts.json"), []);
  const frames = shots.map((s) => {
    const ev = texts.find((e) => e.id === s.id);
    const t = ev ? Math.min(ev.t + BORNAS_REVIEW.TEXT_DELAY, ev.end - 0.05, s.t1 - 0.05) : (s.t0 + s.t1) / 2;
    return { id: s.id, t: _.round(t, 2), file: path.join(snaps, `t${_.round(t, 2).toFixed(2)}.jpg`), waist: s.waist, fg: s.fg };
  });
  for (const part of _.chunk(frames, BORNAS_REVIEW.SNAP_BATCH)) await runKitNode("snap.mjs", [dir, snaps, ...part.map((f) => f.t.toFixed(2))], env, signal).catch((error) => log(String((error as Error)?.message || error), "warn"));
  return frames.filter((f) => fs.existsSync(f.file));
};
const reviewSnaps = async (job: BornasJob, video: BornasVideo, frames: Frame[], snaps: string, dir: string, log: Log, signal?: AbortSignal): Promise<Record<string, string[]>> => {
  const heroes = (video.plan?.cast || []).map((c) => `${c.id}_`);
  const castOf = readJson<Record<string, string[]>>(path.join(dir, "cast.json"), {});
  if (!frames.length) return {};
  const said = readJson<{ words?: [number, number, string][][] }>(bornasVideoDir(job, video, "plan.json"), {}).words || [];
  const lineAt = (t: number): string => {
    const k = _.findLastIndex(said, (w) => (w[0]?.[0] ?? Infinity) <= t + 0.01);
    return k >= 0 ? said[k].map((w) => w[2]).join(" ") : "";
  };
  const manifest = path.join(snaps, "frames.json");
  writeJson(
    manifest,
    frames.map((f) => ({ file: f.file })),
  );
  const out = await runKitPy("annotate.py", ["frames", manifest, path.join(snaps, "review")], log, signal).catch(() => "");
  const sheets = (() => {
    try {
      return JSON.parse(_.last(out.trim().split(/\r?\n/)) || "[]") as { file: string; start: number; count: number }[];
    } catch {
      return [];
    }
  })();
  log(BORNAS_LOG.REVIEW(frames.length));
  const found: Record<string, string[]> = {};
  const notes: string[] = [];
  const cacheDir = bornasVideoDir(job, video, BORNAS_DIR.SHOTS);
  for (const batch of _.chunk(sheets, BORNAS_LIMITS.AI_IMAGES)) {
    const cast = _.flatMap(batch, (b) => _.range(b.start, b.start + b.count)).flatMap((n) => (castOf[frames[n - 1]?.id]?.length ? [{ n, names: castOf[frames[n - 1].id] }] : []));
    const prompt = BORNAS_PROMPT.SNAP_REVIEW(
      batch.map((b) => ({ start: b.start, count: b.count })),
      cast,
      _.flatMap(batch, (b) => _.range(b.start, b.start + b.count)).flatMap((n) => (frames[n - 1] && lineAt(frames[n - 1].t) ? [{ n, text: lineAt(frames[n - 1].t) }] : [])),
    );
    const res = await bornasAiCached<{ issues?: Record<string, unknown>[] } | undefined>({
      dir: cacheDir,
      prefix: BORNAS_AI_CACHE.REVIEW_PREFIX,
      ai: job.ai.visionAi,
      prompt,
      artifact: BORNAS_ARTIFACT.SNAP_REVIEW,
      log,
      signal,
      images: batch.map((b, i) => ({ name: `frames_${i + 1}.jpg`, mimeType: "image/jpeg", path: b.file })),
      ok: (r) => Array.isArray(r?.issues),
    }).catch(() => undefined);
    for (const it of res?.issues || []) {
      const f = frames[Number(it.n) - 1];
      if (!f) continue;
      let act = String(it.fix || "").trim();
      const prob = String(it.problem || "").toLowerCase();
      // Protect intentional waist-up and foreground-occluder shots from false "wide" / "drop" vision fixes.
      if ((f.waist || f.fg) && (act === "wide" || act === "apart" || act.startsWith("drop:"))) continue;
      // Never allow SNAP_REVIEW to delete the main text plate ("drop_text") or drop story characters when they overlap;
      // convert "drop_text" to "tag" (corner tag) and overlap-triggered "drop:<sprite>" to "apart" (spread characters apart).
      if (act === "drop_text") act = "tag";
      const [verb, name] = act.split(":");
      if (verb === "drop" && name) {
        const shotCast = castOf[f.id] || [];
        if (shotCast.length <= 2 || /overlap|close|touch|crowd/i.test(prob)) {
          act = "apart";
        }
      }
      const [v2, n2] = act.split(":");
      const ok = n2 ? BORNAS_REVIEW.TARGET_FIXES.includes(v2 as (typeof BORNAS_REVIEW.TARGET_FIXES)[number]) && (castOf[f.id] || []).includes(n2) && !(v2 === "drop" && heroes.some((h) => n2.startsWith(h))) : BORNAS_REVIEW.FIXES.includes(act as (typeof BORNAS_REVIEW.FIXES)[number]);
      if (!ok) continue;
      found[f.id] = _.uniq([...(found[f.id] || []), act]);
      notes.push(`${f.id}: ${String(it.problem || "").slice(0, 90)}`);
    }
  }
  log(notes.length ? BORNAS_LOG.REVIEW_FOUND(notes.length) : BORNAS_LOG.REVIEW_OK, notes.length ? "warn" : "info");
  for (const n of notes.slice(0, 10)) log(n, "warn");
  return found;
};
export const checkBornasVideo = async (job: BornasJob, video: BornasVideo, log: Log, signal?: AbortSignal): Promise<void> => {
  const dir = video.jobDir!;
  log(BORNAS_LOG.CHECK);
  const out = bornasVideoDir(job, video, "check");
  const spec = bornasOutputSize(job.channel.aspect, job.channel.quality);
  const envCheck = { ...playwrightEnv(), ...(spec.vert ? { BORN_VERT: "1", BORN_ASPECT: job.channel.aspect } : {}) };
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
        ...(spec.vert ? { BORN_VERT: "1", BORN_ASPECT: job.channel.aspect } : {}),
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
  const frames = await snapShots(dir, snaps, log, signal, envCheck);
  const found = await reviewSnaps(job, video, frames, snaps, dir, log, signal);
  if (Object.keys(found).length) {
    const before = _.cloneDeep(fix);
    for (const [id, acts] of Object.entries(found)) fix[id] = _.uniq([...(fix[id] || []), ...acts]);
    await rebuild().catch(async (error) => {
      if (signal?.aborted) throw error;
      log(BORNAS_LOG.REVIEW_FIX_FAILED(String((error as Error)?.message || error).slice(-200)), "warn");
      for (const id of Object.keys(fix)) delete fix[id];
      Object.assign(fix, before);
      await rebuild();
    });
    await snapShots(dir, snaps, log, signal, envCheck);
  }
  const win = process.platform === "win32";
  const lint = await runTool(win ? "npx.cmd" : "npx", ["-y", BORNAS_RENDER.HYPERFRAMES, "lint", "."], { cwd: dir, signal, shell: win }).catch((error) => String((error as Error)?.message || error));
  const lintErrors = Number(lint.match(/(\d+) error\(s\)/)?.[1] ?? 0);
  if (lintErrors) log(BORNAS_LOG.LINT_ERRORS(lintErrors), "warn");
  video.checkIssues = issues.length;
  if (issues.length) {
    log(BORNAS_LOG.CHECK_ISSUES(issues.length), "warn");
    for (const line of issues.slice(0, 8)) log(line, "warn");
  } else log(BORNAS_LOG.CHECK_OK);
  const list = fs
    .readdirSync(snaps)
    .filter((f) => f.endsWith(".jpg"))
    .sort((a, b) => parseFloat(a.slice(1)) - parseFloat(b.slice(1)));
  if (!list.length) return;
  const listFile = path.join(snaps, "list.txt");
  fs.writeFileSync(listFile, list.map((f) => `file '${path.join(snaps, f).replace(/\\/g, "/")}'`).join("\n"));
  const sheet = bornasVideoDir(job, video, "sheet.jpg");
  await reupFfmpeg(["-y", "-f", "concat", "-safe", "0", "-i", listFile, "-vf", `scale=640:-2,tile=3x${Math.ceil(list.length / 3)}`, "-frames:v", "1", "-q:v", "3", sheet], { signal });
  video.sheetUrl = `${bornasUrl(sheet)}?v=${Date.now()}`;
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
  const rawOut = opts?.width && opts?.height && ((opts.width !== 1920 && opts.width !== 1080) || (opts.height !== 1080 && opts.height !== 1920 && opts.height !== 1080 && opts.height !== 1350)) ? path.join(dir, "out_raw.mp4") : out;
  const targetName = path.basename(rawOut);
  const render = (extra: readonly string[]) => runTool(win ? "npx.cmd" : "npx", ["-y", BORNAS_RENDER.HYPERFRAMES, "render", ".", "-f", String(fps), "-w", "auto", ...encodeArgs, ...extra, "-o", targetName], { cwd: dir, signal, shell: win, env: { TEMP: tmp, TMP: tmp, TMPDIR: tmp }, onLine: (line) => (diskFull ||= BORNAS_RENDER.DISK_FULL.test(line)) });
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
  log(BORNAS_LOG.PREVIEW);
  const preview = path.join(dir, BORNAS_DIR.PREVIEW);
  if (spec.height <= BORNAS_RENDER.PREVIEW_HEIGHT || spec.width <= BORNAS_RENDER.PREVIEW_HEIGHT) {
    fs.copyFileSync(out, preview);
  } else {
    const scaleFilter = spec.vert ? `scale=${BORNAS_RENDER.PREVIEW_HEIGHT}:-2` : `scale=-2:${BORNAS_RENDER.PREVIEW_HEIGHT}`;
    await reupFfmpeg(["-y", "-i", out, "-vf", scaleFilter, "-c:v", "libx264", "-preset", "veryfast", "-crf", String(BORNAS_RENDER.PREVIEW_CRF), "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", preview], { signal });
  }
  video.width = probe.width || spec.width;
  video.height = probe.height || spec.height;
  video.fps = spec.fps;
  video.outputFile = out;
  video.outputUrl = `${bornasUrl(out)}?v=${Date.now()}`;
  video.previewUrl = `${bornasUrl(preview)}?v=${Date.now()}`;
  if (video.shortDir && fs.existsSync(path.join(video.shortDir, "index.html"))) {
    log(BORNAS_LOG.SHORT_RENDER);
    const shortSpec = bornasOutputSize("9:16", channel?.quality || "draft");
    video.shortFile = await renderDir(video.shortDir, log, signal, shortSpec);
    video.shortUrl = `${bornasUrl(video.shortFile)}?v=${Date.now()}`;
  }
};
