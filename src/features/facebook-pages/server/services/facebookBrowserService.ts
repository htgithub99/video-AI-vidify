import type { BrowserContext, Page } from "playwright";
import { chromium } from "playwright-extra";
import stealthPlugin from "puppeteer-extra-plugin-stealth";
import { FB_VIA_BROWSER, FB_VIA_ERRORS } from "../../../../constants/facebookVia.js";
import { startProxyRelay } from "../../../../server/services/nativeProxyBrowser.js";
import { facebookCookieStringToEntries } from "./facebookAccountParser.js";
import { facebookViaProfileDir, type StoredFacebookAccount, type StoredProxyConfig } from "./facebookViaStore.js";
chromium.use(stealthPlugin());
interface OpenSession {
  context: BrowserContext;
  closeRelay?: () => Promise<void>;
}
const openSessions = new Map<string, OpenSession>();
export function isFacebookViaSessionOpen(viaId: string): boolean {
  return openSessions.has(viaId);
}
async function maximizeBrowserWindow(context: BrowserContext, page: Page): Promise<void> {
  try {
    const session = await context.newCDPSession(page);
    try {
      const targetWindow = (await session.send(FB_VIA_BROWSER.CDP_GET_WINDOW)) as { windowId?: number };
      if (typeof targetWindow.windowId === "number") {
        await session.send(FB_VIA_BROWSER.CDP_SET_BOUNDS, { windowId: targetWindow.windowId, bounds: { windowState: FB_VIA_BROWSER.WINDOW_MAXIMIZED } });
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
  let relayServer: string | undefined;
  let closeRelay: (() => Promise<void>) | undefined;
  if (proxy && proxy.server) {
    const relay = await startProxyRelay({ server: proxy.server, username: proxy.username || undefined, password: proxy.password || undefined });
    relayServer = relay.server;
    closeRelay = relay.close;
  }
  let context: BrowserContext;
  try {
    context = await chromium.launchPersistentContext(profilePath, { headless: false, viewport: null, userAgent: account.userAgent || undefined, args: [...FB_VIA_BROWSER.LAUNCH_ARGS], ...(relayServer ? { proxy: { server: relayServer } } : {}) });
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
  if (account.cookie) {
    const cookies = facebookCookieStringToEntries(account.cookie);
    if (cookies.length) await context.addCookies(cookies);
    else warning = FB_VIA_ERRORS.INVALID_COOKIE_WARN;
  } else {
    warning = FB_VIA_ERRORS.MISSING_COOKIE_WARN;
  }
  const page = context.pages()[0] || (await context.newPage());
  await maximizeBrowserWindow(context, page);
  await page.goto(FB_VIA_BROWSER.HOME_URL, { waitUntil: FB_VIA_BROWSER.WAIT_DOM_LOADED }).catch(() => undefined);
  return warning ? { warning } : {};
}
export async function closeFacebookViaBrowser(viaId: string): Promise<void> {
  const session = openSessions.get(viaId);
  if (!session) return;
  openSessions.delete(viaId);
  await session.context.close().catch(() => undefined);
  if (session.closeRelay) await session.closeRelay().catch(() => undefined);
}
export async function closeAllFacebookViaBrowsers(): Promise<void> {
  await Promise.all(Array.from(openSessions.keys()).map((id) => closeFacebookViaBrowser(id)));
}
