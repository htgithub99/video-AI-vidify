import { FB_VIA_DEFAULT_PAGES_ROOT, FB_VIA_ERRORS, FB_VIA_PARSER, FB_VIA_UI } from "../../../constants/facebookVia.js";
import { parseJson } from "../../../lib/jsonStringify.js";
import type { FacebookViaAccountFields, FacebookViaInput } from "../../../types/facebookVia";
export interface ParsedFacebookAccount extends FacebookViaAccountFields {
  backupCode: string;
}
export interface FacebookViaImportRow {
  line: number;
  uid: string;
  label: string;
  email: string;
  hasTwoFactor: boolean;
  hasSecondaryMail: boolean;
  hasCookie: boolean;
  input?: FacebookViaInput;
  error?: string;
}
export interface FacebookCookieEntry {
  name: string;
  value: string;
  domain: string;
  path: string;
  secure: boolean;
  httpOnly: boolean;
  sameSite: "Lax" | "Strict" | "None";
}
export interface ParsedProxy {
  server: string;
  username: string;
  password: string;
  label: string;
}
const isCookieLikePart = (part: string): boolean => /c_user=|xs=|datr=|fr=|sb=|spin=/i.test(part);
const isUserAgentLikePart = (part: string): boolean => /Mozilla\/|AppleWebKit\/|Gecko\)|Chrome\/\d+|Safari\/\d+|Edg\/\d+/i.test(part);
const isEmailLikePart = (part: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(part);
const HTTP_ONLY_COOKIES = new Set<string>(FB_VIA_PARSER.HTTP_ONLY_COOKIE_NAMES);
const normalizeTwoFaSecret = (raw: string): string => raw.replace(/\s+/g, "").toUpperCase();
const buildCookieEntry = (name: string, rawValue: string, domain?: string, pathValue?: string, secure?: boolean, httpOnly?: boolean): FacebookCookieEntry | null => {
  const cleanName = name.trim();
  const cleanValue = rawValue.trim();
  if (!cleanName || !cleanValue) return null;
  return { name: cleanName, value: cleanValue, domain: domain && domain.includes(FB_VIA_PARSER.COOKIE_DOMAIN.slice(1)) ? domain : FB_VIA_PARSER.COOKIE_DOMAIN, path: pathValue || FB_VIA_PARSER.COOKIE_PATH, secure: secure !== false, httpOnly: typeof httpOnly === "boolean" ? httpOnly : HTTP_ONLY_COOKIES.has(cleanName), sameSite: FB_VIA_PARSER.SAME_SITE_NONE };
};
export function extractUidFromCookie(cookie: string): string {
  const trimmed = cookie.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith(FB_VIA_PARSER.JSON_ARRAY_START)) {
    const entries = facebookCookieStringToEntries(trimmed);
    return entries.find((entry) => entry.name === FB_VIA_PARSER.COOKIE_C_USER)?.value || "";
  }
  const match = /(?:^|;\s*)c_user=([^;\s]+)/i.exec(trimmed);
  return match ? match[1].trim() : "";
}
const GLUED_COOKIE_RE = /^([^=;\s]+?)(c_user=\d+[\s\S]*)$/i;
const splitGluedViaSegment = (segment: string): string[] => {
  const trimmed = segment.trim();
  const gluedCookie = GLUED_COOKIE_RE.exec(trimmed);
  if (gluedCookie) return [gluedCookie[1].trim(), gluedCookie[2].trim()];
  return [trimmed];
};
export function parseFacebookAccountVia(raw: string): ParsedFacebookAccount {
  const parts = raw.split(FB_VIA_PARSER.PIPE).flatMap(splitGluedViaSegment);
  const cookieIndex = parts.findIndex(isCookieLikePart);
  const uaIndex = parts.findIndex(isUserAgentLikePart);
  const primaryEmailIndex = parts.findIndex((part, idx) => idx !== cookieIndex && idx !== uaIndex && isEmailLikePart(part));
  const secondaryEmailIndex = parts.findIndex((part, idx) => idx > primaryEmailIndex && primaryEmailIndex >= 0 && idx !== cookieIndex && idx !== uaIndex && isEmailLikePart(part));
  const cookie = cookieIndex >= 0 ? parts[cookieIndex] : "";
  const userAgent = uaIndex >= 0 ? parts[uaIndex] : "";
  const email = primaryEmailIndex >= 0 ? parts[primaryEmailIndex] : "";
  const reserved = new Set<number>([cookieIndex, uaIndex, primaryEmailIndex, secondaryEmailIndex].filter((idx) => idx >= 0));
  const readSlot = (idx: number): string => (idx >= 0 && idx < parts.length && !reserved.has(idx) ? parts[idx] || "" : "");
  const uid = (/^\d{8,}$/.test(readSlot(0)) ? readSlot(0) : "") || extractUidFromCookie(cookie) || readSlot(0);
  const password = readSlot(1);
  if (primaryEmailIndex >= 3) {
    const twoFactor = normalizeTwoFaSecret(readSlot(2));
    const emailPassword = readSlot(primaryEmailIndex + 1);
    const secondaryMail = secondaryEmailIndex >= 0 ? parts[secondaryEmailIndex] || "" : readSlot(primaryEmailIndex + 2);
    const backupSlot = secondaryEmailIndex >= 0 ? readSlot(secondaryEmailIndex + 1) : readSlot(primaryEmailIndex + 3);
    return { uid, password, twoFactor, email, emailPassword, secondaryMail, backupCode: backupSlot, cookie, userAgent };
  }
  if (primaryEmailIndex === 2) {
    const emailPassword = readSlot(3);
    const secondaryMail = secondaryEmailIndex >= 0 ? parts[secondaryEmailIndex] || "" : readSlot(4);
    const backupSlot = secondaryEmailIndex >= 0 ? readSlot(secondaryEmailIndex + 1) : readSlot(5);
    return { uid, password, twoFactor: "", email, emailPassword, secondaryMail, backupCode: backupSlot, cookie, userAgent };
  }
  if (primaryEmailIndex === 1) {
    const secondaryMail = secondaryEmailIndex >= 0 ? parts[secondaryEmailIndex] || "" : readSlot(3);
    return { uid, password: "", twoFactor: "", email, emailPassword: readSlot(2), secondaryMail, backupCode: readSlot(4), cookie, userAgent };
  }
  return { uid, password, twoFactor: normalizeTwoFaSecret(readSlot(2)), email: "", emailPassword: "", secondaryMail: readSlot(3), backupCode: readSlot(4), cookie, userAgent };
}
export function formatFacebookAccountVia(fields: FacebookViaAccountFields): string {
  const segments = [fields.uid, fields.password, fields.twoFactor, fields.email, fields.emailPassword, fields.secondaryMail, fields.cookie, fields.userAgent].map((item) => item.trim());
  if (!segments.some(Boolean)) return "";
  return segments.join(FB_VIA_PARSER.PIPE);
}
export function extractSecondaryMailLabel(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const firstSegment = trimmed.split(FB_VIA_PARSER.PIPE)[0]?.trim() || "";
  return firstSegment.split(FB_VIA_PARSER.COLON)[0]?.trim() || "";
}
export function facebookCookieStringToEntries(cookieString: string): FacebookCookieEntry[] {
  const trimmed = cookieString
    .trim()
    .replace(FB_VIA_PARSER.COOKIE_HEADER_PREFIX, "")
    .trim()
    .replace(/^[^=;\s]+?(?=c_user=\d+)/i, "");
  if (!trimmed) return [];
  if (trimmed.startsWith(FB_VIA_PARSER.JSON_ARRAY_START)) {
    const parsed = parseJson<Array<{ name?: string; value?: string; domain?: string; path?: string; secure?: boolean; httpOnly?: boolean }>>(trimmed);
    if (Array.isArray(parsed)) {
      const fromJson = parsed.map((item) => buildCookieEntry(String(item?.name || ""), item?.value !== undefined ? String(item.value) : "", item?.domain, item?.path, item?.secure, item?.httpOnly)).filter((entry): entry is FacebookCookieEntry => Boolean(entry));
      if (fromJson.length) return fromJson;
    }
  }
  return trimmed
    .split(FB_VIA_PARSER.SEMICOLON)
    .map((pair) => pair.trim())
    .filter(Boolean)
    .map((pair) => {
      const separatorIndex = pair.indexOf(FB_VIA_PARSER.EQUALS);
      if (separatorIndex <= 0) return null;
      return buildCookieEntry(pair.slice(0, separatorIndex), pair.slice(separatorIndex + 1));
    })
    .filter((entry): entry is FacebookCookieEntry => Boolean(entry));
}
export function parseProxyString(raw: string): ParsedProxy | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let working = trimmed;
  let scheme: string = FB_VIA_PARSER.HTTP;
  const schemeMatch = /^(https?|socks5h?|socks4):\/\//i.exec(working);
  if (schemeMatch) {
    scheme = schemeMatch[1].toLowerCase();
    working = working.slice(schemeMatch[0].length);
  }
  if (working.includes(FB_VIA_PARSER.AT)) {
    const atIndex = working.lastIndexOf(FB_VIA_PARSER.AT);
    const authPart = working.slice(0, atIndex);
    const hostPart = working.slice(atIndex + 1);
    const colonIndex = authPart.indexOf(FB_VIA_PARSER.COLON);
    const username = colonIndex >= 0 ? authPart.slice(0, colonIndex) : authPart;
    const password = colonIndex >= 0 ? authPart.slice(colonIndex + 1) : "";
    const [host = "", portStr = ""] = hostPart.split(FB_VIA_PARSER.COLON);
    const portNum = Number(portStr);
    if (!host || !portNum || Number.isNaN(portNum) || portNum < 1 || portNum > 65535) return null;
    return { server: FB_VIA_PARSER.serverUrl(scheme, host, String(portNum)), username, password, label: FB_VIA_PARSER.hostLabel(host, String(portNum)) };
  }
  const parts = working.split(FB_VIA_PARSER.COLON);
  if (parts.length !== 2 && parts.length !== 4) return null;
  const [host = "", portStr = "", username = "", password = ""] = parts;
  const portNum = Number(portStr);
  if (!host || !portNum || Number.isNaN(portNum) || portNum < 1 || portNum > 65535) return null;
  return { server: FB_VIA_PARSER.serverUrl(scheme, host, String(portNum)), username, password, label: FB_VIA_PARSER.hostLabel(host, String(portNum)) };
}
export function formatStoredProxyString(proxy: ParsedProxy | null): string {
  if (!proxy || !proxy.server) return "";
  const isDefaultHttp = proxy.server.toLowerCase().startsWith(FB_VIA_PARSER.HTTP_PREFIX);
  if (isDefaultHttp) {
    const hostPort = proxy.server.slice(FB_VIA_PARSER.HTTP_PREFIX.length);
    return proxy.username || proxy.password ? FB_VIA_PARSER.hostAuthLabel(hostPort, proxy.username, proxy.password) : hostPort;
  }
  const sepIdx = proxy.server.indexOf(FB_VIA_PARSER.SCHEME_SEP);
  if (sepIdx > 0 && (proxy.username || proxy.password)) {
    const scheme = proxy.server.slice(0, sepIdx);
    const hostPort = proxy.server.slice(sepIdx + FB_VIA_PARSER.SCHEME_SEP.length);
    return FB_VIA_PARSER.schemeAuthUrl(scheme, proxy.username, proxy.password, hostPort);
  }
  return proxy.server;
}
export function maskFacebookUid(uid: string): string {
  if (!uid) return "";
  if (uid.length <= 4) return `${uid[0] || ""}${FB_VIA_PARSER.MASK_SHORT_SUFFIX}`;
  return FB_VIA_PARSER.maskLong(uid.slice(0, 3), uid.slice(-3));
}
export function parseFacebookViaImport(rawText: string, defaultParentFolder = ""): FacebookViaImportRow[] {
  const seenUids = new Set<string>();
  const cleanFolder = defaultParentFolder.trim() || FB_VIA_DEFAULT_PAGES_ROOT;
  return rawText
    .split(/\r?\n/)
    .map((rawLine, index): FacebookViaImportRow | null => {
      const trimmed = rawLine.trim();
      if (!trimmed) return null;
      const line = index + 1;
      const hasPipe = trimmed.includes(FB_VIA_PARSER.PIPE);
      const hasCookie = isCookieLikePart(trimmed) || trimmed.startsWith(FB_VIA_PARSER.JSON_ARRAY_START);
      if (!hasPipe && !hasCookie) {
        return { line, uid: "", label: "", email: "", hasTwoFactor: false, hasSecondaryMail: false, hasCookie: false, error: FB_VIA_ERRORS.IMPORT_INVALID_LINE };
      }
      const parsed = parseFacebookAccountVia(trimmed);
      const uid = parsed.uid.trim();
      if (!uid || /\s/.test(uid)) {
        return { line, uid: "", label: "", email: "", hasTwoFactor: false, hasSecondaryMail: false, hasCookie: false, error: FB_VIA_ERRORS.IMPORT_MISSING_UID };
      }
      const hasCredentials = Boolean(parsed.password || parsed.cookie || parsed.twoFactor || parsed.email);
      if (!hasCredentials) {
        return { line, uid, label: FB_VIA_UI.autoViaLabel(uid), email: "", hasTwoFactor: false, hasSecondaryMail: false, hasCookie: false, error: FB_VIA_ERRORS.IMPORT_MISSING_CREDS };
      }
      if (seenUids.has(uid)) {
        return { line, uid, label: FB_VIA_UI.autoViaLabel(uid), email: parsed.email, hasTwoFactor: Boolean(parsed.twoFactor), hasSecondaryMail: Boolean(parsed.secondaryMail), hasCookie: Boolean(parsed.cookie), error: FB_VIA_ERRORS.IMPORT_DUPLICATE_UID };
      }
      seenUids.add(uid);
      const label = FB_VIA_UI.autoViaLabel(uid);
      return {
        line,
        uid,
        label,
        email: parsed.email,
        hasTwoFactor: Boolean(parsed.twoFactor),
        hasSecondaryMail: Boolean(parsed.secondaryMail),
        hasCookie: Boolean(parsed.cookie),
        input: { label, via: trimmed, uid, password: parsed.password, twoFactor: parsed.twoFactor, email: parsed.email, emailPassword: parsed.emailPassword, secondaryMail: parsed.secondaryMail, cookie: parsed.cookie, userAgent: parsed.userAgent, proxy: "", parentFolder: cleanFolder, assignedPageFolders: [], notes: "" },
      };
    })
    .filter((row): row is FacebookViaImportRow => row !== null);
}
