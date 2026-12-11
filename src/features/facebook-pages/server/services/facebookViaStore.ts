import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { getDataDirectory } from "../../../../server/utils/paths.js";
import { parseJson, stringifyJson } from "../../../../lib/jsonStringify.js";
import { transformProxySecret } from "../../../../server/services/proxySecretStore.js";
import { FB_VIA_STORE } from "../../../../constants/facebookVia.js";
import type { FacebookPostStatus, FacebookViaWorkspaceSnapshot } from "../../../../types/facebookVia";
export interface StoredFacebookAccount {
  uid: string;
  password: string;
  twoFactor: string;
  email: string;
  emailPassword: string;
  secondaryMail: string;
  backupCode: string;
  cookie: string;
  userAgent: string;
}
export interface StoredProxyConfig {
  server: string;
  username: string;
  password: string;
  label: string;
}
export interface StoredFacebookVia {
  id: string;
  label: string;
  parentFolder: string;
  notes: string;
  account: StoredFacebookAccount | null;
  proxy: StoredProxyConfig | null;
  createdAt: string;
  updatedAt: string;
  lastOpenedAt: string | null;
}
export interface StoredFacebookPostStatus {
  key: string;
  viaId: string;
  pageFolder: string;
  postFolder: string;
  status: FacebookPostStatus;
  scheduledAt: string | null;
  scheduleVersion?: number;
  postedAt: string | null;
  postUrl: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}
interface ViasFile {
  vias: StoredFacebookVia[];
}
interface PostsFile {
  posts: StoredFacebookPostStatus[];
}
interface WorkspaceFile {
  snapshot: FacebookViaWorkspaceSnapshot | null;
}
const filePath = (name: string): string => path.join(getDataDirectory(), name);
async function readJsonFile<T>(name: string, fallback: T): Promise<T> {
  try {
    const raw = await fs.promises.readFile(filePath(name), FB_VIA_STORE.UTF8);
    return parseJson<T>(raw) ?? fallback;
  } catch {
    return fallback;
  }
}
async function writeJsonFile<T>(name: string, value: T): Promise<void> {
  const target = filePath(name);
  const tmp = `${target}${FB_VIA_STORE.TMP_SUFFIX}`;
  await fs.promises.writeFile(tmp, stringifyJson(value, null, 2));
  await fs.promises.rename(tmp, target);
}
export const facebookViaProfileDir = (id: string): string => path.join(getDataDirectory(), FB_VIA_STORE.PROFILES_DIR, id);
export const createFacebookViaId = (): string => randomUUID();
export const facebookPostStatusKey = (viaId: string, pageFolder: string, postFolder: string): string => [viaId, pageFolder, postFolder].join(FB_VIA_STORE.KEY_SEPARATOR);
export async function loadFacebookVias(): Promise<StoredFacebookVia[]> {
  const data = await readJsonFile<ViasFile>(FB_VIA_STORE.VIAS_FILE, { vias: [] });
  return Array.isArray(data.vias) ? data.vias : [];
}
export async function saveFacebookVias(vias: StoredFacebookVia[]): Promise<void> {
  await writeJsonFile<ViasFile>(FB_VIA_STORE.VIAS_FILE, { vias });
}
export async function loadFacebookPostStatuses(): Promise<StoredFacebookPostStatus[]> {
  const data = await readJsonFile<PostsFile>(FB_VIA_STORE.POSTS_FILE, { posts: [] });
  return Array.isArray(data.posts) ? data.posts : [];
}
export async function saveFacebookPostStatuses(posts: StoredFacebookPostStatus[]): Promise<void> {
  await writeJsonFile<PostsFile>(FB_VIA_STORE.POSTS_FILE, { posts });
}
export async function loadFacebookViaWorkspace(): Promise<FacebookViaWorkspaceSnapshot | null> {
  const data = await readJsonFile<WorkspaceFile>(FB_VIA_STORE.WORKSPACE_FILE, { snapshot: null });
  return data.snapshot || null;
}
export async function saveFacebookViaWorkspace(snapshot: FacebookViaWorkspaceSnapshot): Promise<void> {
  await writeJsonFile<WorkspaceFile>(FB_VIA_STORE.WORKSPACE_FILE, { snapshot });
}
export async function encryptFacebookAccount(account: StoredFacebookAccount): Promise<StoredFacebookAccount> {
  const normalized: StoredFacebookAccount = { ...account, secondaryMail: account.secondaryMail || "" };
  const entries = await Promise.all(FB_VIA_STORE.SECRET_FIELDS.map(async (field) => [field, normalized[field] ? await transformProxySecret(normalized[field]) : ""] as const));
  return { ...normalized, ...Object.fromEntries(entries) };
}
export async function decryptFacebookAccount(account: StoredFacebookAccount): Promise<StoredFacebookAccount> {
  const normalized: StoredFacebookAccount = { ...account, secondaryMail: account.secondaryMail || "" };
  const entries = await Promise.all(FB_VIA_STORE.SECRET_FIELDS.map(async (field) => [field, normalized[field] ? await transformProxySecret(normalized[field], true) : ""] as const));
  return { ...normalized, ...Object.fromEntries(entries) };
}
export async function encryptProxyConfig(proxy: StoredProxyConfig): Promise<StoredProxyConfig> {
  return { ...proxy, password: proxy.password ? await transformProxySecret(proxy.password) : "" };
}
export async function decryptProxyConfig(proxy: StoredProxyConfig): Promise<StoredProxyConfig> {
  return { ...proxy, password: proxy.password ? await transformProxySecret(proxy.password, true) : "" };
}
