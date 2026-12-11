import { createHash } from "crypto";
import fs from "fs";
import path from "path";
import type { BrowserContext, Page } from "playwright";
import { chromium } from "playwright-extra";
import stealthPlugin from "puppeteer-extra-plugin-stealth";
import { FB_VIA_BROWSER, FB_VIA_ERRORS, FB_VIA_PARSER, FB_VIA_STORE } from "../../../../constants/facebookVia.js";
import { parseJson, stringifyJson } from "../../../../lib/jsonStringify.js";
import { findNativeChrome, startProxyRelay } from "../../../../server/services/nativeProxyBrowser.js";
import { facebookCookieStringToEntries } from "./facebookAccountParser.js";
import { decryptFacebookAccount, encryptFacebookAccount, facebookViaProfileDir, loadFacebookVias, saveFacebookVias, withFacebookViasLock, type StoredFacebookAccount, type StoredProxyConfig } from "./facebookViaStore.js";
chromium.use(stealthPlugin());
interface OpenSession {
  context: BrowserContext;
  closeRelay?: () => Promise<void>;
}
interface ViaProfileSessionMeta {
  uid: string;
  cookieDigest: string;
}
const openSessions = new Map<string, OpenSession>();
export function isFacebookViaSessionOpen(viaId: string): boolean {
  return openSessions.has(viaId);
}
const hashText = (value: string): string => (value ? createHash(FB_VIA_BROWSER.HASH_SHA256).update(value).digest(FB_VIA_BROWSER.HASH_HEX) : "");
const resolveChromeExecutable = (): string | undefined => {
  try {
    return findNativeChrome();
  } catch {
    return undefined;
  }
};
const readProfileMeta = async (profilePath: string): Promise<ViaProfileSessionMeta | null> => {
  try {
    const raw = await fs.promises.readFile(path.join(profilePath, FB_VIA_BROWSER.SESSION_META_FILE), FB_VIA_STORE.UTF8);
    return parseJson<ViaProfileSessionMeta>(raw);
  } catch {
    return null;
  }
};
const writeProfileMeta = async (profilePath: string, meta: ViaProfileSessionMeta): Promise<void> => {
  await fs.promises.mkdir(profilePath, { recursive: true });
  await fs.promises.writeFile(path.join(profilePath, FB_VIA_BROWSER.SESSION_META_FILE), stringifyJson(meta, null, 2), FB_VIA_STORE.UTF8);
};
const SYNC_COOKIE_SET = new Set<string>(FB_VIA_BROWSER.SYNC_COOKIE_NAMES);
async function syncLiveCookiesToStore(viaId: string, profilePath: string, context: BrowserContext): Promise<void> {
  try {
    const liveCookies = await context.cookies(FB_VIA_BROWSER.HOME_URL);
    const liveCUser = liveCookies.find((entry) => entry.name === FB_VIA_PARSER.COOKIE_C_USER)?.value || "";
    const liveXs = liveCookies.find((entry) => entry.name === FB_VIA_PARSER.COOKIE_XS)?.value || "";
    if (!liveCUser || !liveXs) return;
    const picked = liveCookies.filter((entry) => SYNC_COOKIE_SET.has(entry.name));
    const serialized = picked.map((entry) => `${entry.name}${FB_VIA_PARSER.EQUALS}${entry.value}`).join(FB_VIA_BROWSER.COOKIE_JOIN_SEP);
    if (!serialized) return;
    const digest = hashText(serialized);
    await writeProfileMeta(profilePath, { uid: liveCUser, cookieDigest: digest });
    await withFacebookViasLock(async () => {
      const vias = await loadFacebookVias();
      const target = vias.find((item) => item.id === viaId);
      if (!target) return;
      const decrypted = target.account ? await decryptFacebookAccount(target.account) : { uid: liveCUser, password: "", twoFactor: "", email: "", emailPassword: "", secondaryMail: "", backupCode: "", cookie: "", userAgent: "" };
      if (decrypted.cookie === serialized && decrypted.uid === liveCUser) return;
      target.account = await encryptFacebookAccount({ ...decrypted, uid: decrypted.uid || liveCUser, cookie: serialized });
      target.updatedAt = new Date().toISOString();
      await saveFacebookVias(vias);
    });
  } catch {
    return;
  }
}
async function applyPageOverrides(context: BrowserContext, page: Page, customUserAgent: string): Promise<void> {
  try {
    const session = await context.newCDPSession(page);
    try {
      const targetWindow = (await session.send(FB_VIA_BROWSER.CDP_GET_WINDOW)) as { windowId?: number };
      if (typeof targetWindow.windowId === typeof 0) {
        await session.send(FB_VIA_BROWSER.CDP_SET_BOUNDS, { windowId: targetWindow.windowId, bounds: { windowState: FB_VIA_BROWSER.WINDOW_MAXIMIZED } });
      }
      if (customUserAgent) {
        const chromeVerMatch = /Chrome\/((\d+)(?:\.\d+){0,3})/i.exec(customUserAgent);
        if (chromeVerMatch) {
          const fullVersion = chromeVerMatch[1];
          const majorVersion = chromeVerMatch[2];
          await session.send(FB_VIA_BROWSER.CDP_SET_UA_OVERRIDE, {
            userAgent: customUserAgent,
            platform: FB_VIA_BROWSER.UA_PLATFORM_WINDOWS,
            userAgentMetadata: {
              brands: [
                { brand: FB_VIA_BROWSER.UA_BRAND_CHROMIUM, version: majorVersion },
                { brand: FB_VIA_BROWSER.UA_BRAND_CHROME, version: majorVersion },
                { brand: FB_VIA_BROWSER.UA_BRAND_NOT_A, version: FB_VIA_BROWSER.UA_NOT_A_VER_MAJOR },
              ],
              fullVersionList: [
                { brand: FB_VIA_BROWSER.UA_BRAND_CHROMIUM, version: fullVersion },
                { brand: FB_VIA_BROWSER.UA_BRAND_CHROME, version: fullVersion },
                { brand: FB_VIA_BROWSER.UA_BRAND_NOT_A, version: FB_VIA_BROWSER.UA_NOT_A_VER_FULL },
              ],
              fullVersion,
              platform: FB_VIA_BROWSER.UA_PLATFORM_WINDOWS,
              platformVersion: FB_VIA_BROWSER.UA_PLATFORM_VER_WIN10,
              architecture: FB_VIA_BROWSER.UA_ARCH_X86,
              model: FB_VIA_STORE.UTF8.slice(0, 0),
              mobile: false,
              bitness: FB_VIA_BROWSER.UA_BITNESS_64,
            },
          });
        }
      }
    } finally {
      await session.detach().catch(() => undefined);
    }
  } catch {
    return;
  }
}
export async function openFacebookViaBrowser(viaId: string, account: StoredFacebookAccount, proxy: StoredProxyConfig | null): Promise<{ warning?: string }> {
  if (openSessions.has(viaId)) return {};
  const profilePath = facebookViaProfileDir(viaId);
  const cleanCookieRaw = (account.cookie || "").trim();
  const cleanUserAgent = (account.userAgent || "").trim();
  const cookies = cleanCookieRaw ? facebookCookieStringToEntries(cleanCookieRaw) : [];
  const cookieUid = cookies.find((entry) => entry.name === FB_VIA_PARSER.COOKIE_C_USER)?.value || "";
  const targetUid = cookieUid || (account.uid || "").trim();
  const cookieDigest = hashText(cleanCookieRaw);
  const prevMeta = await readProfileMeta(profilePath);
  const profileExists = await fs.promises
    .stat(profilePath)
    .then((stat) => stat.isDirectory())
    .catch(() => false);
  const shouldResetStaleProfile = profileExists && ((!prevMeta && Boolean(cookies.length)) || Boolean(prevMeta?.uid && targetUid && prevMeta.uid !== targetUid));
  if (shouldResetStaleProfile) {
    await fs.promises.rm(profilePath, { recursive: true, force: true }).catch(() => undefined);
  }
  await fs.promises.mkdir(profilePath, { recursive: true });
  let relayServer: string | undefined;
  let closeRelay: (() => Promise<void>) | undefined;
  if (proxy && proxy.server) {
    const relay = await startProxyRelay({ server: proxy.server, username: proxy.username || undefined, password: proxy.password || undefined });
    relayServer = relay.server;
    closeRelay = relay.close;
  }
  const executablePath = resolveChromeExecutable();
  let context: BrowserContext;
  try {
    context = await chromium.launchPersistentContext(profilePath, {
      headless: false,
      viewport: null,
      chromiumSandbox: process.platform !== FB_VIA_BROWSER.PLATFORM_LINUX,
      ...(executablePath ? { executablePath } : {}),
      ...(cleanUserAgent ? { userAgent: cleanUserAgent } : {}),
      ignoreDefaultArgs: [...FB_VIA_BROWSER.IGNORE_DEFAULT_ARGS],
      args: [...FB_VIA_BROWSER.LAUNCH_ARGS],
      ...(relayServer ? { proxy: { server: relayServer } } : {}),
    });
  } catch (error) {
    if (closeRelay) await closeRelay().catch(() => undefined);
    throw error;
  }
  openSessions.set(viaId, { context, closeRelay });
  context.once(FB_VIA_BROWSER.EVENT_CLOSE, () => {
    const session = openSessions.get(viaId);
    openSessions.delete(viaId);
    if (session?.closeRelay) void session.closeRelay().catch(() => undefined);
  });
  let warning: string | undefined;
  if (cleanCookieRaw) {
    if (cookies.length) {
      const existingFbCookies = await context.cookies(FB_VIA_BROWSER.HOME_URL).catch(() => []);
      const existingCUser = existingFbCookies.find((entry) => entry.name === FB_VIA_PARSER.COOKIE_C_USER)?.value || "";
      const existingXs = existingFbCookies.find((entry) => entry.name === FB_VIA_PARSER.COOKIE_XS)?.value || "";
      const cookieUpdated = prevMeta?.cookieDigest !== cookieDigest;
      const missingLiveSession = !existingCUser || !existingXs || Boolean(targetUid && existingCUser !== targetUid);
      if (cookieUpdated || missingLiveSession) {
        await context.clearCookies({ domain: /facebook\.com$/i }).catch(() => undefined);
        await context.addCookies(cookies);
      }
      await writeProfileMeta(profilePath, { uid: targetUid, cookieDigest }).catch(() => undefined);
    } else {
      warning = FB_VIA_ERRORS.INVALID_COOKIE_WARN;
    }
  } else {
    warning = FB_VIA_ERRORS.MISSING_COOKIE_WARN;
    if (targetUid) {
      await writeProfileMeta(profilePath, { uid: targetUid, cookieDigest: "" }).catch(() => undefined);
    }
  }
  const page = context.pages()[0] || (await context.newPage());
  const attachLiveSync = (targetPage: Page) => {
    targetPage.on(FB_VIA_BROWSER.EVENT_LOAD, () => {
      void syncLiveCookiesToStore(viaId, profilePath, context);
    });
  };
  await applyPageOverrides(context, page, cleanUserAgent);
  attachLiveSync(page);
  context.on(FB_VIA_BROWSER.EVENT_PAGE, (newPage) => {
    void applyPageOverrides(context, newPage, cleanUserAgent);
    attachLiveSync(newPage);
  });
  await page.goto(FB_VIA_BROWSER.HOME_URL, { waitUntil: FB_VIA_BROWSER.WAIT_DOM_LOADED }).catch(() => undefined);
  if (!warning && cookies.length) {
    const afterNavCookies = await context.cookies(FB_VIA_BROWSER.HOME_URL).catch(() => []);
    const activeCUser = afterNavCookies.find((entry) => entry.name === FB_VIA_PARSER.COOKIE_C_USER)?.value || "";
    const activeXs = afterNavCookies.find((entry) => entry.name === FB_VIA_PARSER.COOKIE_XS)?.value || "";
    if (!activeCUser || !activeXs) {
      warning = FB_VIA_ERRORS.EXPIRED_COOKIE_WARN;
    } else {
      await syncLiveCookiesToStore(viaId, profilePath, context);
    }
  }
  return warning ? { warning } : {};
}
export async function closeFacebookViaBrowser(viaId: string): Promise<void> {
  const session = openSessions.get(viaId);
  if (!session) return;
  await syncLiveCookiesToStore(viaId, facebookViaProfileDir(viaId), session.context);
  openSessions.delete(viaId);
  await session.context.close().catch(() => undefined);
  if (session.closeRelay) await session.closeRelay().catch(() => undefined);
}
export async function closeAllFacebookViaBrowsers(): Promise<void> {
  await Promise.all(Array.from(openSessions.keys()).map((id) => closeFacebookViaBrowser(id)));
}
