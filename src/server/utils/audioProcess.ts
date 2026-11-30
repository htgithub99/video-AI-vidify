import * as MR from "../../constants/runtime/textValues.js";
import { getFfmpegPath } from "../services/shortsPreprocessService.js";
import { spawn } from "child_process";
import { MOTION_SOUND_CONFIG as C } from "../../constants/audioProcess.js";

export const runMotionAudioProcess = (args: string[], signal?: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error(C.FAILED));
    const child = spawn(getFfmpegPath(), [MR.MOTION_TEXT_Y, MR.MOTION_TEXT_HIDE_BANNER, MR.MOTION_TEXT_LOGLEVEL, MR.MOTION_TEXT_ERROR, ...args], { windowsHide: true });
    let errors: string = C.EMPTY;
    const stop = () => child.kill(MR.MOTION_TEXT_SIGKILL),
      timer = setTimeout(stop, C.PROCESS_TIMEOUT);
    signal?.addEventListener(MR.MOTION_TEXT_ABORT, stop, { once: true });
    child.stderr.on(MR.MOTION_TEXT_DATA, (chunk) => {
      errors = (errors + String(chunk)).slice(-C.MAX_BUFFER);
    });
    const clear = () => {
      clearTimeout(timer);
      signal?.removeEventListener(MR.MOTION_TEXT_ABORT, stop);
    };
    child.on(MR.MOTION_TEXT_ERROR, (error) => {
      clear();
      reject(error);
    });
    child.on(MR.MOTION_TEXT_CLOSE, (code) => {
      clear();
      code === 0 && !signal?.aborted ? resolve() : reject(new Error(errors || C.FAILED));
    });
  });
