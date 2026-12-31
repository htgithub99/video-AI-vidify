import { projectPaginatedFacebookPosts } from "../../lib/paginatedPostsQuery.js";
import { isLinkPointer } from "../../lib/linkPointer.js";
import { isContentFormat } from "../../lib/contentFormats.js";
import {uniqueTargets,scanKey} from "../../lib/smartScan.js";
import { attachLayoutSuggestions } from "../../lib/photoLayouts.js";
import { createHash, randomUUID } from "node:crypto";
import { analysisFailure, isAnalysisFailure } from "../../lib/analysisFailure.js";
import { blogLink } from "../../lib/linkDraft.js";
import { publicationStamp } from "../../lib/linkAccounting.js";
import { hasReplyLink } from "../../lib/commentReplyBrief.js";
import { cleanWeb, samples } from "../../lib/marketingAnalytics.js";
import { pageAudience } from "../../lib/pageAudience.js";
import { execFile } from "child_process";
import fs from "fs";
import path from "path";
import { FB_COMMENT_REPLY_CONSTANTS, FB_STRATEGY_CONSTANTS, FB_DEFAULT_WEB_WRITING_RULES, FB_VIA_BROWSER, FB_VIA_DEFAULT_PAGES_ROOT, FB_VIA_ERRORS, FB_VIA_PAGINATION, FB_VIA_SCAN, FB_VIA_SCHEDULE, FB_VIA_STORE, FB_VIA_UI } from "../../../../constants/facebookVia.js";
import { parseJson, stringifyJson } from "../../../../lib/jsonStringify.js";
import { getPagination } from "../../../../lib/pagination.js";
import { getPythonCommand, getStaticResourcePath } from "../../../../server/utils/paths.js";
import type {
  FacebookAiMarketingPlan,
  FacebookAiMarketingPlanStatusResult,
  FacebookAssetScope,
  FacebookBatchFetchMetricsInput,
  FacebookBatchFetchMetricsResult,
  FacebookCatalogPage,
  FacebookDeletePostsResult,
  FacebookFetchPageFollowersResult,
  FacebookFetchPostMetricsResult,
  FacebookAnalysisProgress,
  FacebookGenerateCommentReplyInput,
  FacebookGenerateCommentReplyResult,
  FacebookGeneratePostLinkHijackInput,
  FacebookGeneratePostLinkHijackResult,
  FacebookPage,
  FacebookPageAdsOverview,
  FacebookPageMetaPatch,
  FacebookPageScheduleConfig,
  FacebookPaginatedCatalogResult,
  FacebookPaginatedPagesResult,
  FacebookPaginatedPostsResult,
  FacebookPaginatedResult,
  FacebookPaginatedViasResult,
  FacebookPost,
  FacebookPostMetrics,
  FacebookPostMetricsInsights,
  FacebookPostPatch,
  FacebookPostsQueryOptions,
  FacebookReorderPostInput,
  FacebookReorderPostResult,
  FacebookSyncOverdueResult,
  FacebookViaDetail,
  FacebookViaInput,
  FacebookViaOpenOptions,
  FacebookViaOpenResult,
  FacebookViaProfile,
  FacebookViaWorkspaceSnapshot,
  FacebookWebWritingRules,
  FacebookWebWritingRulesInput,
} from "../../../../types/facebookVia";
import { isFacebookPostRole } from "../../../../types/facebookVia.js";
import { getErrorMessage } from "../../../../utils/errorUtils.js";
import {
  analyzeFacebookPageStrategy,
  buildFacebookStrategyMarkdown,
  filterPostsByMetricsScanRange,
  hasTrackedPostMetrics,
  normalizeMetricsScanRange,
} from "../../lib/facebookPageStrategyEngine.js";
import { extractSecondaryMailLabel, formatStoredProxyString, maskFacebookUid, parseFacebookAccountVia, parseProxyString } from "./facebookAccountParser.js";
import {
  generateAndSaveFacebookAiMarketingPlan,
  getLinkAnalysis,
  readSavedFacebookAiMarketingPlan,
} from "./facebookAiMarketingService.js";
import { executePostCommentReplyGeneration } from "./facebookCommentReplyService.js";
import { checkFacebookViaSessionOpen, closeFacebookViaBrowser, openFacebookViaBrowser } from "./facebookBrowserService.js";
import { fetchFacebookPageFollowers, fetchFacebookPostMetricsByUrl } from "./facebookPostMetricsFetcher.js";
import { defaultPageScheduleConfig, isFacebookPostSubfolder, normalizeBlogStatus, normalizeDiskCommentReplySession, normalizeDiskImageText, normalizePostMetrics, resolveExistingSubdir, resolvePagePostsRoot, resolvePagesRootPath, scanBranding, scanPageAds, scanPageFolderNames, scanPages, scanPost, scanPosts, writePageMetaJsonFile, writePostJsonFile, type DiskPostBlogStatus, type DiskPostJson, type ScannedPage, type ScannedPost } from "./facebookScanService.js";
import {
  createFacebookViaId,
  decryptFacebookAccount,
  decryptFacebookSecret,
  decryptProxyConfig,
  encryptFacebookAccount,
  encryptFacebookSecret,
  encryptProxyConfig,
  facebookViaProfileDir,
  loadEncryptedPageGraphTokens,
  loadFacebookPostStatuses,
  loadFacebookViaWorkspace,
  loadFacebookVias,
  loadFacebookWebWritingRules,
  performAtomicDiskWrite,
  saveEncryptedPageGraphTokens,
  saveFacebookPostStatuses,
  saveFacebookViaWorkspace,
  saveFacebookVias,
  saveFacebookWebWritingRules,
  withFacebookViasLock,
  type StoredFacebookAccount,
  type StoredFacebookVia,
  type StoredProxyConfig,
} from "./facebookViaStore.js";
const busy = new Map<string, "opening" | "closing">();
const IMAGE_EXT = new Set<string>(FB_VIA_SCAN.IMAGE_EXTENSIONS);
const MEDIA_EXT = new Set<string>([...FB_VIA_SCAN.IMAGE_EXTENSIONS, ...FB_VIA_SCAN.VIDEO_EXTENSIONS]);
const emptyAccount = (): StoredFacebookAccount => ({ uid: "", password: "", twoFactor: "", email: "", emailPassword: "", secondaryMail: "", backupCode: "", cookie: "", userAgent: "" });
const hasStructuredAccountFields = (input: FacebookViaInput): boolean => [input.uid, input.password, input.twoFactor, input.email, input.emailPassword, input.secondaryMail, input.cookie, input.userAgent].some((value) => value !== undefined);
const sanitizeFolderList = (raw: unknown): string[] => (Array.isArray(raw) ? Array.from(new Set(raw.map((item) => String(item || "").trim()).filter(Boolean))) : []);
const normalizeSearchText = (value: string): string =>
  value
    .normalize(FB_VIA_SCAN.UNICODE_NFD)
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, FB_VIA_SCAN.LETTER_D)
    .toLowerCase();
const normalizePageSize = (rawPageSize?: number): number => {
  const parsed = Number(rawPageSize);
  if (!Number.isFinite(parsed) || parsed < 1) return FB_VIA_PAGINATION.DEFAULT_PAGE_SIZE;
  return Math.min(FB_VIA_PAGINATION.MAX_PAGE_SIZE, Math.floor(parsed));
};
const normalizeRequestedPage = (rawPage?: number): number => {
  const parsed = Number(rawPage);
  if (!Number.isFinite(parsed) || parsed < FB_VIA_PAGINATION.FIRST_PAGE) return FB_VIA_PAGINATION.FIRST_PAGE;
  return Math.floor(parsed);
};
const paginateItems = <T>(allItems: readonly T[], rawPage?: number, rawPageSize?: number): FacebookPaginatedResult<T> => {
  const pageSize = normalizePageSize(rawPageSize);
  const requestedPage = normalizeRequestedPage(rawPage);
  const { page, pageCount, start, end } = getPagination(allItems.length, requestedPage, pageSize);
  return {
    items: allItems.slice(start, end),
    page,
    pageSize,
    totalCount: allItems.length,
    totalPages: pageCount,
  };
};
const pagePostId = (pageFolder: string, postFolder: string): string => [pageFolder, postFolder].join(FB_VIA_STORE.KEY_SEPARATOR);
const parsePagePostId = (postId: string): { pageFolder: string; postFolder: string } | null => {
  const parts = postId.split(FB_VIA_STORE.KEY_SEPARATOR).map((part) => part.trim());
  if (parts.length < 2) return null;
  const postFolder = parts[parts.length - 1];
  const pageFolder = parts[parts.length - 2];
  return pageFolder && postFolder ? { pageFolder, postFolder } : null;
};
const resolveActiveAssignedFolders = (stored: StoredFacebookVia, allFolderNames: readonly string[]): string[] => {
  const availableSet = new Set(allFolderNames);
  if (Array.isArray(stored.assignedPageFolders)) {
    return stored.assignedPageFolders.filter((name) => availableSet.has(name));
  }
  const excludedSet = new Set(stored.excludedPageFolders || []);
  return allFolderNames.filter((name) => !excludedSet.has(name));
};
const sessionFor = async (id: string): Promise<FacebookViaProfile["session"]> => {
  const state = busy.get(id);
  if (state === FB_VIA_UI.SESSION_OPENING || state === FB_VIA_UI.SESSION_CLOSING) return state;
  return (await checkFacebookViaSessionOpen(id)) ? FB_VIA_UI.SESSION_OPEN : FB_VIA_UI.SESSION_CLOSED;
};
async function toPublicProfile(stored: StoredFacebookVia, folderPagesCache?: ReadonlyMap<string, string[]>): Promise<FacebookViaProfile> {
  const effectiveFolder = stored.parentFolder?.trim() || FB_VIA_DEFAULT_PAGES_ROOT;
  const cachedFolders = folderPagesCache?.get(effectiveFolder);
  const allFolderNames = cachedFolders !== undefined ? cachedFolders : await scanPageFolderNames(effectiveFolder).catch(() => []);
  const assignedPageFolders = resolveActiveAssignedFolders(stored, allFolderNames);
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
    parentFolder: effectiveFolder,
    assignedPageFolders,
    notes: stored.notes,
    createdAt: stored.createdAt,
    updatedAt: stored.updatedAt,
    lastOpenedAt: stored.lastOpenedAt,
    session,
    pageCount: assignedPageFolders.length,
    availablePageCount: allFolderNames.length,
  };
}
export async function listFacebookVias(): Promise<FacebookViaProfile[]> {
  const vias = await loadFacebookVias();
  const uniqueFolders = Array.from(new Set(vias.map((via) => via.parentFolder?.trim() || FB_VIA_DEFAULT_PAGES_ROOT).filter(Boolean)));
  const folderPages = new Map(await Promise.all(uniqueFolders.map(async (folder) => [folder, await scanPageFolderNames(folder).catch(() => [])] as const)));
  return Promise.all(vias.map((via) => toPublicProfile(via, folderPages)));
}
export async function queryFacebookVias(options: { page?: number; pageSize?: number; query?: string; selectedViaId?: string }): Promise<FacebookPaginatedViasResult> {
  const allVias = await listFacebookVias();
  const summary = {
    totalVias: allVias.length,
    totalUniquePages: new Set(allVias.flatMap((via) => via.assignedPageFolders)).size,
    openSessions: allVias.filter((via) => via.session === FB_VIA_UI.SESSION_OPEN).length,
    withProxyCount: allVias.filter((via) => via.hasProxy).length,
  };
  const needle = normalizeSearchText((options.query || "").trim());
  const filtered = needle ? allVias.filter((via) => [via.label, via.email, via.uid, via.parentFolder].some((field) => normalizeSearchText(field).includes(needle))) : allVias;
  const selectedVia = (options.selectedViaId ? allVias.find((via) => via.id === options.selectedViaId) : null) || allVias[0] || null;
  const paginated = paginateItems(filtered, options.page, options.pageSize);
  return {
    ...paginated,
    summary,
    allFilteredIds: filtered.map((via) => via.id),
    selectedVia,
  };
}
export async function listFacebookCatalogPages(rawFolder?: string): Promise<FacebookCatalogPage[]> {
  const targetFolder = (rawFolder || "").trim() || FB_VIA_DEFAULT_PAGES_ROOT;
  const [scanned, vias] = await Promise.all([scanPages(targetFolder), loadFacebookVias()]);
  const allNames = scanned.map((item) => item.folderName);
  const ownersByPage = new Map<string, { ids: string[]; labels: string[] }>();
  vias.forEach((via) => {
    const active = resolveActiveAssignedFolders(via, allNames);
    active.forEach((pageFolder) => {
      const entry = ownersByPage.get(pageFolder) ?? { ids: [], labels: [] };
      entry.ids.push(via.id);
      entry.labels.push(via.label);
      ownersByPage.set(pageFolder, entry);
    });
  });
  return scanned.map((page) => {
    const owners = ownersByPage.get(page.folderName);
    return { folderName: page.folderName, folderPath: page.folderPath, name: page.branding?.name || page.folderName, username: page.branding?.username || "", category: page.branding?.category || "", postCount: page.postCount, blogCount: page.blogCount, avatarFile: page.avatarFile, coverFile: page.coverFile, assignedViaIds: owners?.ids ?? [], assignedViaLabels: owners?.labels ?? [] };
  });
}
export async function queryFacebookCatalogPages(options: { folder?: string; page?: number; pageSize?: number; query?: string }): Promise<FacebookPaginatedCatalogResult> {
  const catalog = await listFacebookCatalogPages(options.folder);
  const needle = normalizeSearchText((options.query || "").trim());
  const filtered = needle ? catalog.filter((page) => [page.name, page.username, page.folderName, page.category].some((field) => normalizeSearchText(field).includes(needle))) : catalog;
  const paginated = paginateItems(filtered, options.page, options.pageSize);
  return {
    ...paginated,
    catalogTotalCount: catalog.length,
    allFilteredFolderNames: filtered.map((page) => page.folderName),
  };
}
export async function getFacebookViaDetail(id: string): Promise<FacebookViaDetail> {
  const vias = await loadFacebookVias();
  const stored = vias.find((via) => via.id === id);
  if (!stored) throw new Error(FB_VIA_ERRORS.VIA_NOT_FOUND);
  const profile = await toPublicProfile(stored);
  let account = emptyAccount();
  let proxy: StoredProxyConfig | null = null;
  const warnings: string[] = [];
  try {
    account = stored.account ? await decryptFacebookAccount(stored.account) : emptyAccount();
    const failedFields = stored.account
      ? FB_VIA_STORE.SECRET_FIELDS.filter((field) => Boolean(stored.account?.[field]) && !account[field])
      : [];
    if (failedFields.length) warnings.push("Một số trường đăng nhập không giải mã được (" + failedFields.join(", ") + "). Hãy nhập lại các trường đang trống và lưu Via.");
  } catch {
    warnings.push("Không đọc được thông tin đăng nhập đã mã hóa. Dữ liệu Via chưa bị xóa, nhưng cần lưu lại cookie hoặc thông tin đăng nhập.");
  }
  try {
    proxy = stored.proxy ? await decryptProxyConfig(stored.proxy) : null;
  } catch {
    warnings.push("Không đọc được proxy đã mã hóa. Hãy lưu lại proxy nếu Via cần dùng proxy.");
  }
  return { ...profile, uid: account.uid || "", password: account.password || "", twoFactor: account.twoFactor || "", email: account.email || "", emailPassword: account.emailPassword || "", secondaryMail: account.secondaryMail || "", cookie: account.cookie || "", userAgent: account.userAgent || "", proxy: formatStoredProxyString(proxy), ...(warnings.length ? { warning: warnings.join(" ") } : {}) };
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
            let existingDecrypted: StoredFacebookAccount | null = null;
            try {
              existingDecrypted = existing?.account ? await decryptFacebookAccount(existing.account) : null;
            } catch {
              // The user is explicitly supplying account fields again. Keep the
              // encrypted record untouched until the new values are re-encrypted.
              existingDecrypted = null;
            }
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
    const rawFolderInput = (input.parentFolder || "").trim();
    const resolvedParentFolder = await resolvePagesRootPath(rawFolderInput || existing?.parentFolder || FB_VIA_DEFAULT_PAGES_ROOT);
    const allFolderNames = await scanPageFolderNames(resolvedParentFolder).catch(() => []);
    const assignedPageFolders = Array.isArray(input.assignedPageFolders) ? sanitizeFolderList(input.assignedPageFolders) : existing ? resolveActiveAssignedFolders(existing, allFolderNames) : [];
    const nextRecord: StoredFacebookVia = { id: existing?.id || createFacebookViaId(), label, parentFolder: resolvedParentFolder, assignedPageFolders, notes: (input.notes || "").trim(), account: hasAccountData ? account : null, proxy, createdAt: existing?.createdAt || now, updatedAt: now, lastOpenedAt: existing?.lastOpenedAt || null };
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
  const normalizedItems = await Promise.all(
    (rawInputs as FacebookViaInput[]).map(async (rawItem) => {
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
      const resolvedFolder = await resolvePagesRootPath((rawItem?.parentFolder || "").trim() || FB_VIA_DEFAULT_PAGES_ROOT);
      return { label: (rawItem?.label || "").trim() || FB_VIA_UI.autoViaLabel(uid), parentFolder: resolvedFolder, assignedPageFolders: sanitizeFolderList(rawItem?.assignedPageFolders), notes: (rawItem?.notes || "").trim(), fields, parsedProxy };
    }),
  );
  const createdRecords: StoredFacebookVia[] = await Promise.all(
    normalizedItems.map(async (item) => ({ id: createFacebookViaId(), label: item.label, parentFolder: item.parentFolder, assignedPageFolders: item.assignedPageFolders, notes: item.notes, account: await encryptFacebookAccount(item.fields), proxy: item.parsedProxy ? await encryptProxyConfig(item.parsedProxy) : null, createdAt: now, updatedAt: now, lastOpenedAt: null })),
  );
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
    let account = emptyAccount();
    let proxy: StoredProxyConfig | null = null;
    const warnings: string[] = [];
    try {
      account = via.account ? await decryptFacebookAccount(via.account) : emptyAccount();
      const failedFields = via.account
        ? FB_VIA_STORE.SECRET_FIELDS.filter((field) => Boolean(via.account?.[field]) && !account[field])
        : [];
      if (failedFields.length) warnings.push("Một số trường đăng nhập không giải mã được (" + failedFields.join(", ") + "). Hãy lưu lại cookie nếu Chrome cần đăng nhập.");
    } catch {
      // A DPAPI/master-key mismatch must not prevent opening the existing
      // isolated Chrome profile. The stored secrets remain untouched and the
      // user can re-save the Via credentials after Chrome opens.
      warnings.push("Không đọc được dữ liệu đăng nhập đã mã hóa. Chrome sẽ mở bằng phiên đã lưu; hãy lưu lại cookie nếu cần.");
    }
    if (via.proxy) {
      try {
        proxy = await decryptProxyConfig(via.proxy);
      } catch {
        warnings.push("Không đọc được proxy đã mã hóa. Chrome sẽ mở không dùng proxy, hãy lưu lại proxy nếu cần.");
      }
    }
    const result = await openFacebookViaBrowser(id, account, proxy, via.label, options);
    if (warnings.length) result.warning = [warnings.join(" "), result.warning].filter(Boolean).join(" ");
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
        const picked = String(parseJson<{ folderPath?: string }>(output)?.folderPath || "");
        if (!picked) {
          resolve("");
          return;
        }
        resolvePagesRootPath(picked)
          .then(resolve)
          .catch(() => resolve(picked));
      } catch {
        reject(new Error(FB_VIA_ERRORS.PICKER_READ_FAILED));
      }
    });
  });
}
const toFacebookPageDto = (viaId: string, page: ScannedPage, hasGraphToken = false): FacebookPage => ({
  viaId,
  folderName: page.folderName,
  folderPath: page.folderPath,
  name: page.branding?.name || page.folderName,
  username: page.branding?.username || "",
  category: page.branding?.category || "",
  bio: page.branding?.bio || "",
  linkDisplayName: page.branding?.linkDisplayName || "",
  websiteUrl: page.branding?.websiteUrl || FB_VIA_SCAN.DEFAULT_WEBSITE_URL,
  websiteAdminUrl: page.branding?.websiteAdminUrl || FB_VIA_SCAN.DEFAULT_WEBSITE_ADMIN_URL,
  email: page.branding?.email || "",
  niche: page.branding?.niche || "",
  events: page.branding?.events ?? [],
  followersCount: page.branding?.followersCount ?? 0,
  talkingAboutCount: page.branding?.talkingAboutCount ?? 0,
  followersDelta: page.branding?.followersDelta ?? 0,
  audienceSnapshot: page.branding?.audienceSnapshot,
  followerHistory: page.branding?.followerHistory,
  followersFetchedAt: page.branding?.followersFetchedAt ?? null,
  facebookPageUrl: page.branding?.facebookPageUrl || "",
  hasGraphToken,
  postCount: page.postCount,
  blogCount: page.blogCount,
  adsCount: page.adsCount,
  hasBranding: Boolean(page.branding),
  avatarFile: page.avatarFile,
  coverFile: page.coverFile,
  schedule: page.branding?.schedule || defaultPageScheduleConfig(),
});
export async function listFacebookViaPages(viaId: string): Promise<FacebookPage[]> {
  const vias = await loadFacebookVias();
  const via = vias.find((entry) => entry.id === viaId);
  if (!via) throw new Error(FB_VIA_ERRORS.VIA_NOT_FOUND);
  const pagesRoot = await resolvePagesRootPath(via.parentFolder || FB_VIA_DEFAULT_PAGES_ROOT);
  if (!pagesRoot) return [];
  const [allScanned, encryptedTokens] = await Promise.all([scanPages(pagesRoot), loadEncryptedPageGraphTokens()]);
  const activeNames = new Set(
    resolveActiveAssignedFolders(
      via,
      allScanned.map((item) => item.folderName),
    ),
  );
  return allScanned
    .filter((page) => activeNames.has(page.folderName))
    .map((page) => toFacebookPageDto(viaId, page, Boolean(encryptedTokens[page.folderName])));
}
export async function queryFacebookViaPages(viaId: string, options: { page?: number; pageSize?: number; selectedPageFolder?: string }): Promise<FacebookPaginatedPagesResult> {
  const allPages = await listFacebookViaPages(viaId);
  const selectedPage = (options.selectedPageFolder ? allPages.find((page) => page.folderName === options.selectedPageFolder) : null) || null;
  const paginated = paginateItems(allPages, options.page, options.pageSize);
  return {
    ...paginated,
    allPages: allPages.map((page) => ({ folderName: page.folderName, name: page.name, username: page.username, postCount: page.postCount, blogCount: page.blogCount })),
    selectedPage,
  };
}
export async function assignFacebookViaPages(viaId: string, rawPageFolders: unknown, rawParentFolder?: string): Promise<FacebookPage[]> {
  const cleanFolders = sanitizeFolderList(rawPageFolders);
  await withFacebookViasLock(async () => {
    const vias = await loadFacebookVias();
    const index = vias.findIndex((entry) => entry.id === viaId);
    if (index === -1) throw new Error(FB_VIA_ERRORS.VIA_NOT_FOUND);
    const current = vias[index];
    const nextParent = rawParentFolder && rawParentFolder.trim() ? await resolvePagesRootPath(rawParentFolder.trim()) : await resolvePagesRootPath(current.parentFolder || FB_VIA_DEFAULT_PAGES_ROOT);
    const nextRecord: StoredFacebookVia = { ...current, parentFolder: nextParent, assignedPageFolders: cleanFolders, updatedAt: new Date().toISOString() };
    delete nextRecord.excludedPageFolders;
    vias[index] = nextRecord;
    await saveFacebookVias(vias);
  });
  return listFacebookViaPages(viaId);
}
export async function removeFacebookViaPages(viaId: string, rawPageFolders: unknown): Promise<FacebookPage[]> {
  const folderSet = new Set(sanitizeFolderList(rawPageFolders));
  if (!folderSet.size) throw new Error(FB_VIA_ERRORS.DELETE_PAGES_EMPTY);
  await withFacebookViasLock(async () => {
    const vias = await loadFacebookVias();
    const index = vias.findIndex((entry) => entry.id === viaId);
    if (index === -1) throw new Error(FB_VIA_ERRORS.VIA_NOT_FOUND);
    const current = vias[index];
    const allFolderNames = await scanPageFolderNames(current.parentFolder || FB_VIA_DEFAULT_PAGES_ROOT).catch(() => []);
    const active = resolveActiveAssignedFolders(current, allFolderNames);
    const remaining = active.filter((name) => !folderSet.has(name));
    const nextRecord: StoredFacebookVia = { ...current, assignedPageFolders: remaining, updatedAt: new Date().toISOString() };
    delete nextRecord.excludedPageFolders;
    vias[index] = nextRecord;
    await saveFacebookVias(vias);
  });
  return listFacebookViaPages(viaId);
}
export async function restoreFacebookViaPages(viaId: string): Promise<FacebookPage[]> {
  const vias = await loadFacebookVias();
  const current = vias.find((entry) => entry.id === viaId);
  if (!current) throw new Error(FB_VIA_ERRORS.VIA_NOT_FOUND);
  const allFolderNames = await scanPageFolderNames(current.parentFolder || FB_VIA_DEFAULT_PAGES_ROOT);
  return assignFacebookViaPages(viaId, allFolderNames);
}
const parseClock = (clock: string, fallbackHour: number, fallbackMinute: number): { hour: number; minute: number } => {
  const parts = clock.split(FB_VIA_SCHEDULE.TIME_SEP).map(Number);
  if (parts.length !== 2 || !parts.every(Number.isFinite)) return { hour: fallbackHour, minute: fallbackMinute };
  return { hour: Math.min(23, Math.max(0, parts[0])), minute: Math.min(59, Math.max(0, parts[1])) };
};
const buildScheduledSlotFromConfig = (schedule: FacebookPageScheduleConfig, zeroBasedIndex: number): string => {
  const dateParts = schedule.startDate.split(FB_VIA_SCHEDULE.DATE_SEP).map(Number);
  const baseYear = dateParts[0] && Number.isFinite(dateParts[0]) ? dateParts[0] : new Date().getFullYear();
  const baseMonthIndex = dateParts[1] && Number.isFinite(dateParts[1]) ? dateParts[1] - 1 : FB_VIA_SCHEDULE.START_MONTH_INDEX;
  const baseDay = dateParts[2] && Number.isFinite(dateParts[2]) ? dateParts[2] : FB_VIA_SCHEDULE.START_DAY;
  const morning = parseClock(schedule.morningTime, FB_VIA_SCHEDULE.MORNING_HOUR, FB_VIA_SCHEDULE.SLOT_MINUTE);
  const evening = parseClock(schedule.eveningTime, FB_VIA_SCHEDULE.EVENING_HOUR, FB_VIA_SCHEDULE.SLOT_MINUTE);
  const slotIndex = schedule.firstDayEveningOnly ? zeroBasedIndex + 1 : zeroBasedIndex;
  const dayOffset = Math.floor(slotIndex / FB_VIA_SCHEDULE.POSTS_PER_DAY);
  const targetClock = slotIndex % FB_VIA_SCHEDULE.POSTS_PER_DAY === 0 ? morning : evening;
  return new Date(baseYear, baseMonthIndex, baseDay + dayOffset, targetClock.hour, targetClock.minute, 0, 0).toISOString();
};
const resolveDiskIsAiImage = (rawDisk: DiskPostJson | null | undefined): boolean | undefined => {
  if (!rawDisk) return undefined;
  if (typeof rawDisk.isAiImage === "boolean") return rawDisk.isAiImage;
  const legacyBag = rawDisk as unknown as Record<string, unknown>;
  const rawOrigin = String(legacyBag.imageSource ?? legacyBag.imageSourceMode ?? legacyBag.imageOrigin ?? "").trim();
  if (/^(?:ai|ai_generated)$/i.test(rawOrigin)) return true;
  // Legacy REAL_HD alone identifies a source, not proof that sharpening ran.
  if (/^(?:real|fb_native_color)$/i.test(rawOrigin)) return false;
  return undefined;
};
const toDiskPostJson = (entry: ScannedPost, schedule: FacebookPageScheduleConfig, index: number, nowIso: string): { meta: DiskPostJson; dirty: boolean } => {
  const existing = entry.diskMeta;
  const resolvedIsAiImage = resolveDiskIsAiImage(existing);
  const slotZeroIndex = entry.order > 0 ? entry.order - 1 : index;
  const scheduledAt = existing?.scheduledAt || buildScheduledSlotFromConfig(schedule, slotZeroIndex);
  const status = existing?.status || FB_VIA_UI.STATUS_DRAFT;
  const postedAt = status === FB_VIA_UI.STATUS_POSTED ? existing?.postedAt || scheduledAt : existing?.postedAt || null;
  const primaryMedia = (existing?.mediaFile && entry.assets.some((asset) => asset.fileName === existing.mediaFile) ? existing.mediaFile : entry.assets[0]?.fileName) || "";
  const rawDiskBlogStatus = existing?.blog?.status;
  const preservedDiskBlogStatus: DiskPostBlogStatus =
    !entry.hasBlogContent && rawDiskBlogStatus === FB_VIA_SCAN.BLOG_NONE
      ? FB_VIA_SCAN.BLOG_NONE
      : entry.hasBlogContent && rawDiskBlogStatus === FB_VIA_SCAN.BLOG_READY
        ? FB_VIA_SCAN.BLOG_READY
        : entry.blogStatus;
  const dirty = !existing || !existing.scheduledAt || (status === FB_VIA_UI.STATUS_POSTED && !existing.postedAt);
  const hasExplicitDiskImageText = Boolean(existing && Object.hasOwn(existing, "imageText"));
  const resolvedImageText = normalizeDiskImageText(existing?.imageText) || entry.imageText;
  const normalizedReplySession = normalizeDiskCommentReplySession(existing?.commentReplySession);
  const meta: DiskPostJson = {
    schemaVersion: 1,
    order: entry.order,
    contentKind: entry.contentKind,
    ...(hasExplicitDiskImageText || resolvedImageText ? { imageText: resolvedImageText } : {}),
    ...(resolvedIsAiImage !== undefined ? { isAiImage: resolvedIsAiImage } : {}),
    mediaFile: primaryMedia,
    ...(Array.isArray(existing?.photoRights) ? {photoRights: existing.photoRights} : {}),
    publishedWithoutImage: existing?.publishedWithoutImage,
    layoutId: existing?.layoutId,
    ...(isFacebookPostRole(existing?.role) ? { role: existing.role } : {}),
    imageStyle: existing?.imageStyle,
    layoutVariant: existing?.layoutVariant,
    ...(isLinkPointer(existing?.linkPointer) ? { linkPointer: existing.linkPointer } : {}),
    ...(isContentFormat(existing?.contentFormat) ? { contentFormat: existing.contentFormat } : {}),
    imageSourceMode: existing?.imageSourceMode,
    status,
    scheduledAt,
    postedAt,
    postUrl: existing?.postUrl || "",
    notes: existing?.notes || "",
    metrics: normalizePostMetrics(existing?.metrics),
    ...(existing?.linkHijackPlan ? { linkHijackPlan: existing.linkHijackPlan } : {}),
    ...(normalizedReplySession ? { commentReplySession: normalizedReplySession } : {}),
    blog: { publishedAt: existing?.blog?.publishedAt, markedAt: existing?.blog?.markedAt, status: preservedDiskBlogStatus, title: entry.blogTitle, slug: entry.blogSlug, metaDescription: entry.blogMeta, url: entry.blogUrl, note: entry.blogNote },
    ...(existing?.postDeleted ? { postDeleted: true } : {}),
    ...(existing?.blogDeleted ? { blogDeleted: true } : {}),
    createdAt: existing?.createdAt || nowIso,
    updatedAt: dirty ? nowIso : existing?.updatedAt || nowIso,
  };
  return { meta, dirty };
};
const toFacebookPostDto = (viaId: string, pageFolder: string, entry: ScannedPost, meta: DiskPostJson): FacebookPost => {
  const blogRemoved = meta.blogDeleted === true;
  const normalizedReplySession = normalizeDiskCommentReplySession(meta.commentReplySession);
  return {
    id: pagePostId(pageFolder, entry.folderName),
    order: entry.order,
    viaId,
    pageFolder,
    folderName: entry.folderName,
    folderPath: entry.folderPath,
    publishedWithoutImage: meta.publishedWithoutImage,
    layoutId: meta.layoutId,
    ...(isFacebookPostRole(meta.role) ? { role: meta.role } : {}),
    imageStyle: meta.imageStyle,
    layoutVariant: meta.layoutVariant,
    ...(isLinkPointer(meta.linkPointer) ? { linkPointer: meta.linkPointer } : {}),
    ...(isContentFormat(meta.contentFormat) ? { contentFormat: meta.contentFormat } : {}),
    caption: entry.caption,
    comment: entry.comment,
    imageText: normalizeDiskImageText(meta.imageText) || entry.imageText,
    blogTitle: blogRemoved ? "" : entry.blogTitle || meta.blog.title || "",
    blogSlug: blogRemoved ? "" : entry.blogSlug || meta.blog.slug || "",
    blogMeta: blogRemoved ? "" : entry.blogMeta || meta.blog.metaDescription || "",
    blogPublishedAt: blogRemoved ? undefined : meta.blog.publishedAt,
    blogMarkedAt: blogRemoved ? undefined : meta.blog.markedAt,
    blogBody: blogRemoved ? "" : entry.blogBody,
    blogStatus: blogRemoved ? FB_VIA_SCAN.BLOG_NOT_UPLOADED : normalizeBlogStatus(meta.blog.status, entry.hasBlogContent),
    blogUrl: blogRemoved ? "" : (meta.blog.url ?? entry.blogUrl),
    blogNote: blogRemoved ? "" : (meta.blog.note ?? entry.blogNote),
    blogAssets: blogRemoved ? [] : entry.blogAssets,
    contentKind: entry.contentKind,
    imageSourceMode: meta.imageSourceMode && ["REAL_HD","AI_RESTORED_REAL","AI_EXTENDED_REAL","AI_GENERATED"].includes(meta.imageSourceMode) ? meta.imageSourceMode : undefined,
    ...(typeof meta.isAiImage === "boolean" ? { isAiImage: meta.isAiImage } : {}),
    assets: entry.assets,
    status: meta.status,
    scheduledAt: meta.scheduledAt,
    postedAt: meta.postedAt,
    postUrl: meta.postUrl,
    notes: meta.notes,
    metrics: normalizePostMetrics(meta.metrics),
    ...(meta.linkHijackPlan ? { linkHijackPlan: meta.linkHijackPlan } : {}),
    ...(normalizedReplySession ? { commentReplySession: normalizedReplySession } : {}),
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
  };
};
async function resolveViaPagesRoot(viaId: string): Promise<string> {
  const vias = await loadFacebookVias();
  const via = vias.find((entry) => entry.id === viaId);
  if (!via) throw new Error(FB_VIA_ERRORS.VIA_NOT_FOUND);
  const root = await resolvePagesRootPath(via.parentFolder || FB_VIA_DEFAULT_PAGES_ROOT);
  if (!root) throw new Error(FB_VIA_ERRORS.VIA_NO_FOLDER);
  return root;
}
function containedPath(root: string, ...segments: string[]): string {
  const base = path.resolve(root);
  const target = path.resolve(base, ...segments);
  const rel = path.relative(base, target);
  if (rel.startsWith(FB_VIA_UI.RELATIVE_PARENT) || path.isAbsolute(rel)) throw new Error(FB_VIA_ERRORS.INVALID_PATH);
  return target;
}
export async function listFacebookPagePosts(viaId: string, pageFolder: string, scope: FacebookAssetScope = FB_VIA_SCAN.SCOPE_POST): Promise<FacebookPost[]> {
  const pagesRoot = await resolveViaPagesRoot(viaId);
  const pageFolderPath = containedPath(pagesRoot, pageFolder);
  return withPagePostsLock(pageFolderPath, async () => {
    const [branding, scanned] = await Promise.all([scanBranding(pageFolderPath), scanPosts(pageFolderPath)]);
    const schedule = branding?.schedule || defaultPageScheduleConfig();
    const nowIso = new Date().toISOString();
    const activeEntries = scanned
      .map((entry, index) => ({ entry, index }))
      .filter(({ entry }) => (scope === FB_VIA_SCAN.SCOPE_BLOG ? !entry.blogDeleted && entry.hasBlogContent : !entry.postDeleted));
    const resolved = await Promise.all(
      activeEntries.map(async ({ entry, index }) => {
        const { meta, dirty } = toDiskPostJson(entry, schedule, index, nowIso);
        if (dirty) await writePostJsonFile(entry.folderPath, meta).catch(() => undefined);
        return toFacebookPostDto(viaId, pageFolder, entry, meta);
      }),
    );
    if (scope === FB_VIA_SCAN.SCOPE_POST && resolved.length) {
      const plan = await readSavedFacebookAiMarketingPlan(pageFolderPath);
      if (plan) attachLayoutSuggestions(resolved, [plan,...Object.values(plan.recentDays??{})].flatMap(day=>day.slots));
    }
    return resolved;
  });
}
export async function queryFacebookPagePosts(viaId: string, pageFolder: string, options: FacebookPostsQueryOptions = {}): Promise<FacebookPaginatedPostsResult> {
  const activeScope: FacebookAssetScope = options.scope === FB_VIA_SCAN.SCOPE_BLOG ? FB_VIA_SCAN.SCOPE_BLOG : FB_VIA_SCAN.SCOPE_POST;
  const allPosts = await listFacebookPagePosts(viaId, pageFolder, activeScope);
  return projectPaginatedFacebookPosts(allPosts, activeScope, options);
}
const delayMs = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const isWindowsTransientLock = (error: unknown): boolean => {
  const code = (error as NodeJS.ErrnoException)?.code;
  return Boolean(code && (FB_VIA_STORE.WIN_LOCK_CODES as readonly string[]).includes(code));
};
const pagePostsLocks = new Map<string, Promise<void>>();
async function withPagePostsLock<T>(pageFolderPath: string, task: () => Promise<T>): Promise<T> {
  const lockKey = path.resolve(pageFolderPath).toLowerCase();
  const prev = pagePostsLocks.get(lockKey) ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = prev.then(() => gate);
  pagePostsLocks.set(lockKey, chained);
  await prev;
  try {
    return await task();
  } finally {
    release();
    if (pagePostsLocks.get(lockKey) === chained) pagePostsLocks.delete(lockKey);
  }
}
async function renameWithWindowsRetry(srcPath: string, destPath: string): Promise<void> {
  let lastError: unknown;
  for (let attempt = 0; attempt < FB_VIA_SCAN.RENAME_RETRY_COUNT; attempt++) {
    try {
      await fs.promises.rename(srcPath, destPath);
      return;
    } catch (error) {
      lastError = error;
      if (!isWindowsTransientLock(error) || attempt === FB_VIA_SCAN.RENAME_RETRY_COUNT - 1) throw error;
      await delayMs(FB_VIA_SCAN.RENAME_RETRY_BASE_MS * (attempt + 1));
    }
  }
  throw lastError;
}
async function renamePostDirectoryStrict(srcPath: string, destPath: string): Promise<void> {
  const srcStat = await fs.promises.stat(srcPath).catch(() => null);
  if (!srcStat || !srcStat.isDirectory()) throw new Error(FB_VIA_ERRORS.POST_NOT_FOUND);
  const destStat = await fs.promises.stat(destPath).catch(() => null);
  if (destStat) throw new Error(FB_VIA_ERRORS.REORDER_DEST_OCCUPIED);
  try {
    await renameWithWindowsRetry(srcPath, destPath);
  } catch (error) {
    if (isWindowsTransientLock(error)) throw new Error(FB_VIA_ERRORS.REORDER_FOLDER_LOCKED);
    throw error;
  }
}
export async function deleteFacebookPagePosts(
  viaId: string, pageFolder: string, rawPostFolders: unknown, scope: FacebookAssetScope, hardDelete = false,
): Promise<FacebookDeletePostsResult> {
  const pagesRoot = await resolveViaPagesRoot(viaId);
  if (!pageFolder || path.basename(pageFolder) !== pageFolder || pageFolder === "." || pageFolder === "..") throw new Error(FB_VIA_ERRORS.INVALID_PATH);
  return deletePostsFromPageFolder(containedPath(pagesRoot, pageFolder), rawPostFolders, scope, hardDelete);
}

async function checkDirectory(dir: string) {
  const stat = await fs.promises.lstat(dir);
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error(FB_VIA_ERRORS.INVALID_PATH);
}

export async function deletePostsFromPageFolder(
  pageFolderPath: string, rawPostFolders: unknown, scope: FacebookAssetScope, hardDelete = false,
): Promise<FacebookDeletePostsResult> {
  if (scope !== FB_VIA_SCAN.SCOPE_POST && scope !== FB_VIA_SCAN.SCOPE_BLOG) throw new Error(FB_VIA_ERRORS.INVALID_PATH);
  if (!Array.isArray(rawPostFolders) || !rawPostFolders.length) throw new Error(FB_VIA_ERRORS.DELETE_POSTS_EMPTY);
  const targets = new Set<string>();
  for (const name of rawPostFolders) {
    if (typeof name !== "string" || path.basename(name) !== name || name === "." || name === ".." || !isFacebookPostSubfolder(name)) throw new Error(FB_VIA_ERRORS.INVALID_PATH);
    targets.add(name);
  }
  return withPagePostsLock(pageFolderPath, async () => {
    await checkDirectory(pageFolderPath);
    const postsRoot = await resolvePagePostsRoot(pageFolderPath);
    await checkDirectory(postsRoot);
    const [branding, entries] = await Promise.all([scanBranding(pageFolderPath), scanPosts(pageFolderPath)]);
    const schedule = branding?.schedule || defaultPageScheduleConfig();
    const web = scope === FB_VIA_SCAN.SCOPE_BLOG;
    const trashRoot = path.join(pageFolderPath, FB_VIA_SCAN.TRASH_DIR);
    const trashDir = hardDelete ? "" : path.join(trashRoot, web ? FB_VIA_SCAN.TRASH_BLOGS_SUBDIR : FB_VIA_SCAN.TRASH_POSTS_SUBDIR);
    let deletedCount = 0;
    for (const [index, entry] of entries.entries()) {
      if (!targets.has(entry.folderName) || (web ? !entry.hasBlogContent : entry.postDeleted)) continue;
      const folder = entry.folderPath;
      await checkDirectory(folder);
      const nowIso = new Date().toISOString();
      const { meta } = toDiskPostJson(entry, schedule, index, nowIso);
      // The Facebook post owns its local article. Deleting just the article keeps the post.
      const blogDirs = new Set<string>([FB_VIA_SCAN.BLOG_DIR, FB_VIA_SCAN.LEGACY_BLOG_IMG_DIR]);
      const names = new Set<string>([...blogDirs, FB_VIA_SCAN.LEGACY_BLOG_FILE, FB_VIA_SCAN.BLOG_STATUS_FILE]);
      if (!web) {
        names.add(FB_VIA_SCAN.CAPTION_FILE);
        names.add(FB_VIA_SCAN.LEGACY_CAPTION_FILE);
        for (const asset of entry.assets) names.add(asset.fileName);
      }
      const files = await fs.promises.readdir(folder, { withFileTypes: true });
      const selected = files.filter(file => names.has(file.name) || names.has(file.name.toLowerCase()));
      for (const file of selected) {
        const directory = blogDirs.has(file.name.toLowerCase());
        if (directory ? !file.isDirectory() : !file.isFile()) throw new Error(FB_VIA_ERRORS.INVALID_PATH);
      }
      const json = files.find(file => file.name.toLowerCase() === FB_VIA_SCAN.POST_JSON_FILE);
      if (json && (!json.isFile() || !entry.diskMeta)) throw new Error(FB_VIA_ERRORS.INVALID_PATH);
      const last = !web || entry.postDeleted;
      const emptyAfter = last && files.every(file => file === json || selected.includes(file));
      if (emptyAfter && json) selected.push(json);
      if (!hardDelete) {
        for (const dir of [trashRoot, trashDir]) {
          await fs.promises.mkdir(dir, { recursive: true });
          await checkDirectory(dir);
        }
      }
      // Stage only the selected files. Never recursively remove the shared post folder.
      const stage = await fs.promises.mkdtemp(path.join(hardDelete ? postsRoot : trashDir, hardDelete ? "_delete_" : entry.folderName + "_"));
      const moved: string[] = [];
      try {
        if (!hardDelete) {
          const snapshot = web
            ? { blog: meta.blog, blogTitle: entry.blogTitle, blogSlug: entry.blogSlug, blogMeta: entry.blogMeta }
            : { status: meta.status, scheduledAt: meta.scheduledAt, postedAt: meta.postedAt, postUrl: meta.postUrl, notes: meta.notes, caption: entry.caption, comment: entry.comment, blog: meta.blog };
          await performAtomicDiskWrite(path.join(stage, web ? FB_VIA_SCAN.TRASH_BLOG_SNAPSHOT_FILE : FB_VIA_SCAN.TRASH_POST_SNAPSHOT_FILE),
            stringifyJson({ folderName: entry.folderName, order: meta.order, ...snapshot, originalMeta: entry.diskMeta, deletedAt: nowIso }, null, 2) + "\n");
        }
        for (const { name } of selected) {
          await renameWithWindowsRetry(path.join(folder, name), path.join(stage, name));
          moved.push(name);
        }
        if (emptyAfter) {
          await fs.promises.rmdir(folder);
        } else {
          const next: DiskPostJson = { ...meta, ...entry.diskMeta, updatedAt: nowIso };
          next.blogDeleted = true;
          next.blog = { status: FB_VIA_SCAN.BLOG_NOT_UPLOADED, title: "", slug: "", metaDescription: "", url: "", note: "" };
          if (!web) {
            next.postDeleted = true;
            next.mediaFile = "";
          }
          await writePostJsonFile(folder, next);
        }
      } catch (error) {
        for (const name of moved.reverse()) await renameWithWindowsRetry(path.join(stage, name), path.join(folder, name));
        await fs.promises.rm(stage, { recursive: true, force: true });
        throw error;
      }
      if (hardDelete) await fs.promises.rm(stage, { recursive: true, force: true });
      deletedCount++;
    }
    return { deletedCount, hardDelete, trashDir };
  });
}
const resolveNumericFolderPadWidth = (folderNames: readonly string[]): number => {
  const numericLengths = folderNames.filter((name) => /^\d+$/.test(name)).map((name) => name.length);
  return numericLengths.length ? Math.max(FB_VIA_SCAN.REORDER_PAD_DIGITS, ...numericLengths) : FB_VIA_SCAN.REORDER_PAD_DIGITS;
};
const syncNotesScheduleForSlot = (notes: string, nextScheduledIso: string | null): string => {
  if (!notes.trim() || !nextScheduledIso) return notes;
  const date = new Date(nextScheduledIso);
  if (Number.isNaN(date.getTime())) return notes;
  const hh = FB_VIA_UI.pad2(date.getHours());
  const mm = FB_VIA_UI.pad2(date.getMinutes());
  const dd = FB_VIA_UI.pad2(date.getDate());
  const mo = FB_VIA_UI.pad2(date.getMonth() + 1);
  const yyyy = String(date.getFullYear());
  return notes
    .replace(/\b\d{1,2}:\d{2}(\s+VN\s+)\d{1,2}\/\d{1,2}(?:\/(\d{4}))?\b/gi, (_, sep: string, yearPart?: string) => (yearPart ? `${hh}:${mm}${sep}${dd}/${mo}/${yyyy}` : `${hh}:${mm}${sep}${dd}/${mo}`))
    .replace(/\b\d{1,2}\/\d{1,2}(?:\/(\d{4}))?(\s+)\d{1,2}:\d{2}(\s+VN)\b/gi, (_, yearPart: string | undefined, midSep: string, vnSuffix: string) => (yearPart ? `${dd}/${mo}/${yyyy}${midSep}${hh}:${mm}${vnSuffix}` : `${dd}/${mo}${midSep}${hh}:${mm}${vnSuffix}`));
};
const replaceOrderBoundTokens = (raw: string, oldOrder: number, newOrder: number, fallbackPad: number): string => {
  if (!raw || oldOrder === newOrder) return raw;
  const utmPattern = new RegExp(`([?&]utm_content=[^&\\s]*?_post)(0*${oldOrder})\\b`, "gi");
  return raw.replace(utmPattern, (_, prefix: string, digits: string) => `${prefix}${String(newOrder).padStart(Math.max(digits.length, fallbackPad), "0")}`);
};
async function syncPositionBoundPostFiles(folderPath: string, currentMeta: DiskPostJson, oldOrder: number, newOrder: number, nextScheduledAt: string, padWidth: number, nowIso: string): Promise<DiskPostJson> {
  let nextMediaFile = currentMeta.mediaFile;
  if (oldOrder !== newOrder) {
    const numberedAssetPattern = new RegExp(`^(post_)(0*${oldOrder})(\\.[a-z0-9]+)$`, "i");
    const entries = await fs.promises.readdir(folderPath, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const match = numberedAssetPattern.exec(entry.name);
      if (!match) continue;
      const nextDigits = String(newOrder).padStart(match[2].length, "0");
      const nextFileName = `${match[1]}${nextDigits}${match[3]}`;
      const nextFilePath = path.join(folderPath, nextFileName);
      const exists = await fs.promises.stat(nextFilePath).then(() => true).catch(() => false);
      if (!exists) {
        await renameWithWindowsRetry(path.join(folderPath, entry.name), nextFilePath);
        if (nextMediaFile.toLowerCase() === entry.name.toLowerCase()) nextMediaFile = nextFileName;
      }
    }
    for (const captionFile of [FB_VIA_SCAN.CAPTION_FILE, FB_VIA_SCAN.LEGACY_CAPTION_FILE]) {
      const captionPath = path.join(folderPath, captionFile);
      const rawText = await fs.promises.readFile(captionPath, FB_VIA_STORE.UTF8).catch(() => "");
      if (!rawText) continue;
      const updatedText = replaceOrderBoundTokens(rawText, oldOrder, newOrder, padWidth);
      if (updatedText !== rawText) await performAtomicDiskWrite(captionPath, updatedText);
    }
  }
  const syncedNotes = replaceOrderBoundTokens(syncNotesScheduleForSlot(currentMeta.notes, nextScheduledAt), oldOrder, newOrder, padWidth);
  const syncedBlogUrl = currentMeta.blog.url ? replaceOrderBoundTokens(currentMeta.blog.url, oldOrder, newOrder, padWidth) : currentMeta.blog.url;
  const nextMeta: DiskPostJson = {
    ...currentMeta,
    order: newOrder,
    mediaFile: nextMediaFile,
    scheduledAt: nextScheduledAt,
    notes: syncedNotes,
    blog: { ...currentMeta.blog, url: syncedBlogUrl },
    updatedAt: nowIso,
  };
  await writePostJsonFile(folderPath, nextMeta);
  return nextMeta;
}
export async function reorderFacebookPagePost(viaId: string, pageFolder: string, rawInput: FacebookReorderPostInput): Promise<FacebookReorderPostResult> {
  const sourceFolder = String(rawInput?.sourceFolder || "").trim();
  if (!sourceFolder || sourceFolder.startsWith(FB_VIA_SCAN.UNDERSCORE_PREFIX) || !isFacebookPostSubfolder(sourceFolder)) {
    throw new Error(FB_VIA_ERRORS.POST_NOT_FOUND);
  }
  const targetOrder = Number(rawInput?.targetOrder);
  if (!Number.isInteger(targetOrder) || targetOrder < FB_VIA_SCAN.REORDER_MIN_ORDER || targetOrder > FB_VIA_SCAN.REORDER_MAX_ORDER) {
    throw new Error(FB_VIA_ERRORS.REORDER_INVALID_ORDER);
  }
  const pagesRoot = await resolveViaPagesRoot(viaId);
  const pageFolderPath = containedPath(pagesRoot, pageFolder);
  return withPagePostsLock(pageFolderPath, async () => {
    const postsRoot = await resolvePagePostsRoot(pageFolderPath);
    const [branding, scannedList] = await Promise.all([scanBranding(pageFolderPath), scanPosts(pageFolderPath)]);
    const sourceIndex = scannedList.findIndex((item) => item.folderName === sourceFolder);
    if (sourceIndex === -1) throw new Error(FB_VIA_ERRORS.POST_NOT_FOUND);
    const sourceEntry = scannedList[sourceIndex];
    if (sourceEntry.order === targetOrder) throw new Error(FB_VIA_ERRORS.REORDER_SAME_ORDER);
    const schedule = branding?.schedule || defaultPageScheduleConfig();
    const nowIso = new Date().toISOString();
    const { meta: sourceMeta } = toDiskPostJson(sourceEntry, schedule, sourceIndex, nowIso);
    if (!sourceEntry.postDeleted && sourceMeta.status === FB_VIA_UI.STATUS_POSTED) {
      throw new Error(FB_VIA_ERRORS.REORDER_SOURCE_POSTED);
    }
    const padWidth = resolveNumericFolderPadWidth(scannedList.map((item) => item.folderName));
    const formattedTargetFolder = String(targetOrder).padStart(padWidth, "0");
    const formattedSourceFolder = String(sourceEntry.order).padStart(padWidth, "0");
    const targetIndex = scannedList.findIndex((item) => item.folderName !== sourceEntry.folderName && (item.order === targetOrder || item.folderName === formattedTargetFolder));
    if (targetIndex >= 0) {
      const targetEntry = scannedList[targetIndex];
      const { meta: targetMeta } = toDiskPostJson(targetEntry, schedule, targetIndex, nowIso);
      if (!targetEntry.postDeleted && targetMeta.status === FB_VIA_UI.STATUS_POSTED) {
        throw new Error(FB_VIA_ERRORS.REORDER_TARGET_POSTED);
      }
      const destForSource = /^\d+$/.test(targetEntry.folderName) ? targetEntry.folderName : formattedTargetFolder;
      const destForTarget = /^\d+$/.test(sourceEntry.folderName) ? sourceEntry.folderName : formattedSourceFolder;
      const destSourcePath = containedPath(postsRoot, destForSource);
      const destTargetPath = containedPath(postsRoot, destForTarget);
      const tempSwapPath = containedPath(postsRoot, `${FB_VIA_SCAN.SWAP_TEMP_PREFIX}${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
      await renamePostDirectoryStrict(sourceEntry.folderPath, tempSwapPath);
      try {
        await renamePostDirectoryStrict(targetEntry.folderPath, destTargetPath);
        try {
          await renamePostDirectoryStrict(tempSwapPath, destSourcePath);
        } catch (stepCError) {
          await renamePostDirectoryStrict(destTargetPath, targetEntry.folderPath).catch(() => undefined);
          await renamePostDirectoryStrict(tempSwapPath, sourceEntry.folderPath).catch(() => undefined);
          throw stepCError;
        }
      } catch (stepBError) {
        if (await fs.promises.stat(tempSwapPath).then(() => true).catch(() => false)) {
          await renamePostDirectoryStrict(tempSwapPath, sourceEntry.folderPath).catch(() => undefined);
        }
        throw stepBError;
      }
      const sourceSlotSchedule = sourceMeta.scheduledAt || buildScheduledSlotFromConfig(schedule, Math.max(0, sourceEntry.order - 1));
      const targetSlotSchedule = targetMeta.scheduledAt || buildScheduledSlotFromConfig(schedule, Math.max(0, targetOrder - 1));
      await Promise.all([
        syncPositionBoundPostFiles(destSourcePath, sourceMeta, sourceEntry.order, targetOrder, targetSlotSchedule, padWidth, nowIso),
        syncPositionBoundPostFiles(destTargetPath, targetMeta, targetEntry.order, sourceEntry.order, sourceSlotSchedule, padWidth, nowIso),
      ]);
      return {
        mode: FB_VIA_SCAN.REORDER_MODE_SWAP,
        sourceOldOrder: sourceEntry.order,
        sourceNewOrder: targetOrder,
        sourceOldFolder: sourceEntry.folderName,
        sourceNewFolder: destForSource,
        swappedFolder: targetEntry.folderName,
      };
    }
    const destPath = containedPath(postsRoot, formattedTargetFolder);
    await renamePostDirectoryStrict(sourceEntry.folderPath, destPath);
    const moveTargetSchedule = buildScheduledSlotFromConfig(schedule, Math.max(0, targetOrder - 1));
    await syncPositionBoundPostFiles(destPath, sourceMeta, sourceEntry.order, targetOrder, moveTargetSchedule, padWidth, nowIso);
    return {
      mode: FB_VIA_SCAN.REORDER_MODE_MOVE,
      sourceOldOrder: sourceEntry.order,
      sourceNewOrder: targetOrder,
      sourceOldFolder: sourceEntry.folderName,
      sourceNewFolder: formattedTargetFolder,
      swappedFolder: null,
    };
  });
}
export async function getFacebookPageAds(viaId: string, pageFolder: string): Promise<FacebookPageAdsOverview> {
  const pagesRoot = await resolveViaPagesRoot(viaId);
  const pageFolderPath = containedPath(pagesRoot, pageFolder);
  return scanPageAds(pageFolderPath);
}
const buildSyncedPostNote = (currentNote: string, post: FacebookPost): string => {
  if (currentNote.trim()) return currentNote;
  if (post.blogStatus !== FB_VIA_SCAN.BLOG_UPLOADED) return "";
  const baseNote = post.blogNote.trim();
  const commentUrlMatch = /https?:\/\/\S+/i.exec(post.comment);
  const linkCandidate = post.blogUrl.trim() || (commentUrlMatch ? commentUrlMatch[0].trim() : "");
  if (baseNote && linkCandidate && !baseNote.includes(linkCandidate)) {
    return FB_VIA_UI.blogLinkedNote(baseNote, linkCandidate);
  }
  return baseNote;
};
export async function syncOverduePagePosts(viaId: string, pageFolder: string): Promise<FacebookSyncOverdueResult> {
  const pagesRoot = await resolveViaPagesRoot(viaId);
  const pageFolderPath = containedPath(pagesRoot, pageFolder);
  return withPagePostsLock(pageFolderPath, async () => {
    const [branding, scanned] = await Promise.all([scanBranding(pageFolderPath), scanPosts(pageFolderPath)]);
    const activeScanned = scanned.filter((entry) => !entry.postDeleted);
    const schedule = branding?.schedule || defaultPageScheduleConfig();
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    let updatedCount = 0;
    const posts = await Promise.all(
      activeScanned.map(async (entry, index) => {
        const { meta } = toDiskPostJson(entry, schedule, index, nowIso);
        const currentDto = toFacebookPostDto(viaId, pageFolder, entry, meta);
        if (!meta.scheduledAt) return currentDto;
        const scheduledMs = new Date(meta.scheduledAt).getTime();
        if (!Number.isFinite(scheduledMs) || scheduledMs > nowMs) return currentDto;
        const resolvedNote = buildSyncedPostNote(meta.notes, currentDto);
        const needsPostStatus = meta.status !== FB_VIA_UI.STATUS_POSTED;
        const needsPostedAt = meta.postedAt !== meta.scheduledAt;
        const needsNote = resolvedNote !== meta.notes;
        if (!needsPostStatus && !needsPostedAt && !needsNote) return currentDto;
        if (needsPostStatus || needsPostedAt) updatedCount++;
        const nextMeta: DiskPostJson = { ...meta, status: FB_VIA_UI.STATUS_POSTED, postedAt: meta.scheduledAt, notes: resolvedNote, updatedAt: nowIso };
        await writePostJsonFile(entry.folderPath, nextMeta);
        return toFacebookPostDto(viaId, pageFolder, entry, nextMeta);
      }),
    );
    return { updatedCount, posts };
  });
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
  if (Object.hasOwn(patch, "imageStyle") || Object.hasOwn(patch, "layoutVariant") || Object.hasOwn(patch, "layoutId") || Object.hasOwn(patch, "aiLayoutSuggestion")) throw new Error("Bố cục ảnh chỉ được xem, không thể sửa thủ công.");
  const parsedId = parsePagePostId(postId);
  if (!parsedId) throw new Error(FB_VIA_ERRORS.POST_NOT_FOUND);
  const pagesRoot = await resolveViaPagesRoot(viaId);
  const pageFolderPath = containedPath(pagesRoot, parsedId.pageFolder);
  const updated=await updatePostInFolder(pageFolderPath,viaId,parsedId,patch);
  if (patch.web !== undefined || patch.metrics !== undefined || patch.postUrl !== undefined) {
    await syncPageStrategySnapshotFile(viaId, parsedId.pageFolder).catch(() => undefined);
  }
  return updated;
}
export async function updatePostInFolder(pageFolderPath:string,viaId:string,parsedId:{pageFolder:string;postFolder:string},patch:FacebookPostPatch) {
  return withPagePostsLock(pageFolderPath, async () => {
    const postsRoot = await resolvePagePostsRoot(pageFolderPath);
    const postFolderPath = containedPath(postsRoot, parsedId.postFolder);
    const stat = await fs.promises.stat(postFolderPath).catch(() => null);
    if (!stat || !stat.isDirectory()) throw new Error(FB_VIA_ERRORS.POST_NOT_FOUND);
    const [branding, scannedList] = await Promise.all([scanBranding(pageFolderPath), scanPosts(pageFolderPath)]);
    const index = scannedList.findIndex((item) => item.folderName === parsedId.postFolder);
    const entry = index >= 0 ? scannedList[index] : await scanPost(postsRoot, parsedId.postFolder, 1);
    const schedule = branding?.schedule || defaultPageScheduleConfig();
    const now = new Date().toISOString();
    const { meta: current } = toDiskPostJson(entry, schedule, Math.max(0, index), now);
    const nextStatus = patch.status ?? current.status;
    const isUpdatingLockedFbFields = patch.scheduledAt !== undefined || patch.notes !== undefined;
    const hasUnlockedPatchFields = patch.web !== undefined ||
      patch.postUrl !== undefined ||
      patch.metrics !== undefined ||
      patch.blogStatus !== undefined ||
      patch.blogUrl !== undefined ||
      patch.blogNote !== undefined ||
      patch.commentReplySession !== undefined;
    const isOnlyStatusUnchangedPosted = current.status === FB_VIA_UI.STATUS_POSTED && nextStatus === FB_VIA_UI.STATUS_POSTED;
    if (isOnlyStatusUnchangedPosted && (isUpdatingLockedFbFields || !hasUnlockedPatchFields)) {
      throw new Error(FB_VIA_ERRORS.POST_LOCKED_WHEN_POSTED);
    }
    const resolvedScheduledAt = patch.scheduledAt === undefined ? current.scheduledAt : patch.scheduledAt;
    const hasExplicitPostedAt = typeof patch.postedAt === "string" && patch.postedAt.trim().length > 0;
    const resolvedPostedAt = hasExplicitPostedAt
      ? patch.postedAt!.trim()
      : nextStatus === FB_VIA_UI.STATUS_POSTED
        ? (patch.postedAt === null ? null : current.postedAt) || resolvedScheduledAt || now
        : patch.postedAt === null || patch.status === FB_VIA_UI.STATUS_DRAFT
          ? null
          : current.postedAt;
    const currentBlogStatus = normalizeBlogStatus(current.blog.status, entry.hasBlogContent);
    const nextBlogStatus: DiskPostBlogStatus = patch.blogStatus ?? current.blog.status ?? entry.blogStatus;
    const isUpdatingBlogFields = patch.blogUrl !== undefined || patch.blogNote !== undefined;
    if (currentBlogStatus === FB_VIA_SCAN.BLOG_UPLOADED && nextBlogStatus === FB_VIA_SCAN.BLOG_UPLOADED && patch.blogStatus === undefined && isUpdatingBlogFields) {
      throw new Error(FB_VIA_ERRORS.BLOG_LOCKED_WHEN_UPLOADED);
    }
    const nextBlogUrl = patch.blogUrl !== undefined ? patch.blogUrl.trim() : (current.blog.url ?? entry.blogUrl);
    if (patch.blogUrl !== undefined && nextBlogUrl && !blogLink(nextBlogUrl)) throw new Error("URL bài web không hợp lệ");
    const stamp = publicationStamp(current.blog, currentBlogStatus, nextBlogStatus, patch.blogPublishedAt, now);
    const nextBlogNote = patch.blogNote !== undefined ? patch.blogNote.trim() : (current.blog.note ?? entry.blogNote);
    const currentMetrics = normalizePostMetrics(current.metrics);
    const nextWeb = patch.web === undefined ? currentMetrics.web : cleanWeb({...patch.web,linkedAt:patch.web.linkedAt ?? currentMetrics.web?.linkedAt});
    if (patch.web?.linkedAt && !nextWeb?.linkedAt) throw new Error("Giờ gắn link không hợp lệ");
    if (patch.web && nextWeb?.linkedAt) {
      const at = Date.parse(nextWeb.linkedAt), start = Date.parse(currentMetrics.insights?.fbPublishedAt || resolvedPostedAt || resolvedScheduledAt || "");
      if (!(at >= start && at <= Date.now())) throw new Error("Giờ gắn link không hợp lệ");
      nextWeb.delay = Math.round((at-start)/60000);
    }
    // Hand-entered views change nothing else: keep the scan's source and time.
    const viewsOnly = patch.metrics !== undefined && Object.keys(patch.metrics).every(k => k === "views");
    const nextMetrics: FacebookPostMetrics =
      viewsOnly
        ? normalizePostMetrics({ ...currentMetrics, views: patch.metrics!.views })
        : patch.metrics !== undefined
        ? normalizePostMetrics({
            ...currentMetrics,
            ...patch.metrics,
            missing:currentMetrics.missing?.filter(k=>patch.metrics?.[k]===undefined),
            fetchedAt: patch.metrics.fetchedAt !== undefined ? patch.metrics.fetchedAt : now,
            source: patch.metrics.source ?? FB_VIA_UI.METRICS_SOURCE_MANUAL,
          })
        : currentMetrics;
    const nextCommentReplySession =
      patch.commentReplySession === undefined
        ? normalizeDiskCommentReplySession(current.commentReplySession)
        : patch.commentReplySession === null
          ? undefined
          : normalizeDiskCommentReplySession(patch.commentReplySession);
    const nextMeta: DiskPostJson = {
      ...current,
      status: nextStatus,
      publishedWithoutImage: isOnlyStatusUnchangedPosted ? current.publishedWithoutImage : undefined,
      scheduledAt: resolvedScheduledAt,
      postedAt: resolvedPostedAt,
      postUrl: patch.postUrl === undefined ? current.postUrl : patch.postUrl.trim(),
      notes: patch.notes === undefined ? current.notes : patch.notes,
      metrics: { ...nextMetrics, history: samples({...nextMetrics,history:currentMetrics.history}), web: nextWeb },
      blog: { ...current.blog, ...stamp, status: nextBlogStatus, url: nextBlogUrl, note: nextBlogNote },
      updatedAt: now,
    };
    if (nextCommentReplySession) {
      nextMeta.commentReplySession = nextCommentReplySession;
    } else {
      delete nextMeta.commentReplySession;
    }
    await writePostJsonFile(entry.folderPath, nextMeta);
    return toFacebookPostDto(viaId, parsedId.pageFolder, entry, nextMeta);
  });
}
async function syncPageStrategySnapshotFile(viaId: string, pageFolder: string): Promise<void> {
  const pagesRoot = await resolveViaPagesRoot(viaId);
  const pageFolderPath = containedPath(pagesRoot, pageFolder);
  const savedAiPlan = await readSavedFacebookAiMarketingPlan(pageFolderPath);
  if (savedAiPlan?.productionBriefMarkdown) {
    await performAtomicDiskWrite(path.join(pageFolderPath, FB_VIA_SCAN.STRATEGY_SNAPSHOT_FILE), savedAiPlan.productionBriefMarkdown);
    return;
  }
  const [pages, posts] = await Promise.all([listFacebookViaPages(viaId), listFacebookPagePosts(viaId, pageFolder, FB_VIA_SCAN.SCOPE_POST)]);
  const pageDto = pages.find((item) => item.folderName === pageFolder);
  if (!pageDto) return;
  const report = analyzeFacebookPageStrategy(pageDto, posts);
  const markdown = buildFacebookStrategyMarkdown(pageDto, report);
  await performAtomicDiskWrite(path.join(pageFolderPath, FB_VIA_SCAN.STRATEGY_SNAPSHOT_FILE), markdown);
}
async function resolveDecryptedPageGraphToken(pageFolder: string): Promise<string> {
  const tokens = await loadEncryptedPageGraphTokens();
  const cipher = tokens[pageFolder];
  if (!cipher) return "";
  return decryptFacebookSecret(cipher).catch(() => "");
}
export async function updateFacebookPageMeta(viaId: string, pageFolder: string, patch: FacebookPageMetaPatch): Promise<FacebookPage> {
  const pagesRoot = await resolveViaPagesRoot(viaId);
  const pageFolderPath = containedPath(pagesRoot, pageFolder);
  const stat = await fs.promises.stat(pageFolderPath).catch(() => null);
  if (!stat || !stat.isDirectory()) throw new Error(FB_VIA_ERRORS.INVALID_PATH);
  if (patch?.followersCount !== undefined || patch?.talkingAboutCount !== undefined || typeof patch?.facebookPageUrl === "string") {
    await writePageMetaJsonFile(pageFolderPath, {
      ...(patch?.followersCount !== undefined ? { followersCount: Number(patch.followersCount) } : {}),
      ...(patch?.talkingAboutCount !== undefined ? { talkingAboutCount: Number(patch.talkingAboutCount) } : {}),
      ...(typeof patch?.facebookPageUrl === "string" ? { facebookPageUrl: patch.facebookPageUrl } : {}),
    });
  }
  if (patch?.clearGraphToken === true || typeof patch?.graphAccessToken === "string") {
    const tokens = await loadEncryptedPageGraphTokens();
    const nextTokens = { ...tokens };
    const cleanToken = typeof patch?.graphAccessToken === "string" ? patch.graphAccessToken.trim() : "";
    if (patch?.clearGraphToken === true || !cleanToken) {
      delete nextTokens[pageFolder];
    } else {
      nextTokens[pageFolder] = await encryptFacebookSecret(cleanToken);
    }
    await saveEncryptedPageGraphTokens(nextTokens);
  }
  await syncPageStrategySnapshotFile(viaId, pageFolder).catch(() => undefined);
  const pages = await listFacebookViaPages(viaId);
  const updated = pages.find((item) => item.folderName === pageFolder);
  if (!updated) throw new Error(FB_VIA_ERRORS.INVALID_PATH);
  return updated;
}
export async function fetchAndSaveFacebookPageFollowers(
  viaId: string,
  pageFolder: string,
  rawPageUrl?: string,
): Promise<FacebookFetchPageFollowersResult> {
  const pagesRoot = await resolveViaPagesRoot(viaId);
  const pageFolderPath = containedPath(pagesRoot, pageFolder);
  const stat = await fs.promises.stat(pageFolderPath).catch(() => null);
  if (!stat || !stat.isDirectory()) throw new Error(FB_VIA_ERRORS.INVALID_PATH);
  const [branding, scannedList, graphToken] = await Promise.all([
    scanBranding(pageFolderPath),
    scanPosts(pageFolderPath),
    resolveDecryptedPageGraphToken(pageFolder),
  ]);
  const schedule = branding?.schedule || defaultPageScheduleConfig();
  const now = new Date().toISOString();
  const samplePostUrls = scannedList
    .filter((entry) => !entry.postDeleted)
    .sort((a, b) => b.order - a.order)
    .map((entry, idx) => toDiskPostJson(entry, schedule, idx, now).meta.postUrl.trim())
    .filter(Boolean);
  const fetched = await fetchFacebookPageFollowers({
    explicitUrl: rawPageUrl,
    cachedPageUrl: branding?.facebookPageUrl,
    samplePostUrls,
    username: branding?.username,
    graphAccessToken: graphToken,
  });
  await writePageMetaJsonFile(pageFolderPath, {
    followersCount: fetched.followersCount,
    ...(fetched.talkingAboutCount > 0 ? { talkingAboutCount: fetched.talkingAboutCount } : {}),
    followersFetchedAt: now,
    ...(fetched.resolvedPageUrl ? { facebookPageUrl: fetched.resolvedPageUrl } : {}),
  });
  await syncPageStrategySnapshotFile(viaId, pageFolder).catch(() => undefined);
  const pages = await listFacebookViaPages(viaId);
  const updated = pages.find((item) => item.folderName === pageFolder);
  if (!updated) throw new Error(FB_VIA_ERRORS.INVALID_PATH);
  return {
    page: updated,
    followersCount: fetched.followersCount,
    talkingAboutCount: updated.talkingAboutCount ?? fetched.talkingAboutCount,
    followersDelta: updated.followersDelta ?? 0,
    resolvedPageUrl: fetched.resolvedPageUrl,
    source: fetched.source,
  };
}
const mergePostMetricsInsights = (
  prev: FacebookPostMetricsInsights | undefined,
  next: FacebookPostMetricsInsights | undefined,
): FacebookPostMetricsInsights | undefined => {
  if (!prev && !next) return undefined;
  const merged: FacebookPostMetricsInsights = {
    ...(prev || {}),
    ...(next || {}),
    ...(prev?.reactionBreakdown || next?.reactionBreakdown
      ? { reactionBreakdown: { ...(prev?.reactionBreakdown || {}), ...(next?.reactionBreakdown || {}) } }
      : {}),
  };
  return Object.keys(merged).length > 0 ? merged : undefined;
};
const inFlightPageMarketingPlans = new Map<string, { promise: Promise<FacebookAiMarketingPlan>; controller: AbortController; runId: string; clients: Set<string>; progress: FacebookAnalysisProgress; startedAt: string }>();
const inFlightPostHijackPlans = new Map<string, Promise<FacebookGeneratePostLinkHijackResult>>();
const normalizePlanFlightKey = (folderPath: string): string => path.resolve(folderPath).toLowerCase();
const failureFile = (folder: string, viaId: string) =>
  path.join(folder, "_ai_marketing_error_" + createHash("sha256").update(viaId).digest("hex").slice(0, 20) + ".json");

export async function getFacebookPageAiMarketingPlanStatus(
  viaId: string,
  pageFolder: string,
): Promise<FacebookAiMarketingPlanStatusResult> {
  const pagesRoot = await resolveViaPagesRoot(viaId);
  const pageFolderPath = containedPath(pagesRoot, pageFolder);
  const failure = await fs.promises.readFile(failureFile(pageFolderPath, viaId), "utf8")
    .then(text => JSON.parse(text) as unknown).catch(() => null);
  const existing = inFlightPageMarketingPlans.get(normalizePlanFlightKey(pageFolderPath));
  return {
    lastFailure: isAnalysisFailure(failure) ? failure : null,
    analyzing: Boolean(existing),
    runId: existing?.runId,
    startedAt: existing?.startedAt ?? null,
    progress: existing?.progress,
  };
}

export async function getFacebookPageAiMarketingPlan(viaId: string, pageFolder: string): Promise<FacebookAiMarketingPlan | null> {
  const pagesRoot = await resolveViaPagesRoot(viaId);
  const pageFolderPath = containedPath(pagesRoot, pageFolder);
  const stat = await fs.promises.stat(pageFolderPath).catch(() => null);
  if (!stat || !stat.isDirectory()) throw new Error(FB_VIA_ERRORS.INVALID_PATH);
  return readSavedFacebookAiMarketingPlan(pageFolderPath);
}
export async function cancelFacebookPageAiMarketingPlan(viaId: string, pageFolder: string, runId: string) {
  const root = await resolveViaPagesRoot(viaId);
  const flight = inFlightPageMarketingPlans.get(normalizePlanFlightKey(containedPath(root, pageFolder)));
  if (!flight || !flight.clients.has(runId) || flight.progress.stage === "saving") return { cancelled: false };
  flight.controller.abort(new Error(FB_STRATEGY_CONSTANTS.CANCELLED_PLAN));
  return { cancelled: true };
}
export async function runFacebookPageAiMarketingPlan(viaId: string, pageFolder: string, requestedId?: string, attachOnly = false, analysisOptions?: unknown): Promise<FacebookAiMarketingPlan> {
  const pagesRoot = await resolveViaPagesRoot(viaId);
  const pageFolderPath = containedPath(pagesRoot, pageFolder);
  const stat = await fs.promises.stat(pageFolderPath).catch(() => null);
  if (!stat || !stat.isDirectory()) throw new Error(FB_VIA_ERRORS.INVALID_PATH);
  const flightKey = normalizePlanFlightKey(pageFolderPath);
  const activeFlight = inFlightPageMarketingPlans.get(flightKey);
  if (activeFlight) {
    if (attachOnly && requestedId !== activeFlight.runId) throw new Error(FB_STRATEGY_CONSTANTS.CANCELLED_PLAN);
    if (!attachOnly && requestedId !== activeFlight.runId) throw new Error("Page đang phân tích. Vui lòng chờ hoặc hủy lượt đang chạy.");
    if (requestedId && /^[a-zA-Z0-9-]{8,80}$/.test(requestedId)) activeFlight.clients.add(requestedId);
    return activeFlight.promise;
  }
  if (attachOnly) throw new Error(FB_STRATEGY_CONSTANTS.CANCELLED_PLAN);
  const runId = typeof requestedId === "string" && /^[a-zA-Z0-9-]{8,80}$/.test(requestedId) ? requestedId : randomUUID();
  const controller = new AbortController();
  const progress: FacebookAnalysisProgress = {stage:"preparing", total:2};
  const taskPromise = (async () => {
    const [pages, posts, webWritingRules] = await Promise.all([
      listFacebookViaPages(viaId),
      listFacebookPagePosts(viaId, pageFolder),
      getFacebookWebWritingRules().catch(() => null),
    ]);
    const page = pages.find((item) => item.folderName === pageFolder);
    if (!page) throw new Error(FB_VIA_ERRORS.INVALID_PATH);
    controller.signal.throwIfAborted();
    return generateAndSaveFacebookAiMarketingPlan({
      analysisOptions,
      signal: controller.signal,
      runId,
      refreshPosts:()=>listFacebookPagePosts(viaId,pageFolder),
      onProgress: next => Object.assign(progress, next),
      pageFolderPath,
      page,
      posts,
      webWritingRules,
    });
  })();
  inFlightPageMarketingPlans.set(flightKey, { promise: taskPromise, controller, runId, clients: new Set([runId]), progress, startedAt: new Date().toISOString() });
  try {
    const plan = await taskPromise;
    await fs.promises.unlink(failureFile(pageFolderPath, viaId)).catch(() => undefined);
    return plan;
  } catch (error) {
    if (!controller.signal.aborted && error instanceof Error && error.message !== FB_STRATEGY_CONSTANTS.CANCELLED_PLAN) {
      await performAtomicDiskWrite(failureFile(pageFolderPath, viaId), stringifyJson(analysisFailure(error.message)))
        .catch(() => undefined);
    }
    throw error;
  } finally {
    if (inFlightPageMarketingPlans.get(flightKey)?.promise === taskPromise) {
      inFlightPageMarketingPlans.delete(flightKey);
    }
  }
}
// Network reads run outside the lock. Re-read the post before committing so a slow scan
// cannot roll back newer edits, link times, measurements, or a concurrent deletion.
export async function saveScannedMetrics(pageFolderPath:string, entry:ScannedPost, schedule:FacebookPageScheduleConfig,
  index:number, fetched:Awaited<ReturnType<typeof fetchFacebookPostMetricsByUrl>>) {
  return withPagePostsLock(pageFolderPath,async()=>{
    const latest=await scanPost(path.dirname(entry.folderPath),entry.folderName,entry.order);
    const now=new Date().toISOString();
    const {meta}=toDiskPostJson(latest,schedule,index,now);
    const old=normalizePostMetrics(meta.metrics), fresh=fetched.metrics;
    if(latest.postDeleted || latest.caption!==entry.caption || latest.diskMeta?.createdAt!==entry.diskMeta?.createdAt ||
      (latest.diskMeta?.postUrl!==entry.diskMeta?.postUrl && scanKey(meta.postUrl)!==scanKey(fetched.normalizedUrl)) ||
      (old.fetchedAt && Date.parse(old.fetchedAt)>Date.parse(fresh.fetchedAt!))) throw new Error("Bài đã thay đổi, hãy quét lại");
    const metrics:FacebookPostMetrics={
      ...fresh,
      ...(old.views && old.views > 0 ? { views: old.views } : {}),
      source:fetched.source,
      web:old.web,
      history:samples({...fresh,source:fetched.source,history:samples(old)}),
      // The previous observation remains in history, not in the new sample.
      insights:mergePostMetricsInsights(old.insights,fresh.insights),
    };
    for(const key of fresh.missing??[]) metrics[key]=old[key];
    const nextMeta={...latest.diskMeta,...meta,postUrl:fetched.normalizedUrl,metrics,updatedAt:now};
    await writePostJsonFile(latest.folderPath,nextMeta);
    return {latest,nextMeta};
  });
}
export async function fetchFacebookPagePostMetrics(viaId: string, postId: string, rawPostUrl?: string): Promise<FacebookFetchPostMetricsResult> {
  const parsedId = parsePagePostId(postId);
  if (!parsedId) throw new Error(FB_VIA_ERRORS.POST_NOT_FOUND);
  const pagesRoot = await resolveViaPagesRoot(viaId);
  const pageFolderPath = containedPath(pagesRoot, parsedId.pageFolder);
  const postsRoot = await resolvePagePostsRoot(pageFolderPath);
  const postFolderPath = containedPath(postsRoot, parsedId.postFolder);
  const stat = await fs.promises.stat(postFolderPath).catch(() => null);
  if (!stat || !stat.isDirectory()) throw new Error(FB_VIA_ERRORS.POST_NOT_FOUND);
  const [branding, scannedList, graphToken] = await Promise.all([
    scanBranding(pageFolderPath),
    scanPosts(pageFolderPath),
    resolveDecryptedPageGraphToken(parsedId.pageFolder),
  ]);
  const index = scannedList.findIndex((item) => item.folderName === parsedId.postFolder);
  const entry = index >= 0 ? scannedList[index] : await scanPost(postsRoot, parsedId.postFolder, 1);
  const schedule = branding?.schedule || defaultPageScheduleConfig();
  const now = new Date().toISOString();
  const { meta: current } = toDiskPostJson(entry, schedule, Math.max(0, index), now);
  const candidateUrl = (typeof rawPostUrl === "string" && rawPostUrl.trim() ? rawPostUrl.trim() : current.postUrl).trim();
  const fetched = await fetchFacebookPostMetricsByUrl(candidateUrl, graphToken);
  const {latest,nextMeta}=await saveScannedMetrics(pageFolderPath,entry,schedule,Math.max(0,index),fetched);
  await syncPageStrategySnapshotFile(viaId, parsedId.pageFolder).catch(() => undefined);
  return {
    post: toFacebookPostDto(viaId, parsedId.pageFolder, latest, nextMeta),
    source: fetched.source,
  };
}
export async function generateFacebookPostCommentReplies(
  viaId: string,
  postId: string,
  rawInput?: FacebookGenerateCommentReplyInput,
): Promise<FacebookGenerateCommentReplyResult> {
  const parsedId = parsePagePostId(postId);
  if (!parsedId) throw new Error(FB_VIA_ERRORS.POST_NOT_FOUND);
  const pagesRoot = await resolveViaPagesRoot(viaId);
  const pageFolderPath = containedPath(pagesRoot, parsedId.pageFolder);
  const postsRoot = await resolvePagePostsRoot(pageFolderPath);
  const postFolderPath = containedPath(postsRoot, parsedId.postFolder);
  const stat = await fs.promises.stat(postFolderPath).catch(() => null);
  if (!stat || !stat.isDirectory()) throw new Error(FB_VIA_ERRORS.POST_NOT_FOUND);

  const [pages, facebookPosts] = await Promise.all([
    listFacebookViaPages(viaId),
    listFacebookPagePosts(viaId, parsedId.pageFolder, FB_VIA_SCAN.SCOPE_POST),
  ]);
  const page = pages.find((item) => item.folderName === parsedId.pageFolder);
  if (!page) throw new Error(FB_VIA_ERRORS.INVALID_PATH);
  const targetPost = facebookPosts.find((item) => item.folderName === parsedId.postFolder);
  if (!targetPost) throw new Error(FB_VIA_ERRORS.POST_NOT_FOUND);

  const audience = pageAudience(page, facebookPosts);
  const hasWebLink = hasReplyLink(targetPost);

  const generated = await executePostCommentReplyGeneration({
    pageName: page.name,
    pageNiche: page.niche,
    pageBio: page.bio,
    topic: audience.topic,
    targetPost,
    hasWebLink,
    rawInput,
  });

  const requestedTone = rawInput?.tone;
  const resolvedTone =
    requestedTone &&
    (FB_COMMENT_REPLY_CONSTANTS.ALLOWED_TONES as readonly string[]).includes(requestedTone)
      ? requestedTone === "link" && !hasWebLink
        ? FB_COMMENT_REPLY_CONSTANTS.DEFAULT_TONE
        : requestedTone
      : FB_COMMENT_REPLY_CONSTANTS.DEFAULT_TONE;
  const nowIso = new Date().toISOString();
  const session: import("../../../../types/facebookVia.js").FacebookPostCommentReplySession = {
    commentsText: String(rawInput?.commentsText || ""),
    tone: resolvedTone,
    items: generated.items,
    updatedAt: nowIso,
  };

  let persistedPost: FacebookPost | undefined;
  try {
    await withPagePostsLock(pageFolderPath, async () => {
      const [branding, scannedList] = await Promise.all([
        scanBranding(pageFolderPath),
        scanPosts(pageFolderPath),
      ]);
      const idx = scannedList.findIndex((item) => item.folderName === parsedId.postFolder);
      const latestEntry = idx >= 0 ? scannedList[idx] : await scanPost(postsRoot, parsedId.postFolder, targetPost.order);
      if (latestEntry.postDeleted) return;
      const schedule = branding?.schedule || defaultPageScheduleConfig();
      const { meta } = toDiskPostJson(latestEntry, schedule, Math.max(0, idx), nowIso);
      const nextMeta: DiskPostJson = {
        ...latestEntry.diskMeta,
        ...meta,
        commentReplySession: session,
        updatedAt: nowIso,
      };
      await writePostJsonFile(latestEntry.folderPath, nextMeta);
      persistedPost = toFacebookPostDto(viaId, parsedId.pageFolder, latestEntry, nextMeta);
    });
  } catch {
    // Non-fatal: return generated replies even if background disk write encounters a transient lock.
  }

  return {
    ...generated,
    session,
    ...(persistedPost ? { post: persistedPost } : {}),
  };
}
export async function runFacebookPostLinkHijackPlan(
  viaId: string,
  postId: string,
  rawInput?: FacebookGeneratePostLinkHijackInput,
): Promise<FacebookGeneratePostLinkHijackResult> {
  const parsedId = parsePagePostId(postId);
  if (!parsedId) throw new Error(FB_VIA_ERRORS.POST_NOT_FOUND);
  const pagesRoot = await resolveViaPagesRoot(viaId);
  const pageFolderPath = containedPath(pagesRoot, parsedId.pageFolder);
  const postsRoot = await resolvePagePostsRoot(pageFolderPath);
  const postFolderPath = containedPath(postsRoot, parsedId.postFolder);
  const stat = await fs.promises.stat(postFolderPath).catch(() => null);
  if (!stat || !stat.isDirectory()) throw new Error(FB_VIA_ERRORS.POST_NOT_FOUND);

  const hijackFlightKey = `${normalizePlanFlightKey(pageFolderPath)}::${parsedId.postFolder}`;
  const existingHijackFlight = inFlightPostHijackPlans.get(hijackFlightKey);
  if (existingHijackFlight) {
    return existingHijackFlight;
  }

  const hijackPromise = (async (): Promise<FacebookGeneratePostLinkHijackResult> => {
    const warnings: string[] = [];
    let rescanned = false;
    let rescanSource: "graph_api" | "scanner_chrome" | "public" | null = null;
    const hasExplicitUrl = typeof rawInput?.postUrl === "string";
    const explicitUrlTrimmed = hasExplicitUrl ? rawInput!.postUrl!.trim() : "";

    if (rawInput?.rescanFirst === true) {
      const initialScan = await scanPost(postsRoot, parsedId.postFolder, 1);
      const targetUrlToScan = hasExplicitUrl ? explicitUrlTrimmed : (initialScan.diskMeta?.postUrl || "").trim();
      if (targetUrlToScan) {
        try {
          const scanRes = await fetchFacebookPagePostMetrics(viaId, postId, targetUrlToScan);
          rescanned = true;
          rescanSource = scanRes.source;
        } catch (error) {
          throw new Error("Quét lại thất bại. Chưa phân tích link.", {cause:error});
        }
      }
    } else if (hasExplicitUrl) {
      const [branding, scannedList] = await Promise.all([scanBranding(pageFolderPath), scanPosts(pageFolderPath)]);
      const idx = scannedList.findIndex((item) => item.folderName === parsedId.postFolder);
      const entry = idx >= 0 ? scannedList[idx] : await scanPost(postsRoot, parsedId.postFolder, 1);
      const schedule = branding?.schedule || defaultPageScheduleConfig();
      const nowIso = new Date().toISOString();
      const { meta } = toDiskPostJson(entry, schedule, Math.max(0, idx), nowIso);
      if (explicitUrlTrimmed !== meta.postUrl.trim()) {
        await writePostJsonFile(entry.folderPath, { ...meta, postUrl: explicitUrlTrimmed, updatedAt: nowIso });
      }
    }

    const [pages, facebookPosts, allPagePosts, webWritingRules] = await Promise.all([
      listFacebookViaPages(viaId),
      listFacebookPagePosts(viaId, parsedId.pageFolder, FB_VIA_SCAN.SCOPE_POST),
      listFacebookPagePosts(viaId, parsedId.pageFolder, FB_VIA_SCAN.SCOPE_BLOG),
      getFacebookWebWritingRules().catch(() => null),
    ]);
    const page = pages.find((item) => item.folderName === parsedId.pageFolder);
    if (!page) throw new Error(FB_VIA_ERRORS.INVALID_PATH);
    const targetPost = facebookPosts.find((item) => item.folderName === parsedId.postFolder);
    if (!targetPost) throw new Error(FB_VIA_ERRORS.POST_NOT_FOUND);

    const { plan, warning, draftOnly } = await getLinkAnalysis({
      page,
      targetPost,
      allPagePosts,
      webWritingRules,
      rescannedBeforeAi: rescanned,
      showChrome: rawInput?.showChrome === true,
    });

    if (warning) warnings.push(warning);
    const response = { plan, rescanned, rescanSource, draftOnly, post: targetPost, warning: warnings.join(" ") };
    if (draftOnly) return response;
    try {
      await withPagePostsLock(pageFolderPath, async () => {
        const entry = await scanPost(postsRoot, parsedId.postFolder, targetPost.order);
        if (entry.postDeleted || !entry.diskMeta || entry.caption !== targetPost.caption || entry.diskMeta.postUrl !== targetPost.postUrl)
          throw new Error("Bài viết đã thay đổi trong lúc phân tích.");
        const nextMeta = { ...entry.diskMeta, linkHijackPlan: plan, updatedAt: new Date().toISOString() };
        await writePostJsonFile(entry.folderPath, nextMeta);
        response.post = toFacebookPostDto(viaId, parsedId.pageFolder, entry, nextMeta);
      });
    } catch (error) {
      response.warning += " Chưa lưu được kết quả. " + (error instanceof Error ? error.message : "");
      response.draftOnly = true;
    }
    return response;
  })();

  inFlightPostHijackPlans.set(hijackFlightKey, hijackPromise);
  try {
    return await hijackPromise;
  } finally {
    if (inFlightPostHijackPlans.get(hijackFlightKey) === hijackPromise) {
      inFlightPostHijackPlans.delete(hijackFlightKey);
    }
  }
}
export async function fetchAllFacebookPagePostMetrics(
  viaId: string,
  pageFolder: string,
  rawInput?: FacebookBatchFetchMetricsInput,
): Promise<FacebookBatchFetchMetricsResult> {
  const pagesRoot = await resolveViaPagesRoot(viaId);
  const pageFolderPath = containedPath(pagesRoot, pageFolder);
  const [branding, scannedList, graphToken] = await Promise.all([
    scanBranding(pageFolderPath),
    scanPosts(pageFolderPath),
    resolveDecryptedPageGraphToken(pageFolder),
  ]);
  const schedule = branding?.schedule || defaultPageScheduleConfig();
  const range = normalizeMetricsScanRange(rawInput?.range);
  const onlyUnscanned = rawInput?.onlyUnscanned === true;
  const requestedFolderSet = Array.isArray(rawInput?.postFolders)
    ? new Set(rawInput.postFolders.map((item) => String(item || "").trim()).filter(Boolean))
    : null;
  const urlOverrides = rawInput?.urlOverrides && typeof rawInput.urlOverrides === "object" ? rawInput.urlOverrides : null;

  const initialNow = new Date().toISOString();
  const hydratedEntries = scannedList
    .map((entry, index) => {
      const { meta } = toDiskPostJson(entry, schedule, index, initialNow);
      const overrideRaw = urlOverrides && typeof urlOverrides[entry.folderName] === "string" ? urlOverrides[entry.folderName].trim() : null;
      const effectiveUrl = overrideRaw !== null ? overrideRaw : meta.postUrl.trim();
      return {
        entry,
        index,
        meta: overrideRaw !== null ? { ...meta, postUrl: overrideRaw } : meta,
        folderName: entry.folderName,
        order: entry.order,
        postUrl: effectiveUrl,
        postedAt: meta.postedAt,
        scheduledAt: meta.scheduledAt,
        metrics: normalizePostMetrics(meta.metrics),
      };
    })
    .filter((item) => !item.entry.postDeleted);

  const matchedTargets = uniqueTargets(requestedFolderSet
    ? hydratedEntries
        .filter(
          (item) =>
            requestedFolderSet.has(item.folderName) &&
            Boolean(item.postUrl) &&
            (!onlyUnscanned || !hasTrackedPostMetrics(item.metrics)),
        )
        .sort((a, b) => b.order - a.order)
    : filterPostsByMetricsScanRange(hydratedEntries, range, { onlyUnscanned }));

  const skippedCount = Math.max(0, hydratedEntries.length - matchedTargets.length);
  let updatedCount = 0;
  let failedCount = 0;
  let loginRequired = 0;

  for (const target of matchedTargets) {
    try {
      const fetched = await fetchFacebookPostMetricsByUrl(target.postUrl, graphToken);
      await saveScannedMetrics(pageFolderPath,target.entry,schedule,target.index,fetched);
      updatedCount++;
    } catch (e) {
      if(e instanceof Error && e.message==="Facebook yêu cầu đăng nhập") loginRequired++;
      failedCount++;
    }
  }
  if (updatedCount > 0) {
    await fetchAndSaveFacebookPageFollowers(viaId, pageFolder).catch(() => undefined);
    await syncPageStrategySnapshotFile(viaId, pageFolder).catch(() => undefined);
  }
  return { updatedCount, failedCount, skippedCount, matchedCount: matchedTargets.length, range, loginRequired };
}
async function validatedAssetFile(filePath: string, allowedExtensions: Set<string>): Promise<string> {
  if (!allowedExtensions.has(path.extname(filePath).toLowerCase())) throw new Error(FB_VIA_ERRORS.INVALID_FILE_TYPE);
  const stat = await fs.promises.stat(filePath).catch(() => null);
  if (!stat || !stat.isFile()) throw new Error(FB_VIA_ERRORS.FILE_NOT_FOUND);
  return filePath;
}
export async function resolveFacebookPostAsset(viaId: string, pageFolder: string, postFolder: string, fileName: string, scope: FacebookAssetScope = FB_VIA_SCAN.SCOPE_POST): Promise<string> {
  const pagesRoot = await resolveViaPagesRoot(viaId);
  const pageFolderPath = containedPath(pagesRoot, pageFolder);
  const postsRoot = await resolvePagePostsRoot(pageFolderPath);
  const postFolderPath = containedPath(postsRoot, postFolder);
  if (scope === FB_VIA_SCAN.SCOPE_BLOG) {
    const blogDir = await resolveExistingSubdir(postFolderPath, FB_VIA_SCAN.BLOG_DIR, FB_VIA_SCAN.LEGACY_BLOG_IMG_DIR);
    return validatedAssetFile(containedPath(blogDir || postFolderPath, fileName), IMAGE_EXT);
  }
  return validatedAssetFile(containedPath(postFolderPath, fileName), MEDIA_EXT);
}
export async function resolveFacebookBrandingAsset(viaId: string, pageFolder: string, fileName: string): Promise<string> {
  const pagesRoot = await resolveViaPagesRoot(viaId);
  const pageFolderPath = containedPath(pagesRoot, pageFolder);
  const brandingDir = await resolveExistingSubdir(pageFolderPath, FB_VIA_SCAN.BRANDING_DIR, FB_VIA_SCAN.LEGACY_BRANDING_DIR);
  if (!brandingDir) throw new Error(FB_VIA_ERRORS.FILE_NOT_FOUND);
  return validatedAssetFile(containedPath(brandingDir, fileName), IMAGE_EXT);
}
export async function resolveFacebookAdsAsset(viaId: string, pageFolder: string, fileName: string): Promise<string> {
  const pagesRoot = await resolveViaPagesRoot(viaId);
  const pageFolderPath = containedPath(pagesRoot, pageFolder);
  const adsDir = await resolveExistingSubdir(pageFolderPath, FB_VIA_SCAN.ADS_DIR, FB_VIA_SCAN.LEGACY_ADS_DIR);
  if (!adsDir) throw new Error(FB_VIA_ERRORS.FILE_NOT_FOUND);
  return validatedAssetFile(containedPath(adsDir, fileName), IMAGE_EXT);
}
export async function resolveFacebookCatalogBrandingAsset(rawFolder: string, pageFolder: string, fileName: string): Promise<string> {
  const pagesRoot = await resolvePagesRootPath(rawFolder.trim() || FB_VIA_DEFAULT_PAGES_ROOT);
  if (!pagesRoot) throw new Error(FB_VIA_ERRORS.VIA_NO_FOLDER);
  const pageFolderPath = containedPath(pagesRoot, pageFolder);
  const brandingDir = await resolveExistingSubdir(pageFolderPath, FB_VIA_SCAN.BRANDING_DIR, FB_VIA_SCAN.LEGACY_BRANDING_DIR);
  if (!brandingDir) throw new Error(FB_VIA_ERRORS.FILE_NOT_FOUND);
  return validatedAssetFile(containedPath(brandingDir, fileName), IMAGE_EXT);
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
const buildDefaultWebWritingRules = (): FacebookWebWritingRules => ({
  title: FB_DEFAULT_WEB_WRITING_RULES.TITLE,
  intro: FB_DEFAULT_WEB_WRITING_RULES.INTRO,
  rulesText: FB_DEFAULT_WEB_WRITING_RULES.RULES_TEXT,
  updatedAt: new Date().toISOString(),
});
async function syncWebWritingRulesMarkdownFile(rules: FacebookWebWritingRules): Promise<void> {
  const seoRootStat = await fs.promises.stat(FB_DEFAULT_WEB_WRITING_RULES.SEO_ROOT_DIR).catch(() => null);
  if (!seoRootStat || !seoRootStat.isDirectory()) return;
  const targetMdPath = path.join(FB_DEFAULT_WEB_WRITING_RULES.SEO_ROOT_DIR, FB_DEFAULT_WEB_WRITING_RULES.REFERENCES_MD_REL);
  const mdBody = [`# ${rules.title}`, "", rules.intro, "", rules.rulesText.trim(), ""].join("\n");
  await performAtomicDiskWrite(targetMdPath, mdBody).catch(() => undefined);
}
export async function getFacebookWebWritingRules(): Promise<FacebookWebWritingRules> {
  const stored = await loadFacebookWebWritingRules();
  if (stored && stored.rulesText && stored.rulesText.trim()) {
    const isUnmodifiedLegacyV1 = stored.rulesText.trim() === FB_DEFAULT_WEB_WRITING_RULES.LEGACY_V1_RULES_TEXT.trim();
    const isUnmodifiedLegacyIntro =
      !stored.intro || stored.intro.trim() === FB_DEFAULT_WEB_WRITING_RULES.LEGACY_V1_INTRO.trim();
    const normalized: FacebookWebWritingRules = {
      title: (stored.title || FB_DEFAULT_WEB_WRITING_RULES.TITLE).trim(),
      intro: isUnmodifiedLegacyV1 && isUnmodifiedLegacyIntro
        ? FB_DEFAULT_WEB_WRITING_RULES.INTRO
        : (stored.intro || FB_DEFAULT_WEB_WRITING_RULES.INTRO).trim(),
      rulesText: isUnmodifiedLegacyV1 ? FB_DEFAULT_WEB_WRITING_RULES.RULES_TEXT : stored.rulesText.trim(),
      updatedAt: isUnmodifiedLegacyV1 ? new Date().toISOString() : stored.updatedAt || new Date().toISOString(),
    };
    if (isUnmodifiedLegacyV1) {
      await saveFacebookWebWritingRules(normalized);
    }
    await syncWebWritingRulesMarkdownFile(normalized);
    return normalized;
  }
  const initial = buildDefaultWebWritingRules();
  await saveFacebookWebWritingRules(initial);
  await syncWebWritingRulesMarkdownFile(initial);
  return initial;
}
export async function updateFacebookWebWritingRules(rawInput: FacebookWebWritingRulesInput): Promise<FacebookWebWritingRules> {
  const rulesText = String(rawInput?.rulesText || "").trim();
  if (!rulesText) throw new Error(FB_VIA_ERRORS.WRITING_RULES_EMPTY);
  const nextTitle = String(rawInput?.title ?? FB_DEFAULT_WEB_WRITING_RULES.TITLE).trim() || FB_DEFAULT_WEB_WRITING_RULES.TITLE;
  const nextIntro = String(rawInput?.intro ?? FB_DEFAULT_WEB_WRITING_RULES.INTRO).trim() || FB_DEFAULT_WEB_WRITING_RULES.INTRO;
  const nextRules: FacebookWebWritingRules = {
    title: nextTitle,
    intro: nextIntro,
    rulesText,
    updatedAt: new Date().toISOString(),
  };
  await saveFacebookWebWritingRules(nextRules);
  await syncWebWritingRulesMarkdownFile(nextRules);
  return nextRules;
}
