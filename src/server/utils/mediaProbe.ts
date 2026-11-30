import _ from "lodash";
import * as MR from "../../constants/runtime/textValues.js";
import { MOTION_TEXT_UTF8, MOTION_TEXT_I, MOTION_TEXT_HIDE_BANNER, MOTION_TEXT_MOTION_RENDER_ABORTED, MOTION_TEXT_CLOSE, MOTION_TEXT_ERROR, MOTION_TEXT_DATA, MOTION_TEXT_ABORT, MOTION_TEXT_SIGKILL } from "../../constants/runtime/textValues.js";
import { execFile, spawn } from "child_process";
import { MOTION_PATTERNS as MP } from "../../constants/textPatterns.js";
import { MOTION_LOUDNESS } from "../../constants/ffmpegLog.js";
import { getFfmpegPath } from "../services/shortsPreprocessService.js";

const ABORTED = MOTION_TEXT_MOTION_RENDER_ABORTED;

const runFfmpegCollect = (args: string[], signal?: AbortSignal, keep?: RegExp): Promise<{ code: number; stderr: string }> =>
  new Promise((resolve, reject) => {
    const child = spawn(getFfmpegPath(), args, { windowsHide: true });
    let stderr: string = MR.MOTION_TEXT_EMPTY;
    let partial: string = MR.MOTION_TEXT_EMPTY;
    const kept: string[] = [];
    const onAbort = () => {
      try {
        child.kill(MOTION_TEXT_SIGKILL);
      } catch {}
    };
    signal?.addEventListener(MOTION_TEXT_ABORT, onAbort, { once: true });
    child.stderr.on(MOTION_TEXT_DATA, (d: Buffer) => {
      const chunk = d.toString();
      stderr = MR.MOTION_TEMPLATE_SYMBOL_230(stderr, chunk).slice(-6000);
      if (!keep) return;
      const lines = (partial + chunk).split(MOTION_LOUDNESS.LINE_SPLIT);
      partial = lines.pop() || MR.MOTION_TEXT_EMPTY;
      kept.push(...lines.filter((line) => keep.test(line)));
    });
    child.on(MOTION_TEXT_ERROR, (e) => {
      signal?.removeEventListener(MOTION_TEXT_ABORT, onAbort);
      reject(e);
    });
    child.on(MOTION_TEXT_CLOSE, (code) => {
      signal?.removeEventListener(MOTION_TEXT_ABORT, onAbort);
      if (signal?.aborted) reject(new Error(ABORTED));
      else if (!keep) resolve({ code: code ?? 1, stderr });
      else resolve({ code: code ?? 1, stderr: [...kept, ...[partial].filter((line) => keep.test(line)), ...stderr.split(MOTION_LOUDNESS.LINE_SPLIT).filter((line) => !keep.test(line))].join(MOTION_LOUDNESS.LINE_JOIN) });
    });
  });

export const probeMediaDuration = async (file: string): Promise<number> => {
  const r = await runFfmpegCollect([MOTION_TEXT_HIDE_BANNER, MOTION_TEXT_I, file]);
  const m = r.stderr.match(MP.FFMPEG_DURATION);
  return m ? _.toNumber(m[1]) * 3600 + _.toNumber(m[2]) * 60 + _.toNumber(m[3]) : 0;
};

export const execFileText = (cmd: string, args: string[]): Promise<string> => new Promise((resolve, reject) => execFile(cmd, args, { windowsHide: true, encoding: MOTION_TEXT_UTF8 }, (err, stdout) => (err ? reject(err) : resolve(_.trim(stdout)))));
