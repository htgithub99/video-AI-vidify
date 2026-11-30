import { stringifyJson } from "../../lib/jsonStringify.js";
import { MOTION_PRODUCTION as P } from "../../constants/jobPersistence.js";
import { MOTION_TEXT_UTF8, MOTION_TEMPLATE_TMP } from "../../constants/runtime/textValues.js";
import fs from "fs";
import { randomUUID } from "node:crypto";
import { RUNTIME_TEXT as RT_SHARED } from "../../constants/runtime/shared.js";

export const writeMotionJsonAtomic = (file: string, data: unknown): void => writeMotionTextAtomic(file, stringifyJson(data, null, 1));

export const writeMotionTextAtomic = (file: string, text: string): void => {
  const temporaryPath = MOTION_TEMPLATE_TMP(`${file}`, `${process.pid}${RT_SHARED.SYMBOL_3973E0}${randomUUID()}`);
  fs.writeFileSync(temporaryPath, text, MOTION_TEXT_UTF8);
  const wait = new Int32Array(new SharedArrayBuffer(4));
  for (let attempt = 0; ; attempt++) {
    try {
      fs.renameSync(temporaryPath, file);
      return;
    } catch (error) {
      if (!P.ATOMIC_RETRY_CODES.includes((error as NodeJS.ErrnoException).code || "") || attempt >= P.ATOMIC_RETRY_DELAYS.length) throw error;
      Atomics.wait(wait, 0, 0, P.ATOMIC_RETRY_DELAYS[attempt]);
    }
  }
};
