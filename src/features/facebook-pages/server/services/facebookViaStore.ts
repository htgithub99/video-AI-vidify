import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { delayAsync } from "../../../../lib/asyncUtils.js";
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
const WIN_LOCK_SET = new Set<string>(FB_VIA_STORE.WIN_LOCK_CODES);
const writeQueues = new Map<string, Promise<void>>();
const filePath = (name: string): string => path.join(getDataDirectory(), name);
const isWindowsLockError = (error: unknown): boolean => WIN_LOCK_SET.has(String((error as NodeJS.ErrnoException | null)?.code || ""));
async function readJsonFile<T>(name: string, fallback: T): Promise<T> {
  const pendingWrite = writeQueues.get(name);
  if (pendingWrite) await pendingWrite.catch(() => undefined);
  try {
    const raw = await fs.promises.readFile(filePath(name), FB_VIA_STORE.UTF8);
    return parseJson<T>(raw) ?? fallback;
  } catch {
    return fallback;
  }
}
async function performAtomicWrite(target: string, payload: string): Promise<void> {
  await fs.promises.mkdir(path.dirname(target), { recursive: true });
  const tmp = `${target}${FB_VIA_STORE.DOT}${randomUUID()}${FB_VIA_STORE.TMP_SUFFIX}`;
  try {
    await fs.promises.writeFile(tmp, payload, FB_VIA_STORE.UTF8);
    for (let attempt = 0; attempt < FB_VIA_STORE.WRITE_RETRY_COUNT; attempt++) {
      try {
        await fs.promises.rename(tmp, target);
        return;
      } catch (error) {
        if (!isWindowsLockError(error)) throw error;
        if (attempt < FB_VIA_STORE.WRITE_RETRY_COUNT - 1) {
          await delayAsync(FB_VIA_STORE.WRITE_RETRY_BASE_MS * (attempt + 1));
        }
      }
    }
    await fs.promises.writeFile(target, payload, FB_VIA_STORE.UTF8);
  } finally {
    await fs.promises.rm(tmp, { force: true }).catch(() => undefined);
  }
}
async function writeJsonFile<T>(name: string, value: T): Promise<void> {
  const target = filePath(name);
  const payload = stringifyJson(value, null, 2);
  const previous = writeQueues.get(name) ?? Promise.resolve();
  const current = previous.catch(() => undefined).then(() => performAtomicWrite(target, payload));
  writeQueues.set(name, current);
  try {
    await current;
  } finally {
    if (writeQueues.get(name) === current) writeQueues.delete(name);
  }
}
export const facebookViaProfileDir = (id: string): string => path.join(getDataDirectory(), FB_VIA_STORE.PROFILES_DIR, id);
export const createFacebookViaId = (): string => randomUUID();
export const facebookPostStatusKey = (viaId: string, pageFolder: string, postFolder: string): string => [viaId, pageFolder, postFolder].join(FB_VIA_STORE.KEY_SEPARATOR);
const viasMutationQueue: { current: Promise<unknown> } = { current: Promise.resolve() };
export function withFacebookViasLock<T>(task: () => Promise<T>): Promise<T> {
  const next = viasMutationQueue.current.catch(() => undefined).then(task);
  viasMutationQueue.current = next;
  return next;
}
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
