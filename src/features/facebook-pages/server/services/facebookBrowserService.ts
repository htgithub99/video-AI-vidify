import { spawn, type ChildProcess } from "child_process";
import { createHash } from "crypto";
import fs from "fs";
import http from "http";
import net from "net";
import path from "path";
import { FB_VIA_BROWSER, FB_VIA_ERRORS, FB_VIA_PARSER, FB_VIA_STORE } from "../../../../constants/facebookVia.js";
import { delayAsync } from "../../../../lib/asyncUtils.js";
import { parseJson, stringifyJson } from "../../../../lib/jsonStringify.js";
import { findNativeChrome, startProxyRelay, stopNativeChrome } from "../../../../server/services/nativeProxyBrowser.js";
import { facebookCookieStringToEntries, type FacebookCookieEntry } from "./facebookAccountParser.js";
import { decryptFacebookAccount, encryptFacebookAccount, facebookViaProfileDir, loadFacebookVias, saveFacebookVias, withFacebookViasLock, type StoredFacebookAccount, type StoredProxyConfig } from "./facebookViaStore.js";
interface OpenSession {
  cdpPort: number;
  profilePath: string;
  child?: ChildProcess;
  closeBridge?: () => Promise<void>;
}
interface ViaProfileSessionMeta {
  engine?: string;
  uid: string;
  cookieDigest: string;
  cdpPort?: number;
}
interface CdpTabInfo {
  id: string;
  type?: string;
  title?: string;
  url?: string;
}
interface CdpCookieInfo {
  name: string;
  value: string;
}
type CdpSend = (method: string, params?: Record<string, unknown>, sessionId?: string | null) => Promise<Record<string, unknown>>;
const openSessions = new Map<string, OpenSession>();
const knownPorts = new Map<string, number>();
const SYNC_COOKIE_SET = new Set<string>(FB_VIA_BROWSER.SYNC_COOKIE_NAMES);
const hashText = (value: string): string => (value ? createHash(FB_VIA_BROWSER.HASH_SHA256).update(value).digest(FB_VIA_BROWSER.HASH_HEX) : "");
const hashSlot = (value: string): number => {
  const digest = createHash(FB_VIA_BROWSER.HASH_SHA256).update(value).digest();
  return digest.readUInt16BE(0);
};
function resolveBrowserExecutable(): string {
  const envChrome = process.env[FB_VIA_BROWSER.CHROME_ENV_KEY];
  if (envChrome && fs.existsSync(envChrome)) return envChrome;
  try {
    return findNativeChrome();
  } catch (error) {
    if (process.platform === FB_VIA_BROWSER.PLATFORM_WIN32) {
      const edge = [FB_VIA_BROWSER.EDGE_X86_PATH, FB_VIA_BROWSER.EDGE_X64_PATH].find((candidate) => fs.existsSync(candidate));
      if (edge) return edge;
    }
    throw error;
  }
}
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
async function applyNativeChromeProfileLabel(userDataDir: string, viaId: string, labelText: string): Promise<void> {
  const cleanLabel = labelText.trim();
  if (!cleanLabel) return;
  try {
    const defaultDir = path.join(userDataDir, FB_VIA_BROWSER.DEFAULT_DIR);
    await fs.promises.mkdir(defaultDir, { recursive: true });
    const prefPath = path.join(defaultDir, FB_VIA_BROWSER.PREFERENCES_FILE);
    const existingRaw = await fs.promises.readFile(prefPath, FB_VIA_STORE.UTF8).catch(() => "");
    const prefs = (existingRaw ? parseJson<Record<string, unknown>>(existingRaw) : null) || {};
    const profileObj = (prefs.profile && typeof prefs.profile === typeof prefs ? (prefs.profile as Record<string, unknown>) : {}) as Record<string, unknown>;
    profileObj.name = cleanLabel;
    profileObj.avatar_index = (hashSlot(viaId) % 26) + 1;
    prefs.profile = profileObj;
    await fs.promises.writeFile(prefPath, stringifyJson(prefs), FB_VIA_STORE.UTF8);
    const localStatePath = path.join(userDataDir, FB_VIA_BROWSER.LOCAL_STATE_FILE);
    const lsRaw = await fs.promises.readFile(localStatePath, FB_VIA_STORE.UTF8).catch(() => "");
    if (lsRaw) {
      const ls = parseJson<Record<string, unknown>>(lsRaw);
      if (ls) {
        const lsProfile = (ls.profile && typeof ls.profile === typeof ls ? (ls.profile as Record<string, unknown>) : {}) as Record<string, unknown>;
        const infoCache = (lsProfile.info_cache && typeof lsProfile.info_cache === typeof ls ? (lsProfile.info_cache as Record<string, unknown>) : {}) as Record<string, unknown>;
        const defEntry = (infoCache.Default && typeof infoCache.Default === typeof ls ? (infoCache.Default as Record<string, unknown>) : {}) as Record<string, unknown>;
        defEntry.name = cleanLabel;
        defEntry.is_using_default_name = false;
        infoCache.Default = defEntry;
        lsProfile.info_cache = infoCache;
        ls.profile = lsProfile;
        await fs.promises.writeFile(localStatePath, stringifyJson(ls), FB_VIA_STORE.UTF8);
      }
    }
  } catch {
    return;
  }
}
async function probeCdpPort(port: number): Promise<{ running: boolean; tabs: CdpTabInfo[]; fbTab: CdpTabInfo | null }> {
  if (!port || port <= 0) return { running: false, tabs: [], fbTab: null };
  try {
    const response = await fetch(FB_VIA_BROWSER.cdpListUrl(port), { signal: AbortSignal.timeout(FB_VIA_BROWSER.CDP_PROBE_TIMEOUT_MS) });
    if (!response.ok) return { running: false, tabs: [], fbTab: null };
    const list = (await response.json()) as CdpTabInfo[];
    const pages = (Array.isArray(list) ? list : []).filter((item) => item.type === FB_VIA_BROWSER.TARGET_TYPE_PAGE && !String(item.url || "").startsWith(FB_VIA_BROWSER.OMNIBOX_PREFIX));
    const fbTab = pages.find((item) => /facebook\.com/i.test(String(item.url || ""))) || null;
    return { running: true, tabs: pages, fbTab };
  } catch {
    return { running: false, tabs: [], fbTab: null };
  }
}
function checkFreeTcpPort(candidatePort: number): Promise<number | null> {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.once(FB_VIA_BROWSER.HTTP_EVENT_ERROR, () => resolve(null));
    tester.listen(candidatePort, FB_VIA_BROWSER.HOST_LOOPBACK, () => {
      const address = tester.address() as net.AddressInfo | null;
      const boundPort = address?.port ?? null;
      tester.close(() => resolve(boundPort));
    });
  });
}
async function allocateCdpPort(viaId: string, preferredPort?: number): Promise<number> {
  const reservedPorts = new Set<number>(Array.from(openSessions.values()).map((item) => item.cdpPort));
  if (preferredPort && !reservedPorts.has(preferredPort)) {
    const freePreferred = await checkFreeTcpPort(preferredPort);
    if (freePreferred) return freePreferred;
  }
  const deterministic = FB_VIA_BROWSER.CDP_BASE_PORT + (hashSlot(viaId) % FB_VIA_BROWSER.CDP_PORT_SPAN);
  if (!reservedPorts.has(deterministic)) {
    const freeDeterministic = await checkFreeTcpPort(deterministic);
    if (freeDeterministic) return freeDeterministic;
  }
  const ephemeral = await checkFreeTcpPort(0);
  return ephemeral || deterministic;
}
async function startProxyBridgeForVia(proxy: StoredProxyConfig): Promise<{ proxyArg: string; closeBridge?: () => Promise<void> }> {
  const upstream = new URL(proxy.server);
  if (!proxy.username && !proxy.password) {
    return { proxyArg: FB_VIA_BROWSER.argProxyServer(proxy.server) };
  }
  if (upstream.protocol.toLowerCase().startsWith(FB_VIA_BROWSER.SOCKS_PREFIX)) {
    const relay = await startProxyRelay({ server: proxy.server, username: proxy.username || undefined, password: proxy.password || undefined });
    return { proxyArg: FB_VIA_BROWSER.argProxyServer(relay.server), closeBridge: relay.close };
  }
  const upstreamPort = Number(upstream.port) || 80;
  const upstreamHost = upstream.hostname;
  const authToken = Buffer.from(`${proxy.username}${FB_VIA_PARSER.COLON}${proxy.password}`).toString(FB_VIA_STORE.BASE64);
  const authHeader = FB_VIA_BROWSER.basicAuth(authToken);
  const server = http.createServer((clientReq, clientRes) => {
    const headers = { ...clientReq.headers, [FB_VIA_BROWSER.PROXY_AUTH_HEADER]: authHeader };
    const proxyReq = http.request({ host: upstreamHost, port: upstreamPort, method: clientReq.method, path: clientReq.url, headers }, (proxyRes) => {
      clientRes.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
      proxyRes.pipe(clientRes, { end: true });
    });
    proxyReq.on(FB_VIA_BROWSER.HTTP_EVENT_ERROR, () => {
      try {
        clientRes.writeHead(502);
        clientRes.end();
      } catch {}
    });
    clientReq.pipe(proxyReq, { end: true });
  });
  server.on(FB_VIA_BROWSER.HTTP_EVENT_CONNECT, (req, clientSocket, head) => {
    const target = req.url || "";
    const upstreamSocket = net.connect(upstreamPort, upstreamHost, () => {
      upstreamSocket.write(FB_VIA_BROWSER.connectRequest(target, authHeader));
    });
    let buffer: Buffer = Buffer.alloc(0);
    const onHandshake = (chunk: Buffer) => {
      buffer = Buffer.concat([buffer, chunk]);
      const headerEnd = buffer.indexOf(FB_VIA_BROWSER.HEADER_END_SEQ);
      if (headerEnd === -1) return;
      upstreamSocket.removeListener(FB_VIA_BROWSER.HTTP_EVENT_DATA, onHandshake);
      const headerText = buffer.subarray(0, headerEnd).toString(FB_VIA_STORE.UTF8);
      const remainder = buffer.subarray(headerEnd + FB_VIA_BROWSER.HEADER_END_SEQ.length);
      if (/^HTTP\/\d\.\d\s+200/i.test(headerText)) {
        clientSocket.write(FB_VIA_BROWSER.HTTP_200_ESTABLISHED);
        if (head && head.length) upstreamSocket.write(head);
        if (remainder.length) clientSocket.write(remainder);
        upstreamSocket.pipe(clientSocket);
        clientSocket.pipe(upstreamSocket);
      } else {
        clientSocket.end(FB_VIA_BROWSER.HTTP_502_AUTH_FAILED);
        upstreamSocket.destroy();
      }
    };
    upstreamSocket.on(FB_VIA_BROWSER.HTTP_EVENT_DATA, onHandshake);
    upstreamSocket.on(FB_VIA_BROWSER.HTTP_EVENT_ERROR, () => {
      try {
        clientSocket.end(FB_VIA_BROWSER.HTTP_502_BAD_GATEWAY);
      } catch {}
    });
    clientSocket.on(FB_VIA_BROWSER.HTTP_EVENT_ERROR, () => upstreamSocket.destroy());
  });
  await new Promise<void>((resolve, reject) => {
    server.once(FB_VIA_BROWSER.HTTP_EVENT_ERROR, reject);
    server.listen(0, FB_VIA_BROWSER.HOST_LOOPBACK, () => resolve());
  });
  const bound = server.address() as net.AddressInfo | null;
  const localPort = bound?.port ?? 0;
  return {
    proxyArg: FB_VIA_BROWSER.argProxyServer(FB_VIA_BROWSER.localHttpProxy(localPort)),
    closeBridge: () =>
      new Promise<void>((resolve) => {
        try {
          server.close(() => resolve());
        } catch {
          resolve();
        }
      }),
  };
}
async function cdpCallOnPort<T>(port: number, task: (send: CdpSend) => Promise<T>): Promise<T> {
  const versionInfo = (await fetch(FB_VIA_BROWSER.cdpVersionUrl(port), { signal: AbortSignal.timeout(FB_VIA_BROWSER.CDP_VERSION_TIMEOUT_MS) }).then((res) => res.json())) as { webSocketDebuggerUrl?: string };
  const wsUrl = String(versionInfo.webSocketDebuggerUrl || "").replace(FB_VIA_BROWSER.HOST_LOCALHOST, FB_VIA_BROWSER.HOST_LOOPBACK);
  const ws = new WebSocket(wsUrl);
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(FB_VIA_ERRORS.OPEN_CHROME_FAILED)), FB_VIA_BROWSER.CDP_WS_OPEN_TIMEOUT_MS);
    ws.addEventListener(
      FB_VIA_BROWSER.WS_EVENT_OPEN,
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
    ws.addEventListener(
      FB_VIA_BROWSER.WS_EVENT_ERROR,
      () => {
        clearTimeout(timer);
        reject(new Error(FB_VIA_ERRORS.OPEN_CHROME_FAILED));
      },
      { once: true },
    );
  });
  let sequence = 0;
  const send: CdpSend = (method, params = {}, sessionId = null) =>
    new Promise((resolve) => {
      const commandId = ++sequence;
      const timer = setTimeout(() => {
        ws.removeEventListener(FB_VIA_BROWSER.WS_EVENT_MESSAGE, handleMessage);
        resolve({});
      }, FB_VIA_BROWSER.CDP_CMD_TIMEOUT_MS);
      const handleMessage = (event: MessageEvent) => {
        const parsed = parseJson<{ id?: number; result?: Record<string, unknown> }>(String(event.data || ""));
        if (parsed && parsed.id === commandId) {
          clearTimeout(timer);
          ws.removeEventListener(FB_VIA_BROWSER.WS_EVENT_MESSAGE, handleMessage);
          resolve(parsed.result || {});
        }
      };
      ws.addEventListener(FB_VIA_BROWSER.WS_EVENT_MESSAGE, handleMessage);
      ws.send(stringifyJson(sessionId ? { id: commandId, sessionId, method, params } : { id: commandId, method, params }));
    });
  try {
    return await task(send);
  } finally {
    try {
      ws.close();
    } catch {}
  }
}
async function maximizeTargetWindow(send: CdpSend, targetId: string): Promise<void> {
  const winInfo = (await send(FB_VIA_BROWSER.CDP_GET_WINDOW, { targetId })) as { windowId?: number };
  if (typeof winInfo.windowId === typeof 0) {
    await send(FB_VIA_BROWSER.CDP_SET_BOUNDS, { windowId: winInfo.windowId, bounds: { windowState: FB_VIA_BROWSER.WINDOW_MAXIMIZED } });
  }
}
async function readCookiesFromPort(cdpPort: number): Promise<CdpCookieInfo[]> {
  try {
    return await cdpCallOnPort(cdpPort, async (send) => {
      const probe = await probeCdpPort(cdpPort);
      const tab = probe.fbTab || probe.tabs[0];
      if (!tab) return [];
      const attached = (await send(FB_VIA_BROWSER.CDP_TARGET_ATTACH, { targetId: tab.id, flatten: true })) as { sessionId?: string };
      const sessionId = attached.sessionId || null;
      const result = (await send(FB_VIA_BROWSER.CDP_NET_GET_COOKIES, { urls: [...FB_VIA_BROWSER.FB_COOKIE_URLS] }, sessionId)) as { cookies?: CdpCookieInfo[] };
      return Array.isArray(result.cookies) ? result.cookies : [];
    });
  } catch {
    return [];
  }
}
async function injectCookiesAndNavigate(cdpPort: number, cookies: FacebookCookieEntry[], clearFirst: boolean): Promise<void> {
  await cdpCallOnPort(cdpPort, async (send) => {
    const probe = await probeCdpPort(cdpPort);
    const existingTab = probe.fbTab || probe.tabs[0];
    const targetId = existingTab ? existingTab.id : String(((await send(FB_VIA_BROWSER.CDP_TARGET_CREATE, { url: FB_VIA_BROWSER.BLANK_URL })) as { targetId?: string }).targetId || "");
    if (!targetId) return;
    await maximizeTargetWindow(send, targetId);
    const attached = (await send(FB_VIA_BROWSER.CDP_TARGET_ATTACH, { targetId, flatten: true })) as { sessionId?: string };
    const sessionId = attached.sessionId || null;
    if (clearFirst) {
      await send(FB_VIA_BROWSER.CDP_NET_CLEAR_COOKIES, {}, sessionId);
    }
    for (const cookie of cookies) {
      await send(FB_VIA_BROWSER.CDP_NET_SET_COOKIE, { name: cookie.name, value: cookie.value, domain: cookie.domain, path: cookie.path, expires: cookie.expires, secure: cookie.secure, httpOnly: cookie.httpOnly, sameSite: cookie.sameSite }, sessionId);
    }
    await send(FB_VIA_BROWSER.CDP_PAGE_NAVIGATE, { url: FB_VIA_BROWSER.HOME_URL }, sessionId);
  });
}
async function persistCookiesFromPortToStore(viaId: string, profilePath: string, cdpPort: number): Promise<void> {
  try {
    const liveCookies = await readCookiesFromPort(cdpPort);
    const liveCUser = liveCookies.find((entry) => entry.name === FB_VIA_PARSER.COOKIE_C_USER)?.value || "";
    const liveXs = liveCookies.find((entry) => entry.name === FB_VIA_PARSER.COOKIE_XS)?.value || "";
    if (!liveCUser || !liveXs) return;
    const picked = liveCookies.filter((entry) => SYNC_COOKIE_SET.has(entry.name));
    const serialized = picked.map((entry) => `${entry.name}${FB_VIA_PARSER.EQUALS}${entry.value}`).join(FB_VIA_BROWSER.COOKIE_JOIN_SEP);
    if (!serialized) return;
    const digest = hashText(serialized);
    await writeProfileMeta(profilePath, { engine: FB_VIA_BROWSER.ENGINE_VERSION, uid: liveCUser, cookieDigest: digest, cdpPort });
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
export function isFacebookViaSessionOpen(viaId: string): boolean {
  return openSessions.has(viaId);
}
export async function checkFacebookViaSessionOpen(viaId: string): Promise<boolean> {
  const existing = openSessions.get(viaId);
  if (existing) {
    const probe = await probeCdpPort(existing.cdpPort);
    if (probe.running) return true;
    openSessions.delete(viaId);
    if (existing.closeBridge) await existing.closeBridge().catch(() => undefined);
    return false;
  }
  const profilePath = facebookViaProfileDir(viaId);
  let candidatePort = knownPorts.get(viaId);
  if (candidatePort === undefined) {
    const meta = await readProfileMeta(profilePath);
    candidatePort = meta?.cdpPort || 0;
    knownPorts.set(viaId, candidatePort);
  }
  if (!candidatePort) return false;
  const probe = await probeCdpPort(candidatePort);
  if (!probe.running) return false;
  openSessions.set(viaId, { cdpPort: candidatePort, profilePath });
  return true;
}
export async function openFacebookViaBrowser(viaId: string, account: StoredFacebookAccount, proxy: StoredProxyConfig | null, viaLabel = ""): Promise<{ warning?: string }> {
  if (await checkFacebookViaSessionOpen(viaId)) return {};
  const profilePath = facebookViaProfileDir(viaId);
  const cleanCookieRaw = (account.cookie || "").trim();
  const cookies = cleanCookieRaw ? facebookCookieStringToEntries(cleanCookieRaw) : [];
  const cookieUid = cookies.find((entry) => entry.name === FB_VIA_PARSER.COOKIE_C_USER)?.value || "";
  const targetUid = cookieUid || (account.uid || "").trim();
  const cookieDigest = hashText(cleanCookieRaw);
  const prevMeta = await readProfileMeta(profilePath);
  const profileExists = await fs.promises
    .stat(profilePath)
    .then((stat) => stat.isDirectory())
    .catch(() => false);
  const isLegacyEngine = profileExists && prevMeta?.engine !== FB_VIA_BROWSER.ENGINE_VERSION;
  const isDifferentUid = profileExists && Boolean(prevMeta?.uid && targetUid && prevMeta.uid !== targetUid);
  if (isLegacyEngine || isDifferentUid) {
    await fs.promises.rm(profilePath, { recursive: true, force: true }).catch(() => undefined);
  }
  await fs.promises.mkdir(profilePath, { recursive: true });
  await applyNativeChromeProfileLabel(profilePath, viaId, viaLabel || targetUid);
  const cookieDbPath = path.join(profilePath, FB_VIA_BROWSER.DEFAULT_DIR, FB_VIA_BROWSER.NETWORK_DIR, FB_VIA_BROWSER.COOKIES_DB_FILE);
  const hasSavedCookieDb = await fs.promises
    .stat(cookieDbPath)
    .then((stat) => stat.size > FB_VIA_BROWSER.MIN_SAVED_COOKIE_DB_BYTES)
    .catch(() => false);
  const cdpPort = await allocateCdpPort(viaId, !isLegacyEngine && !isDifferentUid ? prevMeta?.cdpPort : undefined);
  knownPorts.set(viaId, cdpPort);
  let proxyArg = "";
  let closeBridge: (() => Promise<void>) | undefined;
  if (proxy && proxy.server) {
    const bridge = await startProxyBridgeForVia(proxy);
    proxyArg = bridge.proxyArg;
    closeBridge = bridge.closeBridge;
  }
  const cookieUpdated = Boolean(cookies.length && (prevMeta?.engine !== FB_VIA_BROWSER.ENGINE_VERSION || prevMeta?.cookieDigest !== cookieDigest));
  const needsPreAuthBlankStart = Boolean(cookies.length && (!hasSavedCookieDb || cookieUpdated));
  const executablePath = resolveBrowserExecutable();
  const launchArgs = [FB_VIA_BROWSER.argUserDataDir(profilePath), FB_VIA_BROWSER.argDebugPort(cdpPort), FB_VIA_BROWSER.argDebugAddr(FB_VIA_BROWSER.HOST_LOOPBACK), ...FB_VIA_BROWSER.NATIVE_FLAGS, ...(proxyArg ? [proxyArg] : []), needsPreAuthBlankStart ? FB_VIA_BROWSER.BLANK_URL : FB_VIA_BROWSER.HOME_URL];
  let child: ChildProcess;
  try {
    child = spawn(executablePath, launchArgs, { detached: true, stdio: FB_VIA_BROWSER.STDIO_IGNORE, windowsHide: false });
    child.unref();
  } catch (error) {
    if (closeBridge) await closeBridge().catch(() => undefined);
    throw error;
  }
  let readyProbe = { running: false, tabs: [] as CdpTabInfo[], fbTab: null as CdpTabInfo | null };
  for (let attempt = 0; attempt < FB_VIA_BROWSER.CDP_BOOT_MAX_POLLS; attempt++) {
    await delayAsync(FB_VIA_BROWSER.CDP_BOOT_POLL_MS);
    readyProbe = await probeCdpPort(cdpPort);
    if (readyProbe.running) break;
  }
  if (!readyProbe.running) {
    await stopNativeChrome(child).catch(() => undefined);
    if (closeBridge) await closeBridge().catch(() => undefined);
    throw new Error(FB_VIA_ERRORS.OPEN_CHROME_FAILED);
  }
  openSessions.set(viaId, { cdpPort, profilePath, child, closeBridge });
  child.once(FB_VIA_BROWSER.HTTP_EVENT_ERROR, () => undefined);
  let warning: string | undefined;
  if (!cleanCookieRaw) {
    if (!hasSavedCookieDb) warning = FB_VIA_ERRORS.MISSING_COOKIE_WARN;
    await writeProfileMeta(profilePath, { engine: FB_VIA_BROWSER.ENGINE_VERSION, uid: targetUid, cookieDigest: "", cdpPort }).catch(() => undefined);
    const activeTab = readyProbe.fbTab || readyProbe.tabs[0];
    if (activeTab) {
      await cdpCallOnPort(cdpPort, (send) => maximizeTargetWindow(send, activeTab.id)).catch(() => undefined);
    }
    return warning ? { warning } : {};
  }
  if (!cookies.length) {
    await writeProfileMeta(profilePath, { engine: FB_VIA_BROWSER.ENGINE_VERSION, uid: targetUid, cookieDigest: "", cdpPort }).catch(() => undefined);
    return { warning: FB_VIA_ERRORS.INVALID_COOKIE_WARN };
  }
  const currentFbCookies = hasSavedCookieDb && !needsPreAuthBlankStart ? await readCookiesFromPort(cdpPort) : [];
  const currentCUser = currentFbCookies.find((entry) => entry.name === FB_VIA_PARSER.COOKIE_C_USER)?.value || "";
  const currentXs = currentFbCookies.find((entry) => entry.name === FB_VIA_PARSER.COOKIE_XS)?.value || "";
  const hasLiveMatchingSession = Boolean(currentCUser && currentXs && (!targetUid || currentCUser === targetUid));
  if (!hasLiveMatchingSession || cookieUpdated) {
    await injectCookiesAndNavigate(cdpPort, cookies, Boolean(hasSavedCookieDb && cookieUpdated));
    await delayAsync(FB_VIA_BROWSER.CDP_COOKIE_SETTLE_MS);
    const afterInjectCookies = await readCookiesFromPort(cdpPort);
    const activeCUser = afterInjectCookies.find((entry) => entry.name === FB_VIA_PARSER.COOKIE_C_USER)?.value || "";
    const activeXs = afterInjectCookies.find((entry) => entry.name === FB_VIA_PARSER.COOKIE_XS)?.value || "";
    if (!activeCUser || !activeXs) {
      warning = FB_VIA_ERRORS.EXPIRED_COOKIE_WARN;
      await writeProfileMeta(profilePath, { engine: FB_VIA_BROWSER.ENGINE_VERSION, uid: targetUid, cookieDigest, cdpPort }).catch(() => undefined);
    } else {
      await writeProfileMeta(profilePath, { engine: FB_VIA_BROWSER.ENGINE_VERSION, uid: activeCUser, cookieDigest, cdpPort }).catch(() => undefined);
      await persistCookiesFromPortToStore(viaId, profilePath, cdpPort);
    }
  } else {
    const activeTab = readyProbe.fbTab || readyProbe.tabs[0];
    if (activeTab) {
      await cdpCallOnPort(cdpPort, (send) => maximizeTargetWindow(send, activeTab.id)).catch(() => undefined);
    }
  }
  return warning ? { warning } : {};
}
export async function closeFacebookViaBrowser(viaId: string): Promise<void> {
  await checkFacebookViaSessionOpen(viaId);
  const session = openSessions.get(viaId);
  if (!session) return;
  openSessions.delete(viaId);
  const probe = await probeCdpPort(session.cdpPort);
  if (probe.running) {
    await persistCookiesFromPortToStore(viaId, session.profilePath, session.cdpPort);
    await cdpCallOnPort(session.cdpPort, async (send) => {
      await send(FB_VIA_BROWSER.CDP_BROWSER_CLOSE, {});
    }).catch(() => undefined);
    await delayAsync(FB_VIA_BROWSER.CDP_CLOSE_SETTLE_MS);
  }
  if (session.child) {
    const stillRunning = await probeCdpPort(session.cdpPort);
    if (stillRunning.running) {
      await stopNativeChrome(session.child).catch(() => undefined);
    }
  }
  if (session.closeBridge) {
    await session.closeBridge().catch(() => undefined);
  }
}
export async function closeAllFacebookViaBrowsers(): Promise<void> {
  await Promise.all(Array.from(openSessions.keys()).map((id) => closeFacebookViaBrowser(id)));
}
