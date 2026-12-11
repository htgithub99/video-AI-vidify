import { FB_VIA_PARSER } from "../../../constants/facebookVia.js";
import type { FacebookViaAccountFields } from "../../../types/facebookVia";
export interface ParsedFacebookAccount extends FacebookViaAccountFields {
  backupCode: string;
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
const isUserAgentLikePart = (part: string): boolean => /Mozilla\/|AppleWebKit\/|Gecko\)/i.test(part);
const isEmailLikePart = (part: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(part);
export function parseFacebookAccountVia(raw: string): ParsedFacebookAccount {
  const parts = raw.split(FB_VIA_PARSER.PIPE).map((part) => part.trim());
  const cookieIndex = parts.findIndex(isCookieLikePart);
  const uaIndex = parts.findIndex(isUserAgentLikePart);
  const emailIndex = parts.findIndex((part, idx) => idx !== cookieIndex && idx !== uaIndex && isEmailLikePart(part));
  const cookie = cookieIndex >= 0 ? parts[cookieIndex] : "";
  const userAgent = uaIndex >= 0 ? parts[uaIndex] : "";
  const email = emailIndex >= 0 ? parts[emailIndex] : "";
  const readSlot = (idx: number): string => (idx >= 0 && idx < parts.length && idx !== cookieIndex && idx !== uaIndex && idx !== emailIndex ? parts[idx] || "" : "");
  const uid = readSlot(0);
  const password = readSlot(1);
  if (emailIndex >= 3) {
    const twoFactor = readSlot(2);
    const emailPassword = readSlot(emailIndex + 1);
    const extraSlot = readSlot(emailIndex + 2);
    return {
      uid,
      password,
      twoFactor,
      email,
      emailPassword,
      secondaryMail: extraSlot,
      backupCode: readSlot(emailIndex + 3),
      cookie,
      userAgent,
    };
  }
  if (emailIndex === 2) {
    const emailPassword = readSlot(3);
    const extraSlot = readSlot(4);
    return {
      uid,
      password,
      twoFactor: "",
      email,
      emailPassword,
      secondaryMail: extraSlot,
      backupCode: readSlot(5),
      cookie,
      userAgent,
    };
  }
  return {
    uid,
    password,
    twoFactor: readSlot(2),
    email: "",
    emailPassword: "",
    secondaryMail: readSlot(3),
    backupCode: readSlot(4),
    cookie,
    userAgent,
  };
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
  return cookieString
    .split(FB_VIA_PARSER.SEMICOLON)
    .map((pair) => pair.trim())
    .filter(Boolean)
    .map((pair): FacebookCookieEntry | null => {
      const separatorIndex = pair.indexOf(FB_VIA_PARSER.EQUALS);
      if (separatorIndex <= 0) return null;
      const name = pair.slice(0, separatorIndex).trim();
      const value = pair.slice(separatorIndex + 1).trim();
      if (!name) return null;
      return { name, value, domain: FB_VIA_PARSER.COOKIE_DOMAIN, path: FB_VIA_PARSER.COOKIE_PATH, secure: true, httpOnly: false, sameSite: FB_VIA_PARSER.SAME_SITE_LAX };
    })
    .filter((entry): entry is FacebookCookieEntry => Boolean(entry));
}
export function parseProxyString(raw: string): ParsedProxy | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let working = trimmed;
  let scheme: string = FB_VIA_PARSER.HTTP;
  const schemeMatch = /^(https?|socks5):\/\//i.exec(working);
  if (schemeMatch) {
    scheme = schemeMatch[1].toLowerCase();
    working = working.slice(schemeMatch[0].length);
  }
  if (working.includes(FB_VIA_PARSER.AT)) {
    const [auth, hostPart] = working.split(FB_VIA_PARSER.AT);
    const [username = "", password = ""] = auth.split(FB_VIA_PARSER.COLON);
    const [host = "", port = ""] = hostPart.split(FB_VIA_PARSER.COLON);
    if (!host || !port) return null;
    return { server: FB_VIA_PARSER.serverUrl(scheme, host, port), username, password, label: FB_VIA_PARSER.hostLabel(host, port) };
  }
  const [host = "", port = "", username = "", password = ""] = working.split(FB_VIA_PARSER.COLON);
  if (!host || !port) return null;
  return { server: FB_VIA_PARSER.serverUrl(scheme, host, port), username, password, label: FB_VIA_PARSER.hostLabel(host, port) };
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
