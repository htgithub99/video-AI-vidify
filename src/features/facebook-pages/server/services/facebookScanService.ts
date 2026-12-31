import { audienceSnapshot } from "../../lib/marketingDirection.js";
import {commentSignals} from "../../lib/commentSignals.js";
import { parsePageEvents } from "../../lib/eventRadar.js";
import { cleanWeb, samples } from "../../lib/marketingAnalytics.js";
import fs from "fs";
import path from "path";
import { emptyFacebookPostMetrics, FB_COMMENT_REPLY_CONSTANTS, FB_VIA_DEFAULT_PAGES_ROOT, FB_VIA_SCAN, FB_VIA_SCHEDULE, FB_VIA_STORE, FB_VIA_UI } from "../../../../constants/facebookVia.js";
import { parseJson, stringifyJson } from "../../../../lib/jsonStringify.js";
import type {
  AudienceSnapshot,
  FacebookDetectedAttachmentType,
  FacebookPageAdAsset,
  FacebookPageAdSection,
  FacebookPageAdsOverview,
  FacebookPageEvent,
  FacebookPageScheduleConfig,
  FacebookPostAssetKind,
  FacebookPostBlogStatus,
  FacebookPostContentKind,
  FacebookPostLinkHijackPlan,
  FacebookPostMediaType,
  FacebookPostMetrics,
  FacebookPostMetricsInsights,
  FacebookPostMetricsSource,
  FacebookPostStatus,
  FacebookReactionBreakdown,
} from "../../../../types/facebookVia";
import { performAtomicDiskWrite } from "./facebookViaStore.js";
export interface ScannedBranding {
  audienceSnapshot?: AudienceSnapshot;
  name: string;
  username: string;
  category: string;
  bio: string;
  linkDisplayName: string;
  websiteUrl: string;
  websiteAdminUrl: string;
  email: string;
  niche: string;
  followersCount: number;
  talkingAboutCount: number;
  followerHistory?: {at:string;count:number}[];
  followersDelta: number;
  followersFetchedAt: string | null;
  facebookPageUrl: string;
  schedule: FacebookPageScheduleConfig;
  events: FacebookPageEvent[];
}
export interface ScannedPage {
  folderName: string;
  folderPath: string;
  brandingDir: string;
  adsDir: string;
  postsDir: string;
  branding: ScannedBranding | null;
  postCount: number;
  blogCount: number;
  adsCount: number;
  avatarFile: string;
  coverFile: string;
}
export interface ScannedAsset {
  fileName: string;
  kind: FacebookPostAssetKind;
  mediaType: FacebookPostMediaType;
  sizeBytes: number;
}
export type DiskPostBlogStatus = FacebookPostBlogStatus | "ready" | "none";
export interface DiskPostBlogMeta {
  publishedAt?: string;
  markedAt?: string;
  status?: DiskPostBlogStatus;
  title?: string;
  slug?: string;
  metaDescription?: string;
  url?: string;
  note?: string;
}
export interface DiskPostJson {
  photoRights?: Array<{
    source: string;
    basis: "owned" | "licensed" | "permission" | "public-domain";
    evidence: string;
    author?: string;
    creditTerms?: string;
    editTerms?: string;
  }>;
  publishedWithoutImage?: boolean;
  layoutId?: import("../../lib/photoLayouts.js").LayoutId | null;
  role?: import("../../../../types/facebookVia.js").FacebookPostRole;
  imageStyle?: import("../../lib/photoLayouts.js").Treatment;
  layoutVariant?: "RIGHT" | "BOTTOM";
  linkPointer?: import("../../../../types/facebookVia.js").LinkPointer;
  contentFormat?: import("../../lib/contentFormats.js").ContentFormat;
  schemaVersion: number;
  order: number;
  contentKind: FacebookPostContentKind;
  imageText?: string;
  isAiImage?: boolean;
  imageSourceMode?: import("../../../../types/facebookVia.js").FacebookAiImageSourceMode;
  mediaFile: string;
  status: FacebookPostStatus;
  scheduledAt: string | null;
  postedAt: string | null;
  postUrl: string;
  notes: string;
  metrics?: Partial<FacebookPostMetrics>;
  linkHijackPlan?: FacebookPostLinkHijackPlan | null;
  commentReplySession?: import("../../../../types/facebookVia.js").FacebookPostCommentReplySession | null;
  blog: DiskPostBlogMeta;
  postDeleted?: boolean;
  blogDeleted?: boolean;
  createdAt: string;
  updatedAt: string;
}
interface DiskPageJson {
  audienceSnapshot?: unknown;
  schemaVersion?: number;
  name?: string;
  username?: string;
  category?: string;
  bio?: string;
  linkDisplayName?: string;
  websiteUrl?: string;
  websiteAdminUrl?: string;
  email?: string;
  niche?: string;
  followersCount?: number;
  talkingAboutCount?: number;
  followerHistory?: {at:string;count:number}[];
  followersDelta?: number;
  followersFetchedAt?: string | null;
  facebookPageUrl?: string;
  schedule?: Partial<FacebookPageScheduleConfig>;
}
export interface ScannedPost {
  order: number;
  folderName: string;
  folderPath: string;
  caption: string;
  comment: string;
  imageText: string;
  blogTitle: string;
  blogSlug: string;
  blogMeta: string;
  blogBody: string;
  blogStatus: FacebookPostBlogStatus;
  blogUrl: string;
  blogNote: string;
  blogAssets: ScannedAsset[];
  contentKind: FacebookPostContentKind;
  assets: ScannedAsset[];
  hasBlogContent: boolean;
  postDeleted: boolean;
  blogDeleted: boolean;
  diskMeta: DiskPostJson | null;
}
const IMAGE_EXTENSIONS = new Set<string>(FB_VIA_SCAN.IMAGE_EXTENSIONS);
const VIDEO_EXTENSIONS = new Set<string>(FB_VIA_SCAN.VIDEO_EXTENSIONS);
const ASSET_RANK: Record<FacebookPostAssetKind, number> = { video: 0, post: 1, cover: 2, inline: 3, other: 4 };
const readTextFile = (filePath: string): Promise<string> => fs.promises.readFile(filePath, FB_VIA_STORE.UTF8).catch(() => "");
const dirExists = (targetPath: string): Promise<boolean> =>
  fs.promises
    .stat(targetPath)
    .then((stat) => stat.isDirectory())
    .catch(() => false);
const fileExists = (targetPath: string): Promise<boolean> =>
  fs.promises
    .stat(targetPath)
    .then((stat) => stat.isFile())
    .catch(() => false);
const stripDiacritics = (value: string): string =>
  value
    .normalize(FB_VIA_SCAN.UNICODE_NFD)
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, FB_VIA_SCAN.LETTER_D);
export const defaultPageScheduleConfig = (): FacebookPageScheduleConfig => ({ startDate: FB_VIA_SCHEDULE.DEFAULT_START_DATE, firstDayEveningOnly: FB_VIA_SCHEDULE.DEFAULT_FIRST_DAY_EVENING_ONLY, morningTime: FB_VIA_SCHEDULE.DEFAULT_MORNING_TIME, eveningTime: FB_VIA_SCHEDULE.DEFAULT_EVENING_TIME });
const clampMetricInt = (value: unknown): number => {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? Math.round(num) : 0;
};
const VALID_METRIC_SOURCES = new Set<FacebookPostMetricsSource>([
  FB_VIA_UI.METRICS_SOURCE_GRAPH_API,
  FB_VIA_UI.METRICS_SOURCE_SCANNER_CHROME,
  FB_VIA_UI.METRICS_SOURCE_CDP,
  FB_VIA_UI.METRICS_SOURCE_PUBLIC,
  FB_VIA_UI.METRICS_SOURCE_MANUAL,
]);
const clampMetricFloat = (value: unknown): number => {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? Math.round(num * 10) / 10 : 0;
};
const VALID_ATTACHMENT_TYPES = new Set<FacebookDetectedAttachmentType>(["photo", "multi_photo", "video", "colored_text", "link_card", "unknown"]);
const REACTION_KEYS: readonly (keyof FacebookReactionBreakdown)[] = ["like", "love", "care", "haha", "wow", "sad", "angry"];
const normalizeMetricsInsights = (raw?: FacebookPostMetricsInsights | null): FacebookPostMetricsInsights | undefined => {
  if (!raw || typeof raw !== "object") return undefined;
  const next: FacebookPostMetricsInsights = {};
  if (typeof raw.fbPublishedAt === "string" && raw.fbPublishedAt.trim()) next.fbPublishedAt = raw.fbPublishedAt.trim();
  if (clampMetricFloat(raw.ageHoursAtScan) > 0) next.ageHoursAtScan = clampMetricFloat(raw.ageHoursAtScan);
  if (clampMetricFloat(raw.reactionsPerHour) > 0) next.reactionsPerHour = clampMetricFloat(raw.reactionsPerHour);
  if (clampMetricFloat(raw.commentsPerHour) > 0) next.commentsPerHour = clampMetricFloat(raw.commentsPerHour);
  if (clampMetricFloat(raw.commentToReactionPct) > 0) next.commentToReactionPct = clampMetricFloat(raw.commentToReactionPct);
  if (clampMetricFloat(raw.shareToReactionPct) > 0) next.shareToReactionPct = clampMetricFloat(raw.shareToReactionPct);
  if (typeof raw.fbAttachmentType === "string" && VALID_ATTACHMENT_TYPES.has(raw.fbAttachmentType as FacebookDetectedAttachmentType)) {
    next.fbAttachmentType = raw.fbAttachmentType as FacebookDetectedAttachmentType;
  }
  if (raw.reactionBreakdown && typeof raw.reactionBreakdown === "object") {
    const breakdown: Partial<FacebookReactionBreakdown> = {};
    REACTION_KEYS.forEach((key) => {
      const val = clampMetricInt(raw.reactionBreakdown?.[key]);
      if (val > 0) breakdown[key] = val;
    });
    if (Object.keys(breakdown).length > 0) next.reactionBreakdown = breakdown;
  }
  if (clampMetricInt(raw.impressions) > 0) next.impressions = clampMetricInt(raw.impressions);
  if (clampMetricInt(raw.engagedUsers) > 0) next.engagedUsers = clampMetricInt(raw.engagedUsers);
  if (clampMetricInt(raw.photoViews) > 0) next.photoViews = clampMetricInt(raw.photoViews);
  if (clampMetricInt(raw.otherClicks) > 0) next.otherClicks = clampMetricInt(raw.otherClicks);
  if (clampMetricInt(raw.negativeFeedback) > 0) next.negativeFeedback = clampMetricInt(raw.negativeFeedback);
  if (Array.isArray(raw.sampleComments)) {
    const samples = commentSignals(raw.sampleComments);
    if (samples.length > 0) next.sampleComments = samples;
  }
  return Object.keys(next).length > 0 ? next : undefined;
};
export const normalizePostMetrics = (raw?: Partial<FacebookPostMetrics> | null): FacebookPostMetrics => {
  if (!raw) return emptyFacebookPostMetrics();
  const source = typeof raw.source === "string" && VALID_METRIC_SOURCES.has(raw.source as FacebookPostMetricsSource) ? (raw.source as FacebookPostMetricsSource) : null;
  const fetchedAt = typeof raw.fetchedAt === "string" && raw.fetchedAt.trim() ? raw.fetchedAt.trim() : null;
  const insights = normalizeMetricsInsights(raw.insights);
  return {
    history: samples(raw),
    ...(Array.isArray(raw.missing)&&raw.missing.length?{missing:raw.missing}:{}),
    reachKnown: raw.reachKnown === true,
    clicksKnown: raw.clicksKnown === true,
    web: cleanWeb(raw.web),
    reach: clampMetricInt(raw.reach),
    reactions: clampMetricInt(raw.reactions),
    comments: clampMetricInt(raw.comments),
    shares: clampMetricInt(raw.shares),
    linkClicks: clampMetricInt(raw.linkClicks),
    ...(clampMetricInt(raw.views) > 0 ? { views: clampMetricInt(raw.views) } : {}),
    fetchedAt,
    source,
    ...(insights ? { insights } : {}),
  };
};
export const normalizePageScheduleConfig = (raw?: Partial<FacebookPageScheduleConfig> | null): FacebookPageScheduleConfig => {
  const defaults = defaultPageScheduleConfig();
  if (!raw) return defaults;
  return {
    startDate: typeof raw.startDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.startDate.trim()) ? raw.startDate.trim() : defaults.startDate,
    firstDayEveningOnly: typeof raw.firstDayEveningOnly === "boolean" ? raw.firstDayEveningOnly : defaults.firstDayEveningOnly,
    morningTime: typeof raw.morningTime === "string" && /^\d{2}:\d{2}$/.test(raw.morningTime.trim()) ? raw.morningTime.trim() : defaults.morningTime,
    eveningTime: typeof raw.eveningTime === "string" && /^\d{2}:\d{2}$/.test(raw.eveningTime.trim()) ? raw.eveningTime.trim() : defaults.eveningTime,
  };
};
export async function resolvePagesRootPath(rawFolder: string): Promise<string> {
  const candidate = rawFolder.trim() || FB_VIA_DEFAULT_PAGES_ROOT;
  if (!candidate) return "";
  const nestedPages = path.join(candidate, FB_VIA_SCAN.PAGES_SUBDIR);
  if (await dirExists(nestedPages)) return nestedPages;
  return candidate;
}
export async function resolveExistingSubdir(parentPath: string, primary: string, legacy?: string): Promise<string> {
  const primaryPath = path.join(parentPath, primary);
  if (await dirExists(primaryPath)) return primaryPath;
  if (legacy) {
    const legacyPath = path.join(parentPath, legacy);
    if (await dirExists(legacyPath)) return legacyPath;
  }
  return "";
}
export async function resolvePagePostsRoot(pageFolderPath: string): Promise<string> {
  const dedicated = path.join(pageFolderPath, FB_VIA_SCAN.POSTS_DIR);
  return (await dirExists(dedicated)) ? dedicated : pageFolderPath;
}
export const extractPostOrder = (folderName: string): number | null => {
  const normalized = stripDiacritics(folderName).trim();
  const match = /^(\d+)\b/.exec(normalized) || /(?:bai\s*viet|post)[_\s-]*(\d+)/i.exec(normalized) || /(\d+)/.exec(normalized);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};
export const isFacebookPostSubfolder = (folderName: string): boolean => {
  const trimmed = folderName.trim();
  if (!trimmed || trimmed.startsWith(FB_VIA_SCAN.UNDERSCORE_PREFIX)) return false;
  const lower = trimmed.toLowerCase();
  if ([FB_VIA_SCAN.BRANDING_DIR, FB_VIA_SCAN.ADS_DIR, FB_VIA_SCAN.POSTS_DIR, FB_VIA_SCAN.BLOG_DIR].some((dir) => lower === dir.toLowerCase())) return false;
  const normalized = stripDiacritics(trimmed).toLowerCase();
  return !/\bads?\b|quang\s*cao/.test(normalized);
};
const listSubdirectories = async (folderPath: string): Promise<string[]> => {
  const entries = await fs.promises.readdir(folderPath, { withFileTypes: true }).catch(() => []);
  return entries
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith(FB_VIA_SCAN.UNDERSCORE_PREFIX))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
};
const findBrandingImage = async (brandingDir: string, stems: readonly string[]): Promise<string> => {
  if (!brandingDir) return "";
  const entries = await fs.promises.readdir(brandingDir, { withFileTypes: true }).catch(() => []);
  const match = entries.find((entry) => entry.isFile() && IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase()) && stems.some((stem) => entry.name.toLowerCase().startsWith(stem)));
  return match ? match.name : "";
};
const countImageFiles = async (dirPath: string): Promise<number> => {
  if (!dirPath) return 0;
  const entries = await fs.promises.readdir(dirPath, { withFileTypes: true }).catch(() => []);
  return entries.filter((entry) => entry.isFile() && IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())).length;
};
const parseBrandingTxtContent = (raw: string): Partial<ScannedBranding> =>
  raw.split(/\r?\n/).reduce<Partial<ScannedBranding>>((acc, line) => {
    const match = /^([^:]+):\s*(.*)$/.exec(line.trim());
    if (!match) return acc;
    const label = match[1].toLowerCase();
    const value = match[2].trim();
    if (!value) return acc;
    if (label.includes(FB_VIA_SCAN.LABEL_PAGE_NAME_VI) || label.includes(FB_VIA_SCAN.LABEL_PAGE_NAME_EN)) acc.name = value;
    else if (label.includes(FB_VIA_SCAN.LABEL_USERNAME)) acc.username = value.split(FB_VIA_SCAN.OPEN_PAREN)[0].trim().replace(/^@/, "");
    else if (label.includes(FB_VIA_SCAN.LABEL_CATEGORY_VI) || label.includes(FB_VIA_SCAN.LABEL_CATEGORY_EN)) acc.category = value;
    else if (label.startsWith(FB_VIA_SCAN.LABEL_BIO)) acc.bio = value;
    else if (label.includes(FB_VIA_SCAN.LABEL_LINK_DISPLAY_VI) || label.includes(FB_VIA_SCAN.LABEL_LINK_DISPLAY_EN)) acc.linkDisplayName = value;
    else if (label.includes(FB_VIA_SCAN.LABEL_WEBSITE_FULL) || label.includes(FB_VIA_SCAN.LABEL_WEBSITE)) acc.websiteUrl = value;
    else if (label.includes(FB_VIA_SCAN.LABEL_EMAIL)) acc.email = value;
    else if (label.includes(FB_VIA_SCAN.LABEL_NICHE_VI) || label.includes(FB_VIA_SCAN.LABEL_NICHE_EN)) acc.niche = value;
    return acc;
  }, {});
export async function scanBranding(pageFolderPath: string): Promise<ScannedBranding | null> {
  const pageJsonPath = path.join(pageFolderPath, FB_VIA_SCAN.PAGE_JSON_FILE);
  const brandingDir = await resolveExistingSubdir(pageFolderPath, FB_VIA_SCAN.BRANDING_DIR, FB_VIA_SCAN.LEGACY_BRANDING_DIR);
  const [pageJsonRaw, eventsRaw, infoPrimaryRaw, infoLegacyRaw] = await Promise.all([readTextFile(pageJsonPath), readTextFile(path.join(pageFolderPath, FB_VIA_SCAN.PAGE_EVENTS_FILE)), brandingDir ? readTextFile(path.join(brandingDir, FB_VIA_SCAN.BRANDING_FILE)) : Promise.resolve(""), brandingDir ? readTextFile(path.join(brandingDir, FB_VIA_SCAN.LEGACY_BRANDING_FILE)) : Promise.resolve("")]);
  const parsedJson = pageJsonRaw ? parseJson<DiskPageJson>(pageJsonRaw) : null;
  const infoText = infoPrimaryRaw || infoLegacyRaw;
  if (!parsedJson && !infoText) return null;
  const txtFields = infoText ? parseBrandingTxtContent(infoText) : {};
  return {
    name: parsedJson?.name?.trim() || txtFields.name || path.basename(pageFolderPath),
    username: (parsedJson?.username?.trim() || txtFields.username || "").replace(/^@/, ""),
    category: parsedJson?.category?.trim() || txtFields.category || "",
    bio: parsedJson?.bio?.trim() || txtFields.bio || "",
    linkDisplayName: parsedJson?.linkDisplayName?.trim() || txtFields.linkDisplayName || "",
    websiteUrl: parsedJson?.websiteUrl?.trim() || txtFields.websiteUrl || FB_VIA_SCAN.DEFAULT_WEBSITE_URL,
    websiteAdminUrl: parsedJson?.websiteAdminUrl?.trim() || FB_VIA_SCAN.DEFAULT_WEBSITE_ADMIN_URL,
    email: parsedJson?.email?.trim() || txtFields.email || "",
    niche: parsedJson?.niche?.trim() || txtFields.niche || "",
    followersCount: clampMetricInt(parsedJson?.followersCount),
    talkingAboutCount: clampMetricInt(parsedJson?.talkingAboutCount),
    audienceSnapshot: audienceSnapshot(parsedJson?.audienceSnapshot),
    followerHistory: Array.isArray(parsedJson?.followerHistory)?parsedJson.followerHistory.filter(v=>v && Number.isFinite(Date.parse(v.at)) && Number.isFinite(v.count)).slice(-365):[],
    followersDelta: Number.isFinite(Number(parsedJson?.followersDelta)) ? Math.round(Number(parsedJson?.followersDelta)) : 0,
    followersFetchedAt: typeof parsedJson?.followersFetchedAt === "string" && parsedJson.followersFetchedAt.trim() ? parsedJson.followersFetchedAt.trim() : null,
    facebookPageUrl: parsedJson?.facebookPageUrl?.trim() || "",
    schedule: normalizePageScheduleConfig(parsedJson?.schedule),
    events: parsePageEvents(eventsRaw),
  };
}
export async function writePageMetaJsonFile(
  pageFolderPath: string,
  patch: { followersCount?: number; talkingAboutCount?: number; followersFetchedAt?: string | null; facebookPageUrl?: string },
): Promise<void> {
  const pageJsonPath = path.join(pageFolderPath, FB_VIA_SCAN.PAGE_JSON_FILE);
  const existingRaw = await readTextFile(pageJsonPath);
  const existing = (existingRaw ? parseJson<Record<string, unknown>>(existingRaw) : null) ?? { schemaVersion: 1 };
  const prevFollowers = clampMetricInt(existing.followersCount);
  const nextFollowers = patch.followersCount !== undefined ? clampMetricInt(patch.followersCount) : prevFollowers;
  const computedDelta =
    patch.followersCount !== undefined && prevFollowers > 0
      ? nextFollowers - prevFollowers
      : Number.isFinite(Number(existing.followersDelta))
        ? Math.round(Number(existing.followersDelta))
        : 0;
  const nextPayload: Record<string, unknown> = {
    ...existing,
    ...(patch.followersFetchedAt && patch.followersCount!==undefined ? {followerHistory:[...(Array.isArray(existing.followerHistory)?existing.followerHistory:[]),{at:patch.followersFetchedAt,count:nextFollowers}].slice(-365)}:{}),
    ...(patch.followersCount !== undefined ? { followersCount: nextFollowers, followersDelta: computedDelta } : {}),
    ...(patch.talkingAboutCount !== undefined && clampMetricInt(patch.talkingAboutCount) > 0
      ? { talkingAboutCount: clampMetricInt(patch.talkingAboutCount) }
      : {}),
    ...(patch.followersFetchedAt !== undefined ? { followersFetchedAt: patch.followersFetchedAt } : {}),
    ...(typeof patch.facebookPageUrl === "string" ? { facebookPageUrl: patch.facebookPageUrl.trim() } : {}),
  };
  await performAtomicDiskWrite(pageJsonPath, `${stringifyJson(nextPayload, null, 2)}\n`);
}
const countPostAndBlogFolders = async (postsRoot: string): Promise<{ postCount: number; blogCount: number }> => {
  const subs = (await listSubdirectories(postsRoot)).filter(isFacebookPostSubfolder);
  if (!subs.length) return { postCount: 0, blogCount: 0 };
  const scannedEntries = await Promise.all(subs.map((subName, index) => scanPost(postsRoot, subName, index + 1)));
  return scannedEntries.reduce(
    (acc, entry) => ({
      postCount: acc.postCount + (!entry.postDeleted ? 1 : 0),
      blogCount: acc.blogCount + (!entry.blogDeleted && entry.hasBlogContent ? 1 : 0),
    }),
    { postCount: 0, blogCount: 0 },
  );
};
const isPageDirectory = async (folderPath: string): Promise<boolean> => {
  const [hasJson, brandingDir, postsDir] = await Promise.all([fileExists(path.join(folderPath, FB_VIA_SCAN.PAGE_JSON_FILE)), resolveExistingSubdir(folderPath, FB_VIA_SCAN.BRANDING_DIR, FB_VIA_SCAN.LEGACY_BRANDING_DIR), resolveExistingSubdir(folderPath, FB_VIA_SCAN.POSTS_DIR)]);
  return Boolean(hasJson || brandingDir || postsDir);
};
export async function scanPages(rawParentFolder: string): Promise<ScannedPage[]> {
  const pagesRoot = await resolvePagesRootPath(rawParentFolder);
  if (!pagesRoot) return [];
  const subs = await listSubdirectories(pagesRoot);
  const results = await Promise.all(
    subs.map(async (folderName): Promise<ScannedPage | null> => {
      const folderPath = path.join(pagesRoot, folderName);
      if (!(await isPageDirectory(folderPath))) return null;
      const [brandingDir, adsDir, postsDir] = await Promise.all([resolveExistingSubdir(folderPath, FB_VIA_SCAN.BRANDING_DIR, FB_VIA_SCAN.LEGACY_BRANDING_DIR), resolveExistingSubdir(folderPath, FB_VIA_SCAN.ADS_DIR, FB_VIA_SCAN.LEGACY_ADS_DIR), resolvePagePostsRoot(folderPath)]);
      const [counts, adsCount, branding, avatarFile, coverFile] = await Promise.all([countPostAndBlogFolders(postsDir), countImageFiles(adsDir), scanBranding(folderPath), findBrandingImage(brandingDir, FB_VIA_SCAN.AVATAR_STEMS), findBrandingImage(brandingDir, FB_VIA_SCAN.COVER_STEMS)]);
      return { folderName, folderPath, brandingDir, adsDir, postsDir, branding, postCount: counts.postCount, blogCount: counts.blogCount, adsCount, avatarFile, coverFile };
    }),
  );
  return results.filter((page): page is ScannedPage => Boolean(page));
}
export async function scanPageFolderNames(rawParentFolder: string): Promise<string[]> {
  const pagesRoot = await resolvePagesRootPath(rawParentFolder);
  if (!pagesRoot) return [];
  const subs = await listSubdirectories(pagesRoot);
  const checks = await Promise.all(subs.map(async (folderName) => ((await isPageDirectory(path.join(pagesRoot, folderName))) ? folderName : "")));
  return checks.filter(Boolean);
}
export async function scanPageAds(pageFolderPath: string): Promise<FacebookPageAdsOverview> {
  const adsDir = await resolveExistingSubdir(pageFolderPath, FB_VIA_SCAN.ADS_DIR, FB_VIA_SCAN.LEGACY_ADS_DIR);
  if (!adsDir) return { rawCopy: "", sections: [], assets: [] };
  const [rawCopy, entries] = await Promise.all([readTextFile(path.join(adsDir, FB_VIA_SCAN.ADS_COPY_FILE)), fs.promises.readdir(adsDir, { withFileTypes: true }).catch(() => [])]);
  const assets = await Promise.all(
    entries
      .filter((entry) => entry.isFile() && IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase()))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
      .map(async (entry): Promise<FacebookPageAdAsset> => {
        const stat = await fs.promises.stat(path.join(adsDir, entry.name)).catch(() => null);
        return { fileName: entry.name, sizeBytes: stat?.size || 0 };
      }),
  );
  const sections: FacebookPageAdSection[] = [];
  let activeHeading = "";
  let buffer: string[] = [];
  const flushSection = () => {
    const body = buffer.join(FB_VIA_SCAN.NEWLINE_SPLIT).trim();
    if (activeHeading && body) {
      sections.push({ key: `${sections.length}-${activeHeading}`, heading: activeHeading, body });
    }
    buffer = [];
  };
  rawCopy.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    const headerMatch = /^\[([^\]]+)\]\s*$/.exec(trimmed);
    if (headerMatch) {
      flushSection();
      activeHeading = headerMatch[1].trim();
      return;
    }
    if (activeHeading) buffer.push(line);
  });
  flushSection();
  return { rawCopy: rawCopy.trim(), sections, assets };
}
const extractBracketSection = (raw: string, headerPattern: RegExp): string => {
  const lines = raw.split(/\r?\n/);
  const startIndex = lines.findIndex((line) => headerPattern.test(line.trim()));
  if (startIndex === -1) return "";
  const rest = lines.slice(startIndex + 1);
  const endIndex = rest.findIndex((line) => /^\[[A-Z0-9_ #]+\]\s*$/i.test(line.trim()));
  const body = endIndex === -1 ? rest : rest.slice(0, endIndex);
  return body.join(FB_VIA_SCAN.NEWLINE_SPLIT).trim();
};
export const normalizeDiskImageText = (raw: unknown): string => {
  if (typeof raw === "string") return raw.trim();
  if (Array.isArray(raw)) {
    return raw
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim())
      .filter(Boolean)
      .join(" ");
  }
  return "";
};
const ALLOWED_REPLY_TONES = new Set<string>(FB_COMMENT_REPLY_CONSTANTS.ALLOWED_TONES);
export const normalizeDiskCommentReplySession = (
  raw: unknown,
): import("../../../../types/facebookVia.js").FacebookPostCommentReplySession | undefined => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const rec = raw as Record<string, unknown>;
  const commentsText = typeof rec.commentsText === "string" ? rec.commentsText : "";
  const rawTone = typeof rec.tone === "string" ? rec.tone : FB_COMMENT_REPLY_CONSTANTS.DEFAULT_TONE;
  const tone: import("../../../../types/facebookVia.js").FacebookCommentReplyTone =
    ALLOWED_REPLY_TONES.has(rawTone)
      ? (rawTone as import("../../../../types/facebookVia.js").FacebookCommentReplyTone)
      : FB_COMMENT_REPLY_CONSTANTS.DEFAULT_TONE;
  const items = Array.isArray(rec.items)
    ? rec.items
        .map((entry) => {
          if (!entry || typeof entry !== "object") return null;
          const itemRec = entry as Record<string, unknown>;
          const fanComment = typeof itemRec.fanComment === "string" ? itemRec.fanComment.trim() : "";
          if (!fanComment || !Array.isArray(itemRec.replies)) return null;
          const replies = itemRec.replies
            .map((opt) => {
              if (!opt || typeof opt !== "object") return null;
              const optRec = opt as Record<string, unknown>;
              const replyEn = typeof optRec.replyEn === "string" ? optRec.replyEn.trim() : "";
              const meaningVi = typeof optRec.meaningVi === "string" ? optRec.meaningVi.trim() : "";
              return replyEn ? { replyEn, meaningVi } : null;
            })
            .filter((opt): opt is { replyEn: string; meaningVi: string } => Boolean(opt));
          return replies.length > 0 ? { fanComment, replies } : null;
        })
        .filter((item): item is import("../../../../types/facebookVia.js").FacebookCommentReplyItem => Boolean(item))
    : [];
  if (!commentsText.trim() && items.length === 0) return undefined;
  const updatedAt =
    typeof rec.updatedAt === "string" && rec.updatedAt.trim()
      ? rec.updatedAt.trim()
      : new Date().toISOString();
  return { commentsText, tone, items, updatedAt };
};
const extractBlogField = (raw: string, labelPattern: RegExp): string => {
  const line = raw.split(/\r?\n/).find((entry) => labelPattern.test(entry));
  if (!line) return "";
  return line.replace(labelPattern, "").replace(/\*\*/g, "").replace(/`/g, "").trim();
};
const extractBlogTitle = (raw: string): string => {
  const line = raw.split(/\r?\n/).find((entry) => /^#\s+/.test(entry.trim()));
  return line ? line.replace(/^#\s+/, "").trim() : "";
};
const classifyAsset = (fileName: string, mediaType: FacebookPostMediaType): FacebookPostAssetKind => {
  if (mediaType === FB_VIA_SCAN.MEDIA_VIDEO) return FB_VIA_SCAN.KIND_VIDEO;
  const lower = fileName.toLowerCase();
  if (lower.includes(FB_VIA_SCAN.FEATURED_COVER_TOKEN) || lower.includes(FB_VIA_SCAN.COVER_TOKEN)) return FB_VIA_SCAN.KIND_COVER;
  if (lower.startsWith(FB_VIA_SCAN.INLINE_PREFIX)) return FB_VIA_SCAN.KIND_INLINE;
  if (lower.startsWith(FB_VIA_SCAN.MEDIA_STEM) || /^post_\d+/.test(lower)) return FB_VIA_SCAN.KIND_POST;
  return FB_VIA_SCAN.KIND_OTHER;
};
const scanMediaAssetsInDir = async (dirPath: string): Promise<ScannedAsset[]> => {
  if (!dirPath) return [];
  const entries = await fs.promises.readdir(dirPath, { withFileTypes: true }).catch(() => []);
  const rawAssets = await Promise.all(
    entries
      .filter((entry) => {
        if (!entry.isFile()) return false;
        const ext = path.extname(entry.name).toLowerCase();
        return IMAGE_EXTENSIONS.has(ext) || VIDEO_EXTENSIONS.has(ext);
      })
      .map(async (entry): Promise<ScannedAsset> => {
        const ext = path.extname(entry.name).toLowerCase();
        const mediaType: FacebookPostMediaType = VIDEO_EXTENSIONS.has(ext) ? FB_VIA_SCAN.MEDIA_VIDEO : FB_VIA_SCAN.MEDIA_IMAGE;
        const stat = await fs.promises.stat(path.join(dirPath, entry.name)).catch(() => null);
        return { fileName: entry.name, kind: classifyAsset(entry.name, mediaType), mediaType, sizeBytes: stat?.size || 0 };
      }),
  );
  return [...rawAssets].sort((a, b) => ASSET_RANK[a.kind] - ASSET_RANK[b.kind] || a.fileName.localeCompare(b.fileName, undefined, { numeric: true }));
};
export const normalizeBlogStatus = (value: string | undefined, hasBlogContent: boolean): FacebookPostBlogStatus => {
  if (!hasBlogContent || value === FB_VIA_SCAN.BLOG_NONE) return FB_VIA_SCAN.BLOG_UNKNOWN;
  if (value === FB_VIA_SCAN.BLOG_UPLOADED) return FB_VIA_SCAN.BLOG_UPLOADED;
  if (value === FB_VIA_SCAN.BLOG_NOT_UPLOADED || value === FB_VIA_SCAN.BLOG_READY) return FB_VIA_SCAN.BLOG_NOT_UPLOADED;
  return FB_VIA_SCAN.BLOG_NOT_UPLOADED;
};
export const hasBlogArticleContent = (fields: { blogBody: string; blogAssetsCount: number; blogTitle: string; blogSlug: string; blogUrl: string }): boolean =>
  Boolean(fields.blogBody.trim() || fields.blogAssetsCount > 0 || fields.blogTitle.trim() || fields.blogSlug.trim() || fields.blogUrl.trim());
export async function writePostJsonFile(postFolderPath: string, payload: DiskPostJson): Promise<void> {
  const target = path.join(postFolderPath, FB_VIA_SCAN.POST_JSON_FILE);
  await performAtomicDiskWrite(target, `${stringifyJson(payload, null, 2)}\n`);
}
export async function scanPost(postsRootPath: string, postFolderName: string, fallbackOrder: number): Promise<ScannedPost> {
  const folderPath = path.join(postsRootPath, postFolderName);
  const blogDir = await resolveExistingSubdir(folderPath, FB_VIA_SCAN.BLOG_DIR, FB_VIA_SCAN.LEGACY_BLOG_IMG_DIR);
  const [postJsonRaw, captionPrimary, captionLegacy, blogPrimary, blogLegacy, assets, blogAssets] = await Promise.all([
    readTextFile(path.join(folderPath, FB_VIA_SCAN.POST_JSON_FILE)),
    readTextFile(path.join(folderPath, FB_VIA_SCAN.CAPTION_FILE)),
    readTextFile(path.join(folderPath, FB_VIA_SCAN.LEGACY_CAPTION_FILE)),
    blogDir ? readTextFile(path.join(blogDir, FB_VIA_SCAN.BLOG_FILE)) : Promise.resolve(""),
    readTextFile(path.join(folderPath, FB_VIA_SCAN.LEGACY_BLOG_FILE)),
    scanMediaAssetsInDir(folderPath),
    scanMediaAssetsInDir(blogDir),
  ]);
  const diskMeta = postJsonRaw ? parseJson<DiskPostJson>(postJsonRaw) : null;
  const captionRaw = captionPrimary || captionLegacy;
  const blogRaw = (blogPrimary || blogLegacy).trim();
  const hasVideo = assets.some((asset) => asset.mediaType === FB_VIA_SCAN.MEDIA_VIDEO);
  const parsedOrder = extractPostOrder(postFolderName) ?? diskMeta?.order ?? fallbackOrder;
  const mdTitle = extractBlogTitle(blogRaw);
  const mdSlug = extractBlogField(blogRaw, /^\*\*Slug:\*\*/i);
  const mdMeta = extractBlogField(blogRaw, /^\*\*Meta Description:\*\*/i);
  const explicitLinkSection = extractBracketSection(captionRaw, /^\[LINK[^\]]*\]\s*$/i);
  const explicitLinkMatch = /https?:\/\/\S+/i.exec(explicitLinkSection);
  const resolvedBlogTitle = mdTitle || diskMeta?.blog?.title?.trim() || "";
  const resolvedBlogSlug = mdSlug || diskMeta?.blog?.slug?.trim() || "";
  const resolvedBlogMeta = mdMeta || diskMeta?.blog?.metaDescription?.trim() || "";
  const resolvedBlogUrl = diskMeta?.blog?.url?.trim() || (explicitLinkMatch ? explicitLinkMatch[0].trim() : "");
  const blogDeleted = diskMeta?.blogDeleted === true;
  const hasBlogContent = !blogDeleted && hasBlogArticleContent({ blogBody: blogRaw, blogAssetsCount: blogAssets.length, blogTitle: resolvedBlogTitle, blogSlug: resolvedBlogSlug, blogUrl: resolvedBlogUrl });
  return {
    order: parsedOrder,
    folderName: postFolderName,
    folderPath,
    caption: extractBracketSection(captionRaw, /^\[CAPTION\]\s*$/i),
    comment: extractBracketSection(captionRaw, /^\[COMMENT[^\]]*\]\s*$/i),
    imageText: normalizeDiskImageText(diskMeta?.imageText) || extractBracketSection(captionRaw, /^\[IMAGE_TEXT\]\s*$/i),
    blogTitle: resolvedBlogTitle,
    blogSlug: resolvedBlogSlug,
    blogMeta: resolvedBlogMeta,
    blogBody: blogRaw,
    blogStatus: normalizeBlogStatus(diskMeta?.blog?.status, hasBlogContent),
    blogUrl: resolvedBlogUrl,
    blogNote: diskMeta?.blog?.note?.trim() || "",
    blogAssets,
    contentKind: hasVideo || diskMeta?.contentKind === FB_VIA_SCAN.CONTENT_VIDEO ? FB_VIA_SCAN.CONTENT_VIDEO : FB_VIA_SCAN.CONTENT_PHOTO,
    assets,
    hasBlogContent,
    postDeleted: diskMeta?.postDeleted === true,
    blogDeleted,
    diskMeta,
  };
}
export async function scanPosts(pageFolderPath: string): Promise<ScannedPost[]> {
  const postsRoot = await resolvePagePostsRoot(pageFolderPath);
  const subs = await listSubdirectories(postsRoot);
  const postFolders = subs.filter(isFacebookPostSubfolder);
  const scanned = await Promise.all(postFolders.map((name, index) => scanPost(postsRoot, name, index + 1)));
  return [...scanned].sort((a, b) => a.order - b.order || a.folderName.localeCompare(b.folderName, undefined, { numeric: true }));
}
