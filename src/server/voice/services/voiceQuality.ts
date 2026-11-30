import { MOTION_VOICE_QUALITY as Q, MOTION_VOICE as C } from "../../../constants/voiceLibrary.js";
import { motionWavData } from "./voiceWav.js";

export const motionVoiceSignal = (wav: Buffer) => {
  const { start, length, availableBytes, channels, sampleRate } = motionWavData(wav);
  if (!length || length > availableBytes || length % 2 || channels !== 1 || sampleRate !== C.SAMPLE_RATE) throw new Error(Q.INVALID);
  const count = length / 2;
  const step = Math.max(1, Math.round(C.SAMPLE_RATE * Q.FRAME_SECONDS));
  const floor = Math.pow(10, Q.EDGE_DB / 20);
  let first = count,
    last = 0,
    active = 0,
    peak = 0,
    clipped = 0;
  for (let from = 0; from < count; from += step) {
    const to = Math.min(count, from + step);
    let energy = 0;
    for (let i = from; i < to; i++) {
      const value = Math.abs(wav.readInt16LE(start + i * 2) / 32768);
      energy += value * value;
      peak = Math.max(peak, value);
      if (value >= Q.PEAK_LIMIT) clipped++;
    }
    if (Math.sqrt(energy / (to - from)) >= floor) {
      first = Math.min(first, from);
      last = to;
      active += to - from;
    }
  }
  if (active / C.SAMPLE_RATE < Q.MIN_ACTIVE_SECONDS) throw new Error(Q.INVALID);
  return { duration: count / C.SAMPLE_RATE, leading: first / C.SAMPLE_RATE, trailing: (count - last) / C.SAMPLE_RATE, active: active / C.SAMPLE_RATE, peak, clipped };
};
