import fs from "fs";
import path from "path";
import { createHash } from "crypto";
import { getDataDirectory } from "../../../../server/utils/paths.js";
import { reupFfmpeg } from "../../../reup/server/services/reupFfmpeg.js";
import { reupMusicBed } from "../../../reup/server/services/reupMusicService.js";
import { probeMediaDurationSeconds } from "../../../video-export/server/services/videoExportFfmpegService.js";
import { REUP_MUSIC } from "../../../reup/constants/reupConfig.js";
import { BORNAS_LIMITS, BORNAS_MUSIC } from "../../constants/bornasConfig.js";
import { BORNAS_LOG } from "../../constants/bornasServerText.js";
import type { BornasJob, BornasTopic, BornasVideo } from "../../types/bornas.js";
import type { BornasPlan } from "./bornasShots.js";
type Log = (text: string, level?: "info" | "warn" | "error") => void;
export const bornasMusicDir = (topic?: BornasTopic): string => {
  const dir = path.join(getDataDirectory(), BORNAS_MUSIC.DIR, topic || "");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
};
const listTracks = (dir: string): string[] =>
  fs
    .readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((f) => REUP_MUSIC.EXT.test(f))
    .sort()
    .map((f) => path.join(dir, f));
export const bornasTracks = (topic: BornasTopic): string[] => {
  const own = listTracks(bornasMusicDir(topic));
  return own.length ? own : listTracks(bornasMusicDir(BORNAS_MUSIC.FALLBACK_TOPIC));
};
const pickTrack = (tracks: string[], seed: string): string => tracks[parseInt(createHash("sha1").update(seed).digest("hex").slice(0, 8), 16) % tracks.length];

const SFX_RATE = 24000;

interface SfxCue {
  t: number;
  kind: "stamp" | "flash" | "chapter" | "rew" | "comms" | "tick";
  dur?: number;
}

const collectBornasSfxCues = (plan: BornasPlan | undefined, totalDur: number): SfxCue[] => {
  if (!plan?.beats?.length) return [];
  const cues: SfxCue[] = [];
  const push = (t: number, kind: SfxCue["kind"], dur?: number) => {
    if (Number.isFinite(t) && t >= 0 && t < totalDur - 0.12) cues.push({ t, kind, dur });
  };
  plan.beats.forEach((b, idx) => {
    const nextT = plan.beats[idx + 1]?.t0 ?? totalDur;
    const bDur = Math.max(0.4, nextT - b.t0);
    if (b.kind === "chapter") push(b.t0 + 0.04, "chapter");
    if (b.kind === "rew") push(b.t0 + 0.02, "rew", Math.min(1.35, bDur * 0.85));
    if (b.kind === "comms") push(b.t0 + 0.04, "comms");
    if (b.kind === "tv") push(b.t0 + 0.16, "tick");
    if (b.flipT !== undefined) push(b.flipT, "tick");
    if (b.comic) {
      push(b.t0 + 0.08, "tick");
      push(b.t0 + 0.36, "tick");
      push(b.t0 + 0.7, "stamp");
    }
    if (b.flash !== undefined) push(b.flash, "flash");
    if (b.paper?.stamp) push(b.paper.stamp.t, "stamp");
    if (b.map?.stamp) push(b.t0 + 0.8, "stamp");
    if (b.board?.stamp) push(Math.min(nextT - 0.35, b.t0 + 0.85), "stamp");
    if (b.records?.cards?.length) {
      b.records.cards.forEach((cd, ci) => {
        const stUp = String(cd.status || "").toUpperCase();
        if (cd.stamp || /KIA|DEAD|DELETED|PURGED|EXECUTED|WANTED/.test(stUp)) {
          push(Math.max(b.t0 + ci * 0.14, cd.t || b.t0) + 0.36, "stamp");
        }
      });
    }
    if (b.memory) push(b.memory.t, "tick");
    if (b.ruler) push(b.ruler.t, "tick");
    if (b.poll) {
      [0.45, 0.95, 1.45].forEach((off) => push((b.poll!.t || b.t0) + off, "tick"));
    }
    if (b.endCard && !plan.isShort) {
      const baseT = (b.endCard.t || b.t0) - b.t0 <= 0.65 ? b.t0 : (b.endCard.t || b.t0);
      [0.55, 1.05, 1.55].forEach((off) => push(baseT + off, "tick"));
    }
  });
  return cues.sort((a, b) => a.t - b.t);
};

const writeBornasSfxWav = (outFile: string, cues: SfxCue[], totalDur: number): boolean => {
  if (!cues.length) return false;
  const totalSamples = Math.max(SFX_RATE, Math.ceil(totalDur * SFX_RATE));
  const pcm = new Float32Array(totalSamples);
  let rng = 2463534242;
  const noise = (): number => {
    rng ^= rng << 13;
    rng ^= rng >>> 17;
    rng ^= rng << 5;
    return ((rng >>> 0) / 2147483647) - 1;
  };
  const addSample = (idx: number, val: number) => {
    if (idx >= 0 && idx < totalSamples) pcm[idx] += val;
  };
  for (const cue of cues) {
    const i0 = Math.floor(cue.t * SFX_RATE);
    if (cue.kind === "stamp") {
      const len = Math.floor(0.16 * SFX_RATE);
      let phase = 0;
      for (let i = 0; i < len; i++) {
        const u = i / SFX_RATE;
        const f = 44 + 86 * Math.exp(-u * 34);
        phase += (2 * Math.PI * f) / SFX_RATE;
        const thud = Math.sin(phase) * Math.exp(-u * 22) * 0.36;
        const slap = noise() * Math.exp(-u * 68) * 0.22;
        addSample(i0 + i, thud + slap);
      }
    } else if (cue.kind === "flash") {
      const len = Math.floor(0.42 * SFX_RATE);
      let phase = 0;
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const u = i / SFX_RATE;
        const f = 30 + 95 * Math.exp(-u * 18);
        phase += (2 * Math.PI * f) / SFX_RATE;
        const rawN = noise();
        lp = lp * 0.72 + rawN * 0.28;
        const crack = rawN * Math.exp(-u * 48) * 0.42;
        const body = lp * Math.exp(-u * 12) * 0.28 + Math.sin(phase) * Math.exp(-u * 9.5) * 0.38;
        addSample(i0 + i, crack + body);
      }
    } else if (cue.kind === "chapter") {
      const len = Math.floor(1.05 * SFX_RATE);
      let p1 = 0;
      let p2 = 0;
      for (let i = 0; i < len; i++) {
        const u = i / SFX_RATE;
        const env = Math.min(1, u / 0.035) * Math.exp(-u * 3.4);
        const f = 36 + 38 * Math.exp(-u * 4.2);
        p1 += (2 * Math.PI * f) / SFX_RATE;
        p2 += (2 * Math.PI * f * 1.5) / SFX_RATE;
        addSample(i0 + i, (Math.sin(p1) * 0.28 + Math.sin(p2) * 0.09) * env);
      }
    } else if (cue.kind === "rew") {
      const dur = Math.max(0.45, cue.dur || 0.9);
      const len = Math.floor(dur * SFX_RATE);
      let phase = 0;
      for (let i = 0; i < len; i++) {
        const p = i / len;
        const env = Math.sin(Math.PI * p);
        const f = 260 + 620 * Math.sin(Math.PI * p) + 90 * Math.sin(p * 34);
        phase += (2 * Math.PI * f) / SFX_RATE;
        addSample(i0 + i, (Math.sin(phase) * 0.12 + noise() * 0.09) * env);
      }
    } else if (cue.kind === "comms") {
      const len = Math.floor(0.18 * SFX_RATE);
      for (let i = 0; i < len; i++) {
        const u = i / SFX_RATE;
        const f = u < 0.08 ? 980 : 1320;
        const localU = u < 0.08 ? u : u - 0.09;
        const env = localU >= 0 && localU < 0.075 ? Math.exp(-localU * 26) : 0;
        addSample(i0 + i, Math.sin(2 * Math.PI * f * u) * env * 0.16);
      }
    } else if (cue.kind === "tick") {
      const len = Math.floor(0.065 * SFX_RATE);
      for (let i = 0; i < len; i++) {
        const u = i / SFX_RATE;
        const click = (Math.sin(2 * Math.PI * 640 * u) * 0.14 + noise() * 0.11) * Math.exp(-u * 62);
        addSample(i0 + i, click);
      }
    }
  }
  const dataBytes = totalSamples * 2;
  const buf = Buffer.allocUnsafe(44 + dataBytes);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(SFX_RATE, 24);
  buf.writeUInt32LE(SFX_RATE * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataBytes, 40);
  for (let i = 0; i < totalSamples; i++) {
    const clamped = Math.tanh(pcm[i]);
    buf.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }
  fs.writeFileSync(outFile, buf);
  return true;
};

const climaxDropFilter = (plan: BornasPlan | undefined, totalDur: number): string => {
  if (!plan?.beats?.length || totalDur < 25) return "";
  const candidates = plan.beats.filter((b) => b.t0 >= totalDur * 0.42 && b.t0 <= totalDur - 3.0 && (b.silhouette || b.flash !== undefined));
  const climax =
    [...candidates].reverse().find((b) => b.silhouette && b.flash !== undefined) ||
    [...candidates].reverse().find((b) => !!b.silhouette) ||
    [...candidates].reverse().find((b) => b.flash !== undefined);
  if (!climax) return "";
  const center = climax.flash ?? climax.t0 + 0.55;
  const a = Math.max(0.5, +(center - 0.35).toFixed(3));
  const b = Math.min(totalDur - 0.8, +(center + 1.5).toFixed(3));
  if (b <= a + 0.3) return "";
  const a0 = Math.max(0, +(a - 0.25).toFixed(3));
  const b1 = Math.min(totalDur, +(b + 0.55).toFixed(3));
  return `,volume='if(between(t,${a},${b}),0.055,if(between(t,${a0},${a}),1-(t-${a0})/0.25*0.945,if(between(t,${b},${b1}),0.055+(t-${b})/0.55*0.945,1)))':eval=frame`;
};

export const mixBornasVoice = async (job: BornasJob, video: BornasVideo, voice: string, out: string, log: Log, signal?: AbortSignal, plan?: BornasPlan): Promise<void> => {
  const tracks = job.channel.music === "library" ? bornasTracks(job.channel.topic) : [];
  const totalDur = (video.seconds || (await probeMediaDurationSeconds(voice))) + BORNAS_LIMITS.END_HOLD;
  const useSfx = job.channel.sfxEnabled !== false && !!plan?.beats?.length;
  const sfxFile = path.join(path.dirname(out), "sfx_bed.wav");
  const hasSfx = useSfx && writeBornasSfxWav(sfxFile, collectBornasSfxCues(plan, totalDur), totalDur);
  try {
    if (!tracks.length) {
      if (job.channel.music === "library") log(BORNAS_LOG.MUSIC_NONE(bornasMusicDir(job.channel.topic)), "warn");
      if (hasSfx) {
        const graph = `[0:a]apad=whole_dur=${totalDur.toFixed(3)}[v];[1:a]aresample=${BORNAS_MUSIC.RATE},volume=-4dB[s];[v][s]amix=inputs=2:normalize=0,${BORNAS_MUSIC.LOUDNORM},atrim=0:${totalDur.toFixed(3)}[a]`;
        await reupFfmpeg(["-y", "-i", voice, "-i", sfxFile, "-filter_complex", graph, "-map", "[a]", "-ar", String(BORNAS_MUSIC.RATE), "-c:a", "pcm_s16le", out], { signal });
      } else {
        await reupFfmpeg(["-y", "-i", voice, "-af", `apad=whole_dur=${totalDur.toFixed(3)}`, "-ar", String(BORNAS_MUSIC.RATE), "-c:a", "pcm_s16le", out], { signal });
      }
      return;
    }
    const file = pickTrack(tracks, `${job.id}|${video.index}`);
    const bed = await reupMusicBed({ name: path.basename(file), file, preset: "A" }, totalDur, path.dirname(out), signal, BORNAS_MUSIC.BED_FILE);
    try {
      const dropExpr = useSfx ? climaxDropFilter(plan, totalDur) : "";
      if (hasSfx) {
        const graph = `[0:a]apad=whole_dur=${totalDur.toFixed(3)},asplit[v1][v2];[1:a]volume=${BORNAS_MUSIC.MUSIC_DB}dB${dropExpr}[m];[m][v1]sidechaincompress=${BORNAS_MUSIC.DUCK}[duck];[2:a]aresample=${BORNAS_MUSIC.RATE},volume=-4dB[sfx];[v2][duck][sfx]amix=inputs=3:normalize=0,${BORNAS_MUSIC.LOUDNORM},atrim=0:${totalDur.toFixed(3)}[a]`;
        await reupFfmpeg(["-y", "-i", voice, "-i", bed, "-i", sfxFile, "-filter_complex", graph, "-map", "[a]", "-ar", String(BORNAS_MUSIC.RATE), "-c:a", "pcm_s16le", out], { signal });
      } else {
        const graph = `[0:a]apad=whole_dur=${totalDur.toFixed(3)},asplit[v1][v2];[1:a]volume=${BORNAS_MUSIC.MUSIC_DB}dB${dropExpr}[m];[m][v1]sidechaincompress=${BORNAS_MUSIC.DUCK}[duck];[v2][duck]amix=inputs=2:normalize=0,${BORNAS_MUSIC.LOUDNORM},atrim=0:${totalDur.toFixed(3)}[a]`;
        await reupFfmpeg(["-y", "-i", voice, "-i", bed, "-filter_complex", graph, "-map", "[a]", "-ar", String(BORNAS_MUSIC.RATE), "-c:a", "pcm_s16le", out], { signal });
      }
    } finally {
      fs.rmSync(bed, { force: true });
    }
    log(BORNAS_LOG.MUSIC_MIXED(path.basename(file)));
  } finally {
    fs.rmSync(sfxFile, { force: true });
  }
};
