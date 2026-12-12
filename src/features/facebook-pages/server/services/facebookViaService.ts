import { execFile } from "child_process";
import fs from "fs";
import path from "path";
import { FB_VIA_BROWSER, FB_VIA_ERRORS, FB_VIA_SCAN, FB_VIA_SCHEDULE, FB_VIA_UI } from "../../../../constants/facebookVia.js";
import { parseJson } from "../../../../lib/jsonStringify.js";
import { getPythonCommand, getStaticResourcePath } from "../../../../server/utils/paths.js";
import type { FacebookPage, FacebookPost, FacebookPostPatch, FacebookSyncOverdueResult, FacebookViaDetail, FacebookViaInput, FacebookViaOpenOptions, FacebookViaOpenResult, FacebookViaProfile, FacebookViaWorkspaceSnapshot } from "../../../../types/facebookVia";
import { getErrorMessage } from "../../../../utils/errorUtils.js";
import { extractSecondaryMailLabel, formatStoredProxyString, maskFacebookUid, parseFacebookAccountVia, parseProxyString } from "./facebookAccountParser.js";
import { checkFacebookViaSessionOpen, closeFacebookViaBrowser, openFacebookViaBrowser } from "./facebookBrowserService.js";
import { extractPostOrder, isFacebookPostSubfolder, scanPageFolderNames, scanPages, scanPosts } from "./facebookScanService.js";
import {
  createFacebookViaId,
  decryptFacebookAccount,
  decryptFacebookSecret,
  decryptProxyConfig,
  encryptFacebookAccount,
  encryptProxyConfig,
  facebookPostStatusKey,
  facebookViaProfileDir,
  loadFacebookPostStatuses,
  loadFacebookViaWorkspace,
  loadFacebookVias,
  saveFacebookPostStatuses,
  saveFacebookViaWorkspace,
  saveFacebookVias,
  withFacebookViasLock,
  type StoredFacebookAccount,
  type StoredFacebookPostStatus,
  type StoredFacebookVia,
  type StoredProxyConfig,
} from "./facebookViaStore.js";
const busy = new Map<string, "opening" | "closing">();
const IMAGE_EXT = new Set<string>(FB_VIA_SCAN.IMAGE_EXTENSIONS);
const MEDIA_EXT = new Set<string>([...FB_VIA_SCAN.IMAGE_EXTENSIONS, ...FB_VIA_SCAN.VIDEO_EXTENSIONS]);
const emptyAccount = (): StoredFacebookAccount => ({ uid: "", password: "", twoFactor: "", email: "", emailPassword: "", secondaryMail: "", backupCode: "", cookie: "", userAgent: "" });
const hasStructuredAccountFields = (input: FacebookViaInput): boolean => [input.uid, input.password, input.twoFactor, input.email, input.emailPassword, input.secondaryMail, input.cookie, input.userAgent].some((value) => value !== undefined);
const sessionFor = async (id: string): Promise<FacebookViaProfile["session"]> => {
  const state = busy.get(id);
  if (state === FB_VIA_UI.SESSION_OPENING || state === FB_VIA_UI.SESSION_CLOSING) return state;
  return (await checkFacebookViaSessionOpen(id)) ? FB_VIA_UI.SESSION_OPEN : FB_VIA_UI.SESSION_CLOSED;
};
async function toPublicProfile(stored: StoredFacebookVia, folderPagesCache?: ReadonlyMap<string, string[]>): Promise<FacebookViaProfile> {
  const cachedFolders = stored.parentFolder ? folderPagesCache?.get(stored.parentFolder) : undefined;
  const allFolderNames = !stored.parentFolder ? [] : cachedFolders !== undefined ? cachedFolders : await scanPageFolderNames(stored.parentFolder).catch(() => []);
  const excludedSet = new Set(stored.excludedPageFolders || []);
  const pageCount = allFolderNames.filter((name) => !excludedSet.has(name)).length;
  const excludedPageCount = allFolderNames.filter((name) => excludedSet.has(name)).length;
  const [decryptedSecondaryMail, session] = await Promise.all([stored.account?.secondaryMail ? decryptFacebookSecret(stored.account.secondaryMail).catch(() => "") : Promise.resolve(""), sessionFor(stored.id)]);
  const uid = stored.account?.uid || "";
  return {
    id: stored.id,
    label: stored.label,
    uid,
    uidMasked: maskFacebookUid(uid),
    email: stored.account?.email || "",
    hasAccount: Boolean(stored.account && (stored.account.uid || stored.account.cookie || stored.account.email || stored.account.twoFactor || stored.account.secondaryMail)),
    hasTwoFactor: Boolean(stored.account?.twoFactor),
    hasSecondaryMail: Boolean(stored.account?.secondaryMail),
    secondaryMailLabel: decryptedSecondaryMail ? extractSecondaryMailLabel(decryptedSecondaryMail) : "",
    hasCookie: Boolean(stored.account?.cookie),
    hasProxy: Boolean(stored.proxy?.server),
    proxyLabel: stored.proxy?.label || "",
    parentFolder: stored.parentFolder,
    notes: stored.notes,
    createdAt: stored.createdAt,
    updatedAt: stored.updatedAt,
    lastOpenedAt: stored.lastOpenedAt,
    session,
    pageCount,
    excludedPageCount,
  };
}
export async function listFacebookVias(): Promise<FacebookViaProfile[]> {
  const vias = await loadFacebookVias();
  const uniqueFolders = Array.from(new Set(vias.map((via) => via.parentFolder).filter(Boolean)));
  const folderPages = new Map(await Promise.all(uniqueFolders.map(async (folder) => [folder, await scanPageFolderNames(folder).catch(() => [])] as const)));
  return Promise.all(vias.map((via) => toPublicProfile(via, folderPages)));
}
export async function getFacebookViaDetail(id: string): Promise<FacebookViaDetail> {
  const vias = await loadFacebookVias();
  const stored = vias.find((via) => via.id === id);
  if (!stored) throw new Error(FB_VIA_ERRORS.VIA_NOT_FOUND);
  const profile = await toPublicProfile(stored);
  const account = stored.account ? await decryptFacebookAccount(stored.account) : emptyAccount();
  const decryptedProxy = stored.proxy ? await decryptProxyConfig(stored.proxy) : null;
  return { ...profile, uid: account.uid || "", password: account.password || "", twoFactor: account.twoFactor || "", email: account.email || "", emailPassword: account.emailPassword || "", secondaryMail: account.secondaryMail || "", cookie: account.cookie || "", userAgent: account.userAgent || "", proxy: formatStoredProxyString(decryptedProxy) };
}
export async function saveFacebookVia(input: FacebookViaInput, id?: string): Promise<FacebookViaProfile> {
  const label = (input.label || "").trim();
  if (!label) throw new Error(FB_VIA_ERRORS.LABEL_REQUIRED);
  const record = await withFacebookViasLock(async () => {
    const vias = await loadFacebookVias();
    const now = new Date().toISOString();
    const existing = id ? vias.find((via) => via.id === id) : undefined;
    if (id && !existing) throw new Error(FB_VIA_ERRORS.VIA_NOT_FOUND);
    const structured = hasStructuredAccountFields(input);
    const account = input.clearAccount
      ? emptyAccount()
      : structured
        ? await (async () => {
            const parsedRaw = input.via && input.via.trim() ? parseFacebookAccountVia(input.via.trim()) : null;
            const existingDecrypted = existing?.account ? await decryptFacebookAccount(existing.account) : null;
            return encryptFacebookAccount({
              uid: (input.uid ?? parsedRaw?.uid ?? "").trim(),
              password: (input.password ?? parsedRaw?.password ?? "").trim(),
              twoFactor: (input.twoFactor ?? parsedRaw?.twoFactor ?? "").trim(),
              email: (input.email ?? parsedRaw?.email ?? "").trim(),
              emailPassword: (input.emailPassword ?? parsedRaw?.emailPassword ?? "").trim(),
              secondaryMail: (input.secondaryMail ?? parsedRaw?.secondaryMail ?? "").trim(),
              backupCode: parsedRaw?.backupCode || existingDecrypted?.backupCode || "",
              cookie: (input.cookie ?? parsedRaw?.cookie ?? "").trim(),
              userAgent: (input.userAgent ?? parsedRaw?.userAgent ?? "").trim(),
            });
          })()
        : input.via && input.via.trim()
          ? await encryptFacebookAccount(parseFacebookAccountVia(input.via.trim()))
          : existing?.account
            ? { ...existing.account, secondaryMail: existing.account.secondaryMail || "" }
            : emptyAccount();
    const hasAccountData = Object.values(account).some(Boolean);
    const proxy: StoredProxyConfig | null = input.clearProxy
      ? null
      : input.proxy && input.proxy.trim()
        ? await (async () => {
            const parsed = parseProxyString(input.proxy.trim());
            if (!parsed) throw new Error(FB_VIA_ERRORS.INVALID_PROXY);
            return encryptProxyConfig(parsed);
          })()
        : structured
          ? null
          : existing?.proxy
            ? { ...existing.proxy }
            : null;
    const resolvedParentFolder = structured ? (input.parentFolder || "").trim() : (input.parentFolder || "").trim() || existing?.parentFolder || "";
    const preservedExcluded = existing && existing.parentFolder === resolvedParentFolder ? existing.excludedPageFolders || [] : [];
    const nextRecord: StoredFacebookVia = { id: existing?.id || createFacebookViaId(), label, parentFolder: resolvedParentFolder, excludedPageFolders: preservedExcluded, notes: (input.notes || "").trim(), account: hasAccountData ? account : null, proxy, createdAt: existing?.createdAt || now, updatedAt: now, lastOpenedAt: existing?.lastOpenedAt || null };
    const nextVias = existing ? vias.map((via) => (via.id === nextRecord.id ? nextRecord : via)) : [...vias, nextRecord];
    await saveFacebookVias(nextVias);
    return nextRecord;
  });
  return toPublicProfile(record);
}
export async function importFacebookVias(rawInputs: unknown): Promise<FacebookViaProfile[]> {
  if (!Array.isArray(rawInputs) || rawInputs.length === 0) throw new Error(FB_VIA_ERRORS.IMPORT_EMPTY);
  if (rawInputs.length > FB_VIA_UI.IMPORT_MAX_ROWS) throw new Error(FB_VIA_ERRORS.IMPORT_TOO_MANY);
  const now = new Date().toISOString();
  const seenBatchUids = new Set<string>();
  const normalizedItems = (rawInputs as FacebookViaInput[]).map((rawItem) => {
    const rawVia = (rawItem?.via || "").trim();
    const parsedRaw = rawVia ? parseFacebookAccountVia(rawVia) : null;
    const uid = (rawItem?.uid ?? parsedRaw?.uid ?? "").trim();
    if (!uid || /\s/.test(uid)) throw new Error(FB_VIA_ERRORS.IMPORT_MISSING_UID);
    if (seenBatchUids.has(uid)) throw new Error(FB_VIA_ERRORS.IMPORT_DUPLICATE_UID);
    seenBatchUids.add(uid);
    const fields = {
      uid,
      password: (rawItem?.password ?? parsedRaw?.password ?? "").trim(),
      twoFactor: (rawItem?.twoFactor ?? parsedRaw?.twoFactor ?? "").trim(),
      email: (rawItem?.email ?? parsedRaw?.email ?? "").trim(),
      emailPassword: (rawItem?.emailPassword ?? parsedRaw?.emailPassword ?? "").trim(),
      secondaryMail: (rawItem?.secondaryMail ?? parsedRaw?.secondaryMail ?? "").trim(),
      backupCode: parsedRaw?.backupCode || "",
      cookie: (rawItem?.cookie ?? parsedRaw?.cookie ?? "").trim(),
      userAgent: (rawItem?.userAgent ?? parsedRaw?.userAgent ?? "").trim(),
    };
    if (![fields.password, fields.cookie, fields.twoFactor, fields.email].some(Boolean)) {
      throw new Error(FB_VIA_ERRORS.IMPORT_MISSING_CREDS);
    }
    const rawProxy = (rawItem?.proxy || "").trim();
    const parsedProxy = rawProxy ? parseProxyString(rawProxy) : null;
    if (rawProxy && !parsedProxy) throw new Error(FB_VIA_ERRORS.INVALID_PROXY);
    return { label: (rawItem?.label || "").trim() || FB_VIA_UI.autoViaLabel(uid), parentFolder: (rawItem?.parentFolder || "").trim(), notes: (rawItem?.notes || "").trim(), fields, parsedProxy };
  });
  const createdRecords: StoredFacebookVia[] = await Promise.all(normalizedItems.map(async (item) => ({ id: createFacebookViaId(), label: item.label, parentFolder: item.parentFolder, notes: item.notes, account: await encryptFacebookAccount(item.fields), proxy: item.parsedProxy ? await encryptProxyConfig(item.parsedProxy) : null, createdAt: now, updatedAt: now, lastOpenedAt: null })));
  await withFacebookViasLock(async () => {
    const existingVias = await loadFacebookVias();
    await saveFacebookVias([...existingVias, ...createdRecords]);
  });
  const uniqueFolders = Array.from(new Set(createdRecords.map((record) => record.parentFolder).filter(Boolean)));
  const folderPages = new Map(await Promise.all(uniqueFolders.map(async (folder) => [folder, await scanPageFolderNames(folder).catch(() => [])] as const)));
  return Promise.all(createdRecords.map((record) => toPublicProfile(record, folderPages)));
}
export async function removeFacebookVias(rawIds: unknown): Promise<{ deletedCount: number }> {
  if (!Array.isArray(rawIds) || rawIds.length === 0) throw new Error(FB_VIA_ERRORS.DELETE_EMPTY);
  const idSet = new Set(rawIds.map((item) => String(item || "").trim()).filter(Boolean));
  if (!idSet.size) throw new Error(FB_VIA_ERRORS.DELETE_EMPTY);
  if (Array.from(idSet).some((id) => busy.has(id))) throw new Error(FB_VIA_ERRORS.VIA_BUSY);
  await Promise.all(Array.from(idSet).map((id) => closeFacebookViaBrowser(id)));
  let deletedCount = 0;
  await withFacebookViasLock(async () => {
    const vias = await loadFacebookVias();
    const nextVias = vias.filter((via) => !idSet.has(via.id));
    deletedCount = vias.length - nextVias.length;
    await saveFacebookVias(nextVias);
  });
  const posts = await loadFacebookPostStatuses();
  const nextPosts = posts.filter((post) => !idSet.has(post.viaId));
  if (nextPosts.length !== posts.length) {
    await saveFacebookPostStatuses(nextPosts);
  }
  await Promise.all(Array.from(idSet).map((id) => fs.promises.rm(facebookViaProfileDir(id), { recursive: true, force: true }).catch(() => undefined)));
  return { deletedCount };
}
export async function removeFacebookVia(id: string): Promise<void> {
  await removeFacebookVias([id]);
}
export async function openFacebookViaSession(id: string, options: FacebookViaOpenOptions = {}): Promise<FacebookViaOpenResult> {
  if (busy.has(id)) throw new Error(FB_VIA_ERRORS.VIA_BUSY);
  const vias = await loadFacebookVias();
  const via = vias.find((entry) => entry.id === id);
  if (!via) throw new Error(FB_VIA_ERRORS.VIA_NOT_FOUND);
  const alreadyOpen = await checkFacebookViaSessionOpen(id);
  if (alreadyOpen && !options.injectCookie && !options.cookieOverride) return { alreadyOpen: true };
  busy.set(id, FB_VIA_UI.SESSION_OPENING);
  try {
    const account = via.account ? await decryptFacebookAccount(via.account) : emptyAccount();
    const proxy = via.proxy ? await decryptProxyConfig(via.proxy) : null;
    const result = await openFacebookViaBrowser(id, account, proxy, via.label, options);
    if (!alreadyOpen) {
      const openedAt = new Date().toISOString();
      await withFacebookViasLock(async () => {
        const latest = await loadFacebookVias();
        await saveFacebookVias(latest.map((entry) => (entry.id === id ? { ...entry, lastOpenedAt: openedAt } : entry)));
      });
    }
    return result;
  } catch (error) {
    throw new Error(getErrorMessage(error, FB_VIA_ERRORS.OPEN_CHROME_FAILED));
  } finally {
    busy.delete(id);
  }
}
export async function closeFacebookViaSession(id: string): Promise<void> {
  if (busy.has(id)) throw new Error(FB_VIA_ERRORS.VIA_BUSY);
  busy.set(id, FB_VIA_UI.SESSION_CLOSING);
  try {
    await closeFacebookViaBrowser(id);
  } finally {
    busy.delete(id);
  }
}
export async function pickParentFolder(): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(getPythonCommand(), [getStaticResourcePath(FB_VIA_BROWSER.PICKER_SCRIPT)], { windowsHide: true }, (error, stdout, stderr) => {
      if (error) {
        reject(new Error(FB_VIA_ERRORS.pickerOpenFailed(error.message, stderr || "")));
        return;
      }
      const output = stdout.trim();
      if (!output) {
        resolve("");
        return;
      }
      try {
        resolve(String(parseJson<{ folderPath?: string }>(output)?.folderPath || ""));
      } catch {
        reject(new Error(FB_VIA_ERRORS.PICKER_READ_FAILED));
      }
    });
  });
}
export async function listFacebookViaPages(viaId: string): Promise<FacebookPage[]> {
  const vias = await loadFacebookVias();
  const via = vias.find((entry) => entry.id === viaId);
  if (!via) throw new Error(FB_VIA_ERRORS.VIA_NOT_FOUND);
  if (!via.parentFolder) return [];
  const excludedSet = new Set(via.excludedPageFolders || []);
  const scanned = (await scanPages(via.parentFolder)).filter((page) => !excludedSet.has(page.folderName));
  return scanned.map((page) => ({
    viaId,
    folderName: page.folderName,
    folderPath: page.folderPath,
    name: page.branding?.name || page.folderName,
    username: page.branding?.username || "",
    category: page.branding?.category || "",
    bio: page.branding?.bio || "",
    websiteUrl: page.branding?.websiteUrl || "",
    niche: page.branding?.niche || "",
    postCount: page.postCount,
    hasBranding: Boolean(page.branding),
    avatarFile: page.avatarFile,
    coverFile: page.coverFile,
  }));
}
export async function removeFacebookViaPages(viaId: string, rawPageFolders: unknown): Promise<FacebookPage[]> {
  if (!Array.isArray(rawPageFolders) || rawPageFolders.length === 0) throw new Error(FB_VIA_ERRORS.DELETE_PAGES_EMPTY);
  const folderSet = new Set(rawPageFolders.map((item) => String(item || "").trim()).filter(Boolean));
  if (!folderSet.size) throw new Error(FB_VIA_ERRORS.DELETE_PAGES_EMPTY);
  await withFacebookViasLock(async () => {
    const vias = await loadFacebookVias();
    const index = vias.findIndex((entry) => entry.id === viaId);
    if (index === -1) throw new Error(FB_VIA_ERRORS.VIA_NOT_FOUND);
    const current = vias[index];
    const mergedExcluded = Array.from(new Set([...(current.excludedPageFolders || []), ...folderSet]));
    vias[index] = { ...current, excludedPageFolders: mergedExcluded, updatedAt: new Date().toISOString() };
    await saveFacebookVias(vias);
  });
  const posts = await loadFacebookPostStatuses();
  const nextPosts = posts.filter((post) => !(post.viaId === viaId && folderSet.has(post.pageFolder)));
  if (nextPosts.length !== posts.length) {
    await saveFacebookPostStatuses(nextPosts);
  }
  return listFacebookViaPages(viaId);
}
export async function restoreFacebookViaPages(viaId: string): Promise<FacebookPage[]> {
  await withFacebookViasLock(async () => {
    const vias = await loadFacebookVias();
    const index = vias.findIndex((entry) => entry.id === viaId);
    if (index === -1) throw new Error(FB_VIA_ERRORS.VIA_NOT_FOUND);
    vias[index] = { ...vias[index], excludedPageFolders: [], updatedAt: new Date().toISOString() };
    await saveFacebookVias(vias);
  });
  return listFacebookViaPages(viaId);
}
const buildScheduledSlotIso = (year: number, index: number): string => {
  const slotIndex = index + 1;
  const dayOffset = Math.floor(slotIndex / FB_VIA_SCHEDULE.POSTS_PER_DAY);
  const hour = slotIndex % FB_VIA_SCHEDULE.POSTS_PER_DAY === 0 ? FB_VIA_SCHEDULE.MORNING_HOUR : FB_VIA_SCHEDULE.EVENING_HOUR;
  return new Date(year, FB_VIA_SCHEDULE.START_MONTH_INDEX, FB_VIA_SCHEDULE.START_DAY + dayOffset, hour, FB_VIA_SCHEDULE.SLOT_MINUTE, 0, 0).toISOString();
};
const resolveScheduleYear = (records: StoredFacebookPostStatus[]): number => {
  const years = records.map((record) => new Date(record.createdAt).getFullYear()).filter((year) => Number.isFinite(year) && year >= 2020);
  return years.length ? Math.min(...years) : new Date().getFullYear();
};
export async function listFacebookPagePosts(viaId: string, pageFolder: string): Promise<FacebookPost[]> {
  const vias = await loadFacebookVias();
  const via = vias.find((entry) => entry.id === viaId);
  if (!via) throw new Error(FB_VIA_ERRORS.VIA_NOT_FOUND);
  if (!via.parentFolder) return [];
  const pageFolderPath = path.join(via.parentFolder, pageFolder);
  const scanned = await scanPosts(pageFolderPath);
  const statuses = await loadFacebookPostStatuses();
  const now = new Date().toISOString();
  const filteredStatuses = statuses.filter((item) => !(item.viaId === viaId && item.pageFolder === pageFolder && !isFacebookPostSubfolder(item.postFolder)));
  let mutated = filteredStatuses.length !== statuses.length;
  const nextStatuses = [...filteredStatuses];
  nextStatuses.forEach((item) => {
    if (item.scheduleVersion === 4 && item.scheduledAt) {
      if (item.status === FB_VIA_UI.STATUS_POSTED && item.postedAt !== item.scheduledAt) {
        item.postedAt = item.scheduledAt;
      }
      item.scheduleVersion = FB_VIA_SCHEDULE.SCHEMA_VERSION;
      item.updatedAt = now;
      mutated = true;
    }
  });
  const statusMap = new Map(nextStatuses.map((item) => [item.key, item]));
  const records = scanned.map((entry) => {
    const key = facebookPostStatusKey(viaId, pageFolder, entry.folderName);
    const existing = statusMap.get(key);
    if (existing) return existing;
    const created: StoredFacebookPostStatus = { key, viaId, pageFolder, postFolder: entry.folderName, status: FB_VIA_UI.STATUS_DRAFT, scheduledAt: null, scheduleVersion: 0, postedAt: null, postUrl: "", notes: "", createdAt: now, updatedAt: now };
    nextStatuses.push(created);
    statusMap.set(key, created);
    mutated = true;
    return created;
  });
  const orderedRecords = [...records].sort((a, b) => {
    const orderA = extractPostOrder(a.postFolder);
    const orderB = extractPostOrder(b.postFolder);
    if (orderA !== null && orderB !== null) return orderA - orderB;
    if (orderA !== null) return -1;
    if (orderB !== null) return 1;
    return a.postFolder.localeCompare(b.postFolder, undefined, { numeric: true });
  });
  const scheduleYear = resolveScheduleYear(orderedRecords);
  orderedRecords.forEach((record, index) => {
    const needsScheduleMigration = !record.scheduledAt || record.scheduleVersion !== FB_VIA_SCHEDULE.SCHEMA_VERSION;
    if (needsScheduleMigration) {
      record.scheduledAt = buildScheduledSlotIso(scheduleYear, index);
      record.scheduleVersion = FB_VIA_SCHEDULE.SCHEMA_VERSION;
      if (record.status === FB_VIA_UI.STATUS_POSTED) {
        record.postedAt = record.scheduledAt;
      }
      record.updatedAt = now;
      mutated = true;
      return;
    }
    if (record.status === FB_VIA_UI.STATUS_POSTED && !record.postedAt && record.scheduledAt) {
      record.postedAt = record.scheduledAt;
      record.updatedAt = now;
      mutated = true;
    }
  });
  const posts: FacebookPost[] = scanned.map((entry, index) => {
    const record = records[index];
    return {
      id: record.key,
      viaId,
      pageFolder,
      folderName: entry.folderName,
      folderPath: entry.folderPath,
      caption: entry.caption,
      comment: entry.comment,
      blogTitle: entry.blogTitle,
      blogSlug: entry.blogSlug,
      blogMeta: entry.blogMeta,
      blogStatus: entry.blogStatus,
      blogUrl: entry.blogUrl,
      blogNote: entry.blogNote,
      contentKind: entry.contentKind,
      assets: entry.assets,
      status: record.status,
      scheduledAt: record.scheduledAt,
      postedAt: record.postedAt,
      postUrl: record.postUrl,
      notes: record.notes,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  });
  if (mutated) await saveFacebookPostStatuses(nextStatuses);
  return posts;
}
const buildSyncedPostNote = (currentNote: string, post: FacebookPost): string => {
  if (currentNote.trim()) return currentNote;
  const baseNote = post.blogNote.trim();
  const commentUrlMatch = /https?:\/\/\S+/i.exec(post.comment);
  const linkInComment = commentUrlMatch ? commentUrlMatch[0].trim() : "";
  if (baseNote && linkInComment && !baseNote.includes(linkInComment)) {
    return FB_VIA_UI.blogLinkedNote(baseNote, linkInComment);
  }
  return baseNote;
};
export async function syncOverduePagePosts(viaId: string, pageFolder: string): Promise<FacebookSyncOverdueResult> {
  const initialPosts = await listFacebookPagePosts(viaId, pageFolder);
  const postMap = new Map(initialPosts.map((post) => [post.id, post]));
  const statuses = await loadFacebookPostStatuses();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  let updatedCount = 0;
  let mutated = false;
  const nextStatuses = statuses.map((record) => {
    if (record.viaId !== viaId || record.pageFolder !== pageFolder || !record.scheduledAt) return record;
    const scheduledMs = new Date(record.scheduledAt).getTime();
    if (!Number.isFinite(scheduledMs) || scheduledMs > nowMs) return record;
    const post = postMap.get(record.key);
    const resolvedNote = post ? buildSyncedPostNote(record.notes, post) : record.notes;
    const needsPostStatus = record.status !== FB_VIA_UI.STATUS_POSTED;
    const needsPostedAt = record.postedAt !== record.scheduledAt;
    const needsNote = resolvedNote !== record.notes;
    if (!needsPostStatus && !needsPostedAt && !needsNote) return record;
    if (needsPostStatus || needsPostedAt) updatedCount++;
    mutated = true;
    return { ...record, status: FB_VIA_UI.STATUS_POSTED, scheduleVersion: FB_VIA_SCHEDULE.SCHEMA_VERSION, postedAt: record.scheduledAt, notes: resolvedNote, updatedAt: nowIso };
  });
  if (mutated) await saveFacebookPostStatuses(nextStatuses);
  const refreshedPosts = mutated ? await listFacebookPagePosts(viaId, pageFolder) : initialPosts;
  return { updatedCount, posts: refreshedPosts };
}
export async function syncOverdueViaPosts(viaId: string): Promise<FacebookSyncOverdueResult> {
  const activePages = await listFacebookViaPages(viaId);
  let totalUpdated = 0;
  for (const page of activePages) {
    const pageResult = await syncOverduePagePosts(viaId, page.folderName);
    totalUpdated += pageResult.updatedCount;
  }
  return { updatedCount: totalUpdated };
}
export async function updateFacebookPagePost(viaId: string, postId: string, patch: FacebookPostPatch): Promise<FacebookPost> {
  const statuses = await loadFacebookPostStatuses();
  const index = statuses.findIndex((entry) => entry.key === postId && entry.viaId === viaId);
  if (index === -1) throw new Error(FB_VIA_ERRORS.POST_NOT_FOUND);
  const now = new Date().toISOString();
  const current = statuses[index];
  const nextStatus = patch.status ?? current.status;
  if (current.status === FB_VIA_UI.STATUS_POSTED && nextStatus === FB_VIA_UI.STATUS_POSTED) {
    throw new Error(FB_VIA_ERRORS.POST_LOCKED_WHEN_POSTED);
  }
  const resolvedPostedAt = patch.postedAt !== undefined ? patch.postedAt : patch.status === FB_VIA_UI.STATUS_POSTED ? now : patch.status === FB_VIA_UI.STATUS_DRAFT ? null : current.postedAt;
  const updated: StoredFacebookPostStatus = { ...current, status: nextStatus, scheduledAt: patch.scheduledAt === undefined ? current.scheduledAt : patch.scheduledAt, scheduleVersion: FB_VIA_SCHEDULE.SCHEMA_VERSION, postedAt: resolvedPostedAt, postUrl: patch.postUrl === undefined ? current.postUrl : patch.postUrl, notes: patch.notes === undefined ? current.notes : patch.notes, updatedAt: now };
  statuses[index] = updated;
  await saveFacebookPostStatuses(statuses);
  const posts = await listFacebookPagePosts(viaId, updated.pageFolder);
  const result = posts.find((post) => post.id === postId);
  if (!result) throw new Error(FB_VIA_ERRORS.POST_UPDATE_NOT_FOUND);
  return result;
}
async function resolveViaParent(viaId: string): Promise<string> {
  const vias = await loadFacebookVias();
  const via = vias.find((entry) => entry.id === viaId);
  if (!via) throw new Error(FB_VIA_ERRORS.VIA_NOT_FOUND);
  if (!via.parentFolder) throw new Error(FB_VIA_ERRORS.VIA_NO_FOLDER);
  return via.parentFolder;
}
function containedPath(root: string, ...segments: string[]): string {
  const base = path.resolve(root);
  const target = path.resolve(base, ...segments);
  const rel = path.relative(base, target);
  if (rel.startsWith(FB_VIA_UI.RELATIVE_PARENT) || path.isAbsolute(rel)) throw new Error(FB_VIA_ERRORS.INVALID_PATH);
  return target;
}
async function validatedAssetFile(filePath: string, allowedExtensions: Set<string>): Promise<string> {
  if (!allowedExtensions.has(path.extname(filePath).toLowerCase())) throw new Error(FB_VIA_ERRORS.INVALID_FILE_TYPE);
  const stat = await fs.promises.stat(filePath).catch(() => null);
  if (!stat || !stat.isFile()) throw new Error(FB_VIA_ERRORS.FILE_NOT_FOUND);
  return filePath;
}
export async function resolveFacebookPostAsset(viaId: string, pageFolder: string, postFolder: string, fileName: string): Promise<string> {
  const parent = await resolveViaParent(viaId);
  return validatedAssetFile(containedPath(parent, pageFolder, postFolder, fileName), MEDIA_EXT);
}
export async function resolveFacebookBrandingAsset(viaId: string, pageFolder: string, fileName: string): Promise<string> {
  const parent = await resolveViaParent(viaId);
  return validatedAssetFile(containedPath(parent, pageFolder, FB_VIA_SCAN.BRANDING_DIR, fileName), IMAGE_EXT);
}
export async function readFacebookViaWorkspace(): Promise<FacebookViaWorkspaceSnapshot | null> {
  return loadFacebookViaWorkspace();
}
export async function saveFacebookViaWorkspaceSnapshot(snapshot: FacebookViaWorkspaceSnapshot): Promise<number> {
  const current = await loadFacebookViaWorkspace();
  if (current && current.revision > (snapshot?.revision || 0)) throw new Error(FB_VIA_ERRORS.STALE_DRAFT);
  await saveFacebookViaWorkspace(snapshot);
  return snapshot.revision;
}
