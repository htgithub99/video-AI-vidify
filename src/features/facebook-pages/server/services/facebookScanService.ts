import fs from "fs";
import path from "path";
import { FB_VIA_PARSER, FB_VIA_SCAN, FB_VIA_STORE } from "../../../../constants/facebookVia.js";
import type { FacebookPostAssetKind, FacebookPostBlogStatus, FacebookPostContentKind, FacebookPostMediaType } from "../../../../types/facebookVia";
export interface ScannedBranding {
  name: string;
  username: string;
  category: string;
  bio: string;
  websiteUrl: string;
  niche: string;
}
export interface ScannedPage {
  folderName: string;
  folderPath: string;
  branding: ScannedBranding | null;
  postCount: number;
  avatarFile: string;
  coverFile: string;
}
export interface ScannedAsset {
  fileName: string;
  kind: FacebookPostAssetKind;
  mediaType: FacebookPostMediaType;
  sizeBytes: number;
}
export interface ScannedBlogInfo {
  blogStatus: FacebookPostBlogStatus;
  blogUrl: string;
  blogNote: string;
}
export interface ScannedPost {
  folderName: string;
  folderPath: string;
  caption: string;
  comment: string;
  blogTitle: string;
  blogSlug: string;
  blogMeta: string;
  blogStatus: FacebookPostBlogStatus;
  blogUrl: string;
  blogNote: string;
  contentKind: FacebookPostContentKind;
  assets: ScannedAsset[];
}
const IMAGE_EXTENSIONS = new Set<string>(FB_VIA_SCAN.IMAGE_EXTENSIONS);
const VIDEO_EXTENSIONS = new Set<string>(FB_VIA_SCAN.VIDEO_EXTENSIONS);
const ASSET_RANK: Record<FacebookPostAssetKind, number> = { video: 0, post: 1, cover: 2, inline: 3, other: 4 };
const readTextFile = (filePath: string): Promise<string> => fs.promises.readFile(filePath, FB_VIA_STORE.UTF8).catch(() => "");
const stripDiacritics = (value: string): string =>
  value
    .normalize(FB_VIA_SCAN.UNICODE_NFD)
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, FB_VIA_SCAN.LETTER_D);
export const extractPostOrder = (folderName: string): number | null => {
  const normalized = stripDiacritics(folderName);
  const match = /(?:bai\s*viet|post)\s*(\d+)/i.exec(normalized) || /^(\d+)\b/.exec(normalized.trim());
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) ? parsed : null;
};
export const isFacebookPostSubfolder = (folderName: string): boolean => {
  const trimmed = folderName.trim();
  if (!trimmed) return false;
  if (trimmed.toLowerCase() === FB_VIA_SCAN.BRANDING_DIR.toLowerCase()) return false;
  const normalized = stripDiacritics(trimmed).toLowerCase();
  if (/\bads?\b|quang\s*cao/.test(normalized)) return false;
  return true;
};
const findBrandingImage = async (brandingDir: string, stems: readonly string[]): Promise<string> => {
  const entries = await fs.promises.readdir(brandingDir, { withFileTypes: true }).catch(() => []);
  const match = entries.find((entry) => entry.isFile() && IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase()) && stems.some((stem) => entry.name.toLowerCase().startsWith(stem)));
  return match ? match.name : "";
};
const listSubdirectories = async (folderPath: string): Promise<string[]> => {
  const entries = await fs.promises.readdir(folderPath, { withFileTypes: true }).catch(() => []);
  return entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
};
const dirExists = (targetPath: string): Promise<boolean> =>
  fs.promises
    .stat(targetPath)
    .then((stat) => stat.isDirectory())
    .catch(() => false);
export async function scanBranding(pageFolderPath: string): Promise<ScannedBranding | null> {
  const brandingFile = path.join(pageFolderPath, FB_VIA_SCAN.BRANDING_DIR, FB_VIA_SCAN.BRANDING_FILE);
  const raw = await readTextFile(brandingFile);
  if (!raw) return null;
  const initial: ScannedBranding = { name: "", username: "", category: "", bio: "", websiteUrl: "", niche: "" };
  return raw.split(/\r?\n/).reduce<ScannedBranding>((acc, line) => {
    const match = /^([^:]+):\s*(.*)$/.exec(line.trim());
    if (!match) return acc;
    const label = match[1].toLowerCase();
    const value = match[2].trim();
    if (!value) return acc;
    if (label.includes(FB_VIA_SCAN.LABEL_PAGE_NAME_VI) || label.includes(FB_VIA_SCAN.LABEL_PAGE_NAME_EN)) acc.name = value;
    else if (label.includes(FB_VIA_SCAN.LABEL_USERNAME)) acc.username = value.split(FB_VIA_SCAN.OPEN_PAREN)[0].trim();
    else if (label.includes(FB_VIA_SCAN.LABEL_CATEGORY_VI) || label.includes(FB_VIA_SCAN.LABEL_CATEGORY_EN)) acc.category = value;
    else if (label.startsWith(FB_VIA_SCAN.LABEL_BIO)) acc.bio = value;
    else if (label.includes(FB_VIA_SCAN.LABEL_WEBSITE_FULL) || label.includes(FB_VIA_SCAN.LABEL_WEBSITE)) acc.websiteUrl = value;
    else if (label.includes(FB_VIA_SCAN.LABEL_NICHE_VI) || label.includes(FB_VIA_SCAN.LABEL_NICHE_EN)) acc.niche = value;
    return acc;
  }, initial);
}
const countPostFolders = async (pageFolderPath: string): Promise<number> => {
  const subs = await listSubdirectories(pageFolderPath);
  return subs.filter(isFacebookPostSubfolder).length;
};
export async function scanPages(parentFolder: string): Promise<ScannedPage[]> {
  if (!parentFolder) return [];
  const subs = await listSubdirectories(parentFolder);
  const results = await Promise.all(
    subs.map(async (folderName): Promise<ScannedPage | null> => {
      const folderPath = path.join(parentFolder, folderName);
      const hasBranding = await dirExists(path.join(folderPath, FB_VIA_SCAN.BRANDING_DIR));
      if (!hasBranding) return null;
      const brandingDir = path.join(folderPath, FB_VIA_SCAN.BRANDING_DIR);
      const [postCount, branding, avatarFile, coverFile] = await Promise.all([countPostFolders(folderPath), scanBranding(folderPath), findBrandingImage(brandingDir, FB_VIA_SCAN.AVATAR_STEMS), findBrandingImage(brandingDir, FB_VIA_SCAN.COVER_STEMS)]);
      return { folderName, folderPath, branding, postCount, avatarFile, coverFile };
    }),
  );
  return results.filter((page): page is ScannedPage => Boolean(page));
}
export async function countPages(parentFolder: string): Promise<number> {
  if (!parentFolder) return 0;
  const subs = await listSubdirectories(parentFolder);
  const checks = await Promise.all(subs.map((folderName) => dirExists(path.join(parentFolder, folderName, FB_VIA_SCAN.BRANDING_DIR))));
  return checks.filter(Boolean).length;
}
const extractBracketSection = (raw: string, headerPattern: RegExp): string => {
  const lines = raw.split(/\r?\n/);
  const startIndex = lines.findIndex((line) => headerPattern.test(line.trim()));
  if (startIndex === -1) return "";
  const rest = lines.slice(startIndex + 1);
  const endIndex = rest.findIndex((line) => /^\[[A-Z0-9 #]+\]\s*$/i.test(line.trim()));
  const body = endIndex === -1 ? rest : rest.slice(0, endIndex);
  return body.join(FB_VIA_SCAN.NEWLINE_SPLIT).trim();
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
  if (/^post_\d+/.test(lower)) return FB_VIA_SCAN.KIND_POST;
  return FB_VIA_SCAN.KIND_OTHER;
};
const classifyBlogStatusText = (tagText: string, noteText: string, urlText: string): FacebookPostBlogStatus => {
  const normalized = stripDiacritics(`${tagText} ${noteText}`).toLowerCase();
  if (/chua\s*(?:up|dang|upload)/.test(normalized)) return FB_VIA_SCAN.BLOG_NOT_UPLOADED;
  if (/da\s*(?:dang|up|upload)|can\s*xoa\s*tren\s*web|uploaded/.test(normalized) || Boolean(urlText)) return FB_VIA_SCAN.BLOG_UPLOADED;
  return FB_VIA_SCAN.BLOG_NOT_UPLOADED;
};
const parseBlogStatusContent = (raw: string): Map<number, ScannedBlogInfo> => {
  const map = new Map<number, ScannedBlogInfo>();
  const lines = raw.split(/\r?\n/);
  let currentOrder: number | null = null;
  let currentTag = "";
  let currentUrl = "";
  let currentNote = "";
  const flushCurrent = (): void => {
    if (currentOrder === null) return;
    map.set(currentOrder, { blogStatus: classifyBlogStatusText(currentTag, currentNote, currentUrl), blogUrl: currentUrl, blogNote: currentNote });
    currentOrder = null;
    currentTag = "";
    currentUrl = "";
    currentNote = "";
  };
  lines.forEach((line) => {
    const trimmed = line.trim();
    const normalized = stripDiacritics(trimmed);
    const bracketMatch = /^\[([^\]]+)\]\s*(?:bai\s*viet|post)\s*(\d+)/i.exec(normalized);
    if (bracketMatch) {
      flushCurrent();
      currentTag = bracketMatch[1].trim();
      currentOrder = Number(bracketMatch[2]);
      return;
    }
    if (currentOrder !== null) {
      const linkMatch = /^link\s*:\s*(\S+)/i.exec(normalized);
      if (linkMatch) {
        const rawLinkMatch = /^[^:]+:\s*(\S+)/.exec(trimmed);
        currentUrl = rawLinkMatch ? rawLinkMatch[1].trim() : linkMatch[1].trim();
        return;
      }
      const noteMatch = /^ghi\s*chu\s*:\s*(.+)$/i.exec(normalized);
      if (noteMatch) {
        const rawNoteMatch = /^[^:]+:\s*(.+)$/.exec(trimmed);
        currentNote = rawNoteMatch ? rawNoteMatch[1].trim() : noteMatch[1].trim();
        return;
      }
    }
    const tableCells = trimmed.startsWith(FB_VIA_PARSER.PIPE)
      ? trimmed
          .split(FB_VIA_PARSER.PIPE)
          .map((cell) => cell.trim())
          .filter(Boolean)
      : [];
    if (tableCells.length >= 3) {
      const rowOrder = extractPostOrder(tableCells[0]);
      if (rowOrder !== null && !map.has(rowOrder)) {
        const statusCell = tableCells[2] || "";
        const linkCell = tableCells[4] || "";
        const extractedUrl = /https?:\/\/\S+/.exec(linkCell)?.[0] || "";
        const isPendingLink = /cho\s*dang/i.test(stripDiacritics(linkCell));
        map.set(rowOrder, { blogStatus: classifyBlogStatusText(statusCell, "", isPendingLink ? "" : extractedUrl), blogUrl: isPendingLink ? "" : extractedUrl, blogNote: statusCell });
      }
    }
  });
  flushCurrent();
  return map;
};
const extractMarkdownPageSection = (raw: string, targets: string[]): string => {
  const normalizedTargets = targets.filter(Boolean).map((name) => stripDiacritics(name).toLowerCase().trim());
  if (!normalizedTargets.length) return "";
  const lines = raw.split(/\r?\n/);
  const startIndex = lines.findIndex((line) => {
    const match = /^##\s+(.+)$/.exec(line.trim());
    if (!match) return false;
    const heading = stripDiacritics(match[1]).toLowerCase().trim();
    return normalizedTargets.some((target) => heading === target || heading.includes(target));
  });
  if (startIndex === -1) return "";
  const rest = lines.slice(startIndex + 1);
  const nextHeading = rest.findIndex((line) => /^##\s+/.test(line.trim()));
  return (nextHeading === -1 ? rest : rest.slice(0, nextHeading)).join(FB_VIA_SCAN.NEWLINE_SPLIT);
};
async function readFirstAvailableStatusFile(folderPath: string): Promise<string> {
  const contents = await Promise.all(FB_VIA_SCAN.BLOG_STATUS_FILES.map((fileName) => readTextFile(path.join(folderPath, fileName))));
  return contents.find((text) => Boolean(text.trim())) || "";
}
async function scanPageBlogStatuses(pageFolderPath: string): Promise<Map<number, ScannedBlogInfo>> {
  const localRaw = await readFirstAvailableStatusFile(pageFolderPath);
  if (localRaw) return parseBlogStatusContent(localRaw);
  const parentRaw = await readFirstAvailableStatusFile(path.dirname(pageFolderPath));
  if (!parentRaw) return new Map();
  const branding = await scanBranding(pageFolderPath);
  const section = extractMarkdownPageSection(parentRaw, [path.basename(pageFolderPath), branding?.name || ""]);
  return section ? parseBlogStatusContent(section) : new Map();
}
export async function scanPost(pageFolderPath: string, postFolderName: string, blogMap?: Map<number, ScannedBlogInfo>): Promise<ScannedPost> {
  const folderPath = path.join(pageFolderPath, postFolderName);
  const [captionRaw, blogRaw, entries] = await Promise.all([readTextFile(path.join(folderPath, FB_VIA_SCAN.CAPTION_FILE)), readTextFile(path.join(folderPath, FB_VIA_SCAN.BLOG_FILE)), fs.promises.readdir(folderPath, { withFileTypes: true }).catch(() => [])]);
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
        const stat = await fs.promises.stat(path.join(folderPath, entry.name)).catch(() => null);
        return { fileName: entry.name, kind: classifyAsset(entry.name, mediaType), mediaType, sizeBytes: stat?.size || 0 };
      }),
  );
  const assets = [...rawAssets].sort((a, b) => ASSET_RANK[a.kind] - ASSET_RANK[b.kind] || a.fileName.localeCompare(b.fileName, undefined, { numeric: true }));
  const hasVideo = assets.some((asset) => asset.mediaType === FB_VIA_SCAN.MEDIA_VIDEO);
  const order = extractPostOrder(postFolderName);
  const blogInfo = order !== null ? blogMap?.get(order) : undefined;
  return {
    folderName: postFolderName,
    folderPath,
    caption: extractBracketSection(captionRaw, /^\[CAPTION\]\s*$/i),
    comment: extractBracketSection(captionRaw, /^\[COMMENT[^\]]*\]\s*$/i),
    blogTitle: extractBlogTitle(blogRaw),
    blogSlug: extractBlogField(blogRaw, /^\*\*Slug:\*\*/i),
    blogMeta: extractBlogField(blogRaw, /^\*\*Meta Description:\*\*/i),
    blogStatus: blogInfo?.blogStatus ?? FB_VIA_SCAN.BLOG_UNKNOWN,
    blogUrl: blogInfo?.blogUrl ?? "",
    blogNote: blogInfo?.blogNote ?? "",
    contentKind: hasVideo ? FB_VIA_SCAN.CONTENT_VIDEO : FB_VIA_SCAN.CONTENT_PHOTO,
    assets,
  };
}
export async function scanPosts(pageFolderPath: string): Promise<ScannedPost[]> {
  const [subs, blogMap] = await Promise.all([listSubdirectories(pageFolderPath), scanPageBlogStatuses(pageFolderPath)]);
  const postFolders = subs.filter(isFacebookPostSubfolder);
  return Promise.all(postFolders.map((name) => scanPost(pageFolderPath, name, blogMap)));
}
