import { LOADING_CONFIG } from "../constants/loading.js";

let startupFinished = false;
const activeHolds = new Set<string>();
const waiters = new Set<() => void>();
let settleTimer: ReturnType<typeof setTimeout> | undefined;
let globalSafetyTimer: ReturnType<typeof setTimeout> | undefined;

const dismissDomSplashIfPresent = () => {
  if (typeof document === "undefined") return;
  const loader = document.getElementById(LOADING_CONFIG.ELEMENT_ID);
  if (!loader || loader.classList.contains(LOADING_CONFIG.FADE_OUT_CLASS)) return;
  loader.classList.add(LOADING_CONFIG.FADE_OUT_CLASS);
  setTimeout(() => loader.remove(), LOADING_CONFIG.REMOVE_DELAY_MS);
};

const completeStartup = (forceDismissDom = false) => {
  if (startupFinished) return;
  startupFinished = true;
  clearTimeout(settleTimer);
  clearTimeout(globalSafetyTimer);
  activeHolds.clear();
  if (forceDismissDom) dismissDomSplashIfPresent();
  waiters.forEach((resolve) => resolve());
  waiters.clear();
};

const ensureGlobalSafetyTimer = () => {
  if (startupFinished || globalSafetyTimer) return;
  globalSafetyTimer = setTimeout(() => {
    completeStartup(true);
  }, LOADING_CONFIG.STARTUP_SAFETY_TIMEOUT_MS);
};

const flushIfReady = () => {
  if (startupFinished || activeHolds.size > 0) return;
  clearTimeout(settleTimer);
  settleTimer = setTimeout(() => {
    if (startupFinished || activeHolds.size > 0) return;
    completeStartup(false);
  }, LOADING_CONFIG.STARTUP_IDLE_SETTLE_MS);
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
  ensureGlobalSafetyTimer();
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
  ensureGlobalSafetyTimer();
  return new Promise<void>((resolve) => {
    waiters.add(resolve);
    flushIfReady();
  });
};
