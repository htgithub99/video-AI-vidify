import { LOADING_CONFIG } from "../constants/loading.js";

const STARTUP_SAFETY_TIMEOUT_MS = 12000;
const STARTUP_IDLE_SETTLE_MS = 90;

let startupFinished = false;
const activeHolds = new Set<string>();
const waiters = new Set<() => void>();
let settleTimer: ReturnType<typeof setTimeout> | undefined;

const flushIfReady = () => {
  if (startupFinished || activeHolds.size > 0) return;
  clearTimeout(settleTimer);
  settleTimer = setTimeout(() => {
    if (startupFinished || activeHolds.size > 0) return;
    startupFinished = true;
    waiters.forEach((resolve) => resolve());
    waiters.clear();
  }, STARTUP_IDLE_SETTLE_MS);
};

// Returns true while the initial #app-loading splash element is still active.
export const isInitialAppLoadingActive = (): boolean => {
  if (startupFinished || typeof document === "undefined") return false;
  const loader = document.getElementById(LOADING_CONFIG.ELEMENT_ID);
  return Boolean(loader && !loader.classList.contains(LOADING_CONFIG.FADE_OUT_CLASS));
};

// Holds the initial #app-loading screen open until the matching releaseInitialAppLoading(key) call.
export const holdInitialAppLoading = (key: string): void => {
  if (startupFinished) return;
  clearTimeout(settleTimer);
  activeHolds.add(key);
};

// Releases a hold on the initial #app-loading screen.
export const releaseInitialAppLoading = (key: string): void => {
  if (startupFinished) return;
  activeHolds.delete(key);
  flushIfReady();
};

// Resolves once all active startup holds have been released (or after a safety timeout).
export const waitForInitialAppReady = (): Promise<void> => {
  if (startupFinished) return Promise.resolve();
  return new Promise<void>((resolve) => {
    const safetyTimer = setTimeout(() => {
      startupFinished = true;
      activeHolds.clear();
      waiters.forEach((fn) => fn());
      waiters.clear();
    }, STARTUP_SAFETY_TIMEOUT_MS);

    waiters.add(() => {
      clearTimeout(safetyTimer);
      resolve();
    });

    flushIfReady();
  });
};
