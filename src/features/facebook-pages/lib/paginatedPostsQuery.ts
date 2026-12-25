import { FB_VIA_PAGINATION, FB_VIA_SCAN, FB_VIA_UI } from "../../../constants/facebookVia.js";
import { getPagination } from "../../../lib/pagination.js";
import type {
  FacebookAssetScope,
  FacebookPaginatedPostsResult,
  FacebookPaginatedResult,
  FacebookPost,
  FacebookPostsQueryOptions,
  FacebookPostSummaryOption,
} from "../../../types/facebookVia.js";

const normalizeSearchText = (value: string): string =>
  (value || "")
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

export const toPostOffsetDateKey = (iso: string | null | undefined, tzOffsetMinutes?: number): string => {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  if (typeof tzOffsetMinutes === "number" && Number.isFinite(tzOffsetMinutes)) {
    const shifted = new Date(date.getTime() - tzOffsetMinutes * 60000);
    return FB_VIA_UI.dateKey(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate());
  }
  return FB_VIA_UI.dateKey(date.getFullYear(), date.getMonth() + 1, date.getDate());
};

const resolvePostSortTimestamp = (post: Pick<FacebookPost, "postedAt" | "scheduledAt" | "createdAt">): number => {
  const raw = post.postedAt || post.scheduledAt || post.createdAt || "";
  const parsed = raw ? Date.parse(raw) : NaN;
  return Number.isFinite(parsed) ? parsed : 0;
};

const comparePostsOldestFirst = (a: FacebookPost, b: FacebookPost): number =>
  a.order - b.order ||
  resolvePostSortTimestamp(a) - resolvePostSortTimestamp(b) ||
  a.folderName.localeCompare(b.folderName, undefined, { numeric: true });

const comparePostsNewestFirst = (a: FacebookPost, b: FacebookPost): number =>
  b.order - a.order ||
  resolvePostSortTimestamp(b) - resolvePostSortTimestamp(a) ||
  b.folderName.localeCompare(a.folderName, undefined, { numeric: true });

const hasPostBlogFields = (post: FacebookPost): boolean =>
  Boolean(
    post.blogBody.trim() ||
      post.blogAssets.length > 0 ||
      post.blogTitle.trim() ||
      post.blogSlug.trim() ||
      post.blogUrl.trim(),
  );

// Pure isomorphic projection shared by backend API and instant client-side filter/tab switching.
export function projectPaginatedFacebookPosts(
  allPosts: readonly FacebookPost[],
  activeScope: FacebookAssetScope = FB_VIA_SCAN.SCOPE_POST,
  options: FacebookPostsQueryOptions = {},
  nowMs = Date.now(),
): FacebookPaginatedPostsResult {
  const isBlogScope = activeScope === FB_VIA_SCAN.SCOPE_BLOG;
  const activeDateFilter = (options.dateFilter || FB_VIA_UI.FILTER_ALL).trim();
  const isAllDates = !activeDateFilter || activeDateFilter === FB_VIA_UI.FILTER_ALL;
  const shouldSortNewestFirst = isBlogScope || isAllDates;
  const sorted = [...allPosts].sort(shouldSortNewestFirst ? comparePostsNewestFirst : comparePostsOldestFirst);

  const countsByDate: Record<string, number> = {};
  let overdueCount = 0;
  let blogUploadedTotalCount = 0;

  sorted.forEach((post) => {
    const dateKey = toPostOffsetDateKey(post.scheduledAt || post.postedAt, options.tzOffsetMinutes);
    if (dateKey) countsByDate[dateKey] = (countsByDate[dateKey] ?? 0) + 1;
    if (post.blogStatus === FB_VIA_SCAN.BLOG_UPLOADED) blogUploadedTotalCount++;
    if (post.scheduledAt) {
      const scheduledMs = new Date(post.scheduledAt).getTime();
      if (
        Number.isFinite(scheduledMs) &&
        scheduledMs <= nowMs &&
        (post.status !== FB_VIA_UI.STATUS_POSTED || post.postedAt !== post.scheduledAt)
      ) {
        overdueCount++;
      }
    }
  });

  const blogNotUploadedTotalCount = sorted.length - blogUploadedTotalCount;
  const dateScoped = isAllDates
    ? sorted
    : sorted.filter((post) => toPostOffsetDateKey(post.scheduledAt || post.postedAt, options.tzOffsetMinutes) === activeDateFilter);

  const postedInDateCount = dateScoped.filter((post) => post.status === FB_VIA_UI.STATUS_POSTED).length;
  const unpostedInDateCount = dateScoped.length - postedInDateCount;
  const activeStatus = (options.statusFilter || FB_VIA_UI.STATUS_FILTER_ALL).trim();
  const activeBlog = (options.blogFilter || FB_VIA_UI.BLOG_FILTER_ALL).trim();
  const needle = normalizeSearchText((options.query || "").trim());
  const postCodeMatch = /^(?:bai\s*viet|post)\s*#?0*(\d+)$/i.exec(needle);
  const exactOrderNeedle = postCodeMatch ? Number(postCodeMatch[1]) : null;

  const filtered = dateScoped.filter((post) => {
    if (activeStatus === FB_VIA_UI.STATUS_FILTER_POSTED && post.status !== FB_VIA_UI.STATUS_POSTED) return false;
    if (activeStatus === FB_VIA_UI.STATUS_FILTER_UNPOSTED && post.status === FB_VIA_UI.STATUS_POSTED) return false;
    if (activeBlog === FB_VIA_UI.BLOG_FILTER_UPLOADED && post.blogStatus !== FB_VIA_SCAN.BLOG_UPLOADED) return false;
    if (activeBlog === FB_VIA_UI.BLOG_FILTER_NOT_UPLOADED && post.blogStatus === FB_VIA_SCAN.BLOG_UPLOADED) return false;
    if (!needle) return true;
    if (exactOrderNeedle !== null && Number.isFinite(exactOrderNeedle) && exactOrderNeedle > 0) {
      return post.order === exactOrderNeedle;
    }
    return [post.blogTitle, post.blogSlug, post.blogMeta, post.blogBody, post.caption, post.folderName].some((field) =>
      normalizeSearchText(field).includes(needle),
    );
  });

  const allItemsSummary: FacebookPostSummaryOption[] = sorted.map((post) => {
    const hasBlog = hasPostBlogFields(post);
    const fbSnippet = (post.caption.split(/\r?\n/)[0] || "").trim().slice(0, 100);
    return {
      folderName: post.folderName,
      order: post.order,
      title: isBlogScope ? post.blogTitle || fbSnippet || post.folderName : fbSnippet || post.blogTitle || post.folderName,
      status: post.status,
      blogStatus: post.blogStatus,
      scheduledAt: post.scheduledAt,
      hasBlog,
      blogTitle: post.blogTitle || "",
    };
  });

  const paginated = paginateItems(filtered, options.page, options.pageSize);
  return {
    ...paginated,
    allTotalCount: sorted.length,
    dateTotalCount: dateScoped.length,
    postedInDateCount,
    unpostedInDateCount,
    blogUploadedTotalCount,
    blogNotUploadedTotalCount,
    overdueCount,
    countsByDate,
    allFilteredFolderNames: filtered.map((post) => post.folderName),
    allItemsSummary,
  };
}
