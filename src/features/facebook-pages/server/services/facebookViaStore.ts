import fs from "fs";
import path from "path";
import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from "crypto";
import { delayAsync } from "../../../../lib/asyncUtils.js";
import { getDataDirectory } from "../../../../server/utils/paths.js";
import { parseJson, stringifyJson } from "../../../../lib/jsonStringify.js";
import { transformProxySecret } from "../../../../server/services/proxySecretStore.js";
import { FB_VIA_STORE } from "../../../../constants/facebookVia.js";
import type { FacebookPostStatus, FacebookViaWorkspaceSnapshot, FacebookWebWritingRules } from "../../../../types/facebookVia";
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
  assignedPageFolders?: string[];
  excludedPageFolders?: string[];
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
interface WebWritingRulesFile {
  rules: FacebookWebWritingRules | null;
}
interface PageTokensFile {
  tokens: Record<string, string>;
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
export async function performAtomicDiskWrite(target: string, payload: string): Promise<void> {
  await performAtomicWrite(target, payload);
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
export const facebookIsolatedScannerProfileDir = (): string => path.join(getDataDirectory(), FB_VIA_STORE.SCANNER_PROFILE_DIR);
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
export async function loadFacebookWebWritingRules(): Promise<FacebookWebWritingRules | null> {
  const data = await readJsonFile<WebWritingRulesFile>(FB_VIA_STORE.WEB_WRITING_RULES_FILE, { rules: null });
  return data.rules || null;
}
export async function saveFacebookWebWritingRules(rules: FacebookWebWritingRules): Promise<void> {
  await writeJsonFile<WebWritingRulesFile>(FB_VIA_STORE.WEB_WRITING_RULES_FILE, { rules });
}
export async function loadEncryptedPageGraphTokens(): Promise<Record<string, string>> {
  const data = await readJsonFile<PageTokensFile>(FB_VIA_STORE.PAGE_TOKENS_FILE, { tokens: {} });
  return data.tokens && typeof data.tokens === "object" ? data.tokens : {};
}
export async function saveEncryptedPageGraphTokens(tokens: Record<string, string>): Promise<void> {
  await writeJsonFile<PageTokensFile>(FB_VIA_STORE.PAGE_TOKENS_FILE, { tokens });
}
const decryptCache = new Map<string, string>();
const masterKeyPromises = new Map<string, Promise<Buffer>>();
const secretQueue: Array<() => void> = [];
let activeSecretTasks = 0;
async function runTransformLimited<T>(task: () => Promise<T>): Promise<T> {
  if (activeSecretTasks >= FB_VIA_STORE.SECRET_CONCURRENCY) {
    await new Promise<void>((resolve) => {
      secretQueue.push(resolve);
    });
  }
  activeSecretTasks++;
  try {
    return await task();
  } finally {
    activeSecretTasks--;
    const next = secretQueue.shift();
    if (next) next();
  }
}
async function transformWithRetry(value: string, decrypt = false): Promise<string> {
  let lastError: unknown;
  for (let attempt = 0; attempt < FB_VIA_STORE.KEY_WRAP_RETRIES; attempt++) {
    try {
      return await runTransformLimited(() => transformProxySecret(value, decrypt));
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}
function getMasterKey(): Promise<Buffer> {
  const dir = getDataDirectory();
  const existing = masterKeyPromises.get(dir);
  if (existing) return existing;
  const promise = (async () => {
    const keyFile = path.join(dir, FB_VIA_STORE.MASTER_KEY_FILE);
    const existingWrapped = await fs.promises.readFile(keyFile, FB_VIA_STORE.UTF8).then((value) => value.trim()).catch(() => "");
    if (existingWrapped) {
      try {
        const unwrappedBase64 = await transformWithRetry(existingWrapped, true);
        const keyBuffer = Buffer.from(unwrappedBase64, FB_VIA_STORE.BASE64);
        if (keyBuffer.length === FB_VIA_STORE.MASTER_KEY_BYTES) return keyBuffer;
      } catch (error) {
        throw new Error("Không thể giải mã khóa bảo mật của Via bằng tài khoản Windows hiện tại. Không tự tạo khóa mới để tránh làm mất dữ liệu cũ.", { cause: error });
      }
      throw new Error("Khóa bảo mật của Via không hợp lệ. Không tự tạo khóa mới để tránh làm mất dữ liệu cũ.");
    }
    const freshKey = randomBytes(FB_VIA_STORE.MASTER_KEY_BYTES);
    const wrappedKey = await transformWithRetry(freshKey.toString(FB_VIA_STORE.BASE64), false);
    await performAtomicWrite(keyFile, wrappedKey);
    return freshKey;
  })().catch((error) => {
    masterKeyPromises.delete(dir);
    throw error;
  });
  masterKeyPromises.set(dir, promise);
  return promise;
}
export async function encryptFacebookSecret(plain: string): Promise<string> {
  if (!plain) return "";
  const key = await getMasterKey();
  const iv = randomBytes(FB_VIA_STORE.GCM_IV_BYTES);
  const cipher = createCipheriv(FB_VIA_STORE.AES_ALGO, key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, FB_VIA_STORE.UTF8), cipher.final()]);
  const tag = cipher.getAuthTag();
  const envelope = `${FB_VIA_STORE.ENVELOPE_PREFIX}${[iv.toString(FB_VIA_STORE.BASE64), tag.toString(FB_VIA_STORE.BASE64), encrypted.toString(FB_VIA_STORE.BASE64)].join(FB_VIA_STORE.DOT)}`;
  decryptCache.set(envelope, plain);
  return envelope;
}
export async function decryptFacebookSecret(cipher: string): Promise<string> {
  if (!cipher) return "";
  const cached = decryptCache.get(cipher);
  if (cached !== undefined) return cached;
  if (cipher.startsWith(FB_VIA_STORE.ENVELOPE_PREFIX)) {
    const parts = cipher.slice(FB_VIA_STORE.ENVELOPE_PREFIX.length).split(FB_VIA_STORE.DOT);
    if (parts.length === 3) {
      const key = await getMasterKey();
      const decipher = createDecipheriv(FB_VIA_STORE.AES_ALGO, key, Buffer.from(parts[0], FB_VIA_STORE.BASE64));
      decipher.setAuthTag(Buffer.from(parts[1], FB_VIA_STORE.BASE64));
      const plain = Buffer.concat([decipher.update(Buffer.from(parts[2], FB_VIA_STORE.BASE64)), decipher.final()]).toString(FB_VIA_STORE.UTF8);
      decryptCache.set(cipher, plain);
      return plain;
    }
  }
  const decrypted = await transformWithRetry(cipher, true);
  decryptCache.set(cipher, decrypted);
  return decrypted;
}
export async function encryptFacebookAccount(account: StoredFacebookAccount): Promise<StoredFacebookAccount> {
  const normalized: StoredFacebookAccount = { ...account, secondaryMail: account.secondaryMail || "" };
  const entries = await Promise.all(FB_VIA_STORE.SECRET_FIELDS.map(async (field) => [field, normalized[field] ? await encryptFacebookSecret(normalized[field]) : ""] as const));
  return { ...normalized, ...Object.fromEntries(entries) };
}
export async function decryptFacebookAccount(account: StoredFacebookAccount): Promise<StoredFacebookAccount> {
  const normalized: StoredFacebookAccount = { ...account, secondaryMail: account.secondaryMail || "" };
  const entries = await Promise.all(FB_VIA_STORE.SECRET_FIELDS.map(async (field) => {
    if (!normalized[field]) return [field, ""] as const;
    try {
      return [field, await decryptFacebookSecret(normalized[field])] as const;
    } catch {
      // Decrypt fields independently. One damaged legacy secret must not hide
      // every other field that is still readable.
      return [field, ""] as const;
    }
  }));
  return { ...normalized, ...Object.fromEntries(entries) };
}
export async function encryptProxyConfig(proxy: StoredProxyConfig): Promise<StoredProxyConfig> {
  return { ...proxy, password: proxy.password ? await encryptFacebookSecret(proxy.password) : "" };
}
export async function decryptProxyConfig(proxy: StoredProxyConfig): Promise<StoredProxyConfig> {
  return { ...proxy, password: proxy.password ? await decryptFacebookSecret(proxy.password) : "" };
}
