import { FB_VIA_PAGINATION, FB_VIA_ROUTES, FB_VIA_SCAN, FB_VIA_UI } from "../../../constants/facebookVia.js";
import type {
  FacebookAssetScope,
  FacebookPageAdsOverview,
  FacebookPageDetailTab,
  FacebookPaginatedPostsResult,
  FacebookPost,
  FacebookPostsQueryOptions,
  FacebookWebWritingRules,
  PageDevelopment,
} from "../../../types/facebookVia.js";
import { projectPaginatedFacebookPosts } from "../lib/paginatedPostsQuery.js";
import { requestFacebookViaApi } from "./facebookViaApi.js";

export interface CachedStrategyBundle {
  posts: FacebookPost[];
  development: Pick<PageDevelopment, "mode" | "startDate"> | null;
}

const paginatedPostsCache = new Map<string, FacebookPaginatedPostsResult>();
const paginatedPostsInflight = new Map<string, Promise<FacebookPaginatedPostsResult>>();

const strategyBundleCache = new Map<string, CachedStrategyBundle>();
const strategyBundleInflight = new Map<string, Promise<CachedStrategyBundle>>();

const allBlogPostsCache = new Map<string, FacebookPost[]>();
const allBlogPostsInflight = new Map<string, Promise<FacebookPost[]>>();

const pageAdsCache = new Map<string, FacebookPageAdsOverview>();
const pageAdsInflight = new Map<string, Promise<FacebookPageAdsOverview>>();

let writingRulesCache: FacebookWebWritingRules | null = null;
let writingRulesInflight: Promise<FacebookWebWritingRules> | null = null;

export const getLocalDateKeyForPosts = (date = new Date()): string =>
  FB_VIA_UI.dateKey(date.getFullYear(), date.getMonth() + 1, date.getDate());

const pagePairKey = (viaId: string, pageFolder: string): string => `${viaId}::${pageFolder}`;

export function invalidatePagePosts(viaId: string, pageFolder: string) {
  const prefix = FB_VIA_ROUTES.posts(viaId, pageFolder).split("?")[0] + "?";
  for (const key of paginatedPostsCache.keys()) if (key.startsWith(prefix)) paginatedPostsCache.delete(key);
  for (const key of paginatedPostsInflight.keys()) if (key.startsWith(prefix)) paginatedPostsInflight.delete(key);
  const key = pagePairKey(viaId, pageFolder);
  strategyBundleCache.delete(key);
  strategyBundleInflight.delete(key);
  allBlogPostsCache.delete(key);
  allBlogPostsInflight.delete(key);
}

// Synchronously updates all warm in-memory caches when a single post is patched so subsequent filter switches stay exact.
export function updateCachedPagePostItem(updated: FacebookPost): void {
  const key = pagePairKey(updated.viaId, updated.pageFolder);
  const existingBundle = strategyBundleCache.get(key);
  if (existingBundle) {
    strategyBundleCache.set(key, {
      ...existingBundle,
      posts: existingBundle.posts.map((item) => (item.id === updated.id ? updated : item)),
    });
  }
  const existingBlogs = allBlogPostsCache.get(key);
  if (existingBlogs) {
    allBlogPostsCache.set(
      key,
      existingBlogs.map((item) => (item.id === updated.id ? updated : item)),
    );
  }
  const prefix = FB_VIA_ROUTES.posts(updated.viaId, updated.pageFolder).split("?")[0] + "?";
  for (const routeKey of paginatedPostsCache.keys()) {
    if (routeKey.startsWith(prefix)) paginatedPostsCache.delete(routeKey);
  }
}

export const getCachedPaginatedPosts = (routeUrl: string): FacebookPaginatedPostsResult | undefined =>
  paginatedPostsCache.get(routeUrl);

export const setCachedPaginatedPosts = (routeUrl: string, data: FacebookPaginatedPostsResult): void => {
  paginatedPostsCache.set(routeUrl, data);
};

// Resolves any filter/date/search/page view in 0ms from either exact route cache or the full pre-warmed Page post list.
export function resolveInstantPaginatedPosts(
  viaId: string,
  pageFolder: string,
  routeUrl: string,
  options: FacebookPostsQueryOptions = {},
): FacebookPaginatedPostsResult | undefined {
  const exact = paginatedPostsCache.get(routeUrl);
  if (exact) return exact;
  const activeScope: FacebookAssetScope = options.scope === FB_VIA_SCAN.SCOPE_BLOG ? FB_VIA_SCAN.SCOPE_BLOG : FB_VIA_SCAN.SCOPE_POST;
  const key = pagePairKey(viaId, pageFolder);
  const sourcePosts =
    activeScope === FB_VIA_SCAN.SCOPE_BLOG ? allBlogPostsCache.get(key) : strategyBundleCache.get(key)?.posts;
  if (!sourcePosts) return undefined;
  const projected = projectPaginatedFacebookPosts(sourcePosts, activeScope, options);
  paginatedPostsCache.set(routeUrl, projected);
  return projected;
}

export const fetchPaginatedPostsWithCache = (routeUrl: string): Promise<FacebookPaginatedPostsResult> => {
  const existing = paginatedPostsInflight.get(routeUrl);
  if (existing) return existing;
  const promise = requestFacebookViaApi<FacebookPaginatedPostsResult>(routeUrl)
    .then((data) => {
      if (paginatedPostsInflight.get(routeUrl) === promise) paginatedPostsCache.set(routeUrl, data);
      return data;
    })
    .finally(() => {
      if (paginatedPostsInflight.get(routeUrl) === promise) paginatedPostsInflight.delete(routeUrl);
    });
  paginatedPostsInflight.set(routeUrl, promise);
  return promise;
};

export const fetchAllBlogPostsWithCache = (viaId: string, pageFolder: string): Promise<FacebookPost[]> => {
  const key = pagePairKey(viaId, pageFolder);
  const existing = allBlogPostsInflight.get(key);
  if (existing) return existing;
  const promise = requestFacebookViaApi<FacebookPost[]>(FB_VIA_ROUTES.posts(viaId, pageFolder, FB_VIA_SCAN.SCOPE_BLOG))
    .then((posts) => {
      if (allBlogPostsInflight.get(key) === promise) allBlogPostsCache.set(key, posts);
      return allBlogPostsCache.get(key) ?? posts;
    })
    .finally(() => {
      if (allBlogPostsInflight.get(key) === promise) allBlogPostsInflight.delete(key);
    });
  allBlogPostsInflight.set(key, promise);
  return promise;
};

export const getCachedStrategyBundle = (viaId: string, pageFolder: string): CachedStrategyBundle | undefined =>
  strategyBundleCache.get(pagePairKey(viaId, pageFolder));

export const setCachedStrategyBundle = (viaId: string, pageFolder: string, bundle: CachedStrategyBundle): void => {
  const key = pagePairKey(viaId, pageFolder);
  strategyBundleInflight.delete(key);
  strategyBundleCache.set(key, bundle);
};

export function loadDevelopment(viaId: string, pageFolder: string) {
  const cached = getCachedStrategyBundle(viaId, pageFolder);
  if (cached?.development) return Promise.resolve(cached.development);
  return requestFacebookViaApi<CachedStrategyBundle["development"]>(
    FB_VIA_ROUTES.pageAiMarketingPlan(viaId, pageFolder) + "?fields=development",
  ).catch(() => null);
}

export const fetchStrategyBundleWithCache = (viaId: string, pageFolder: string): Promise<CachedStrategyBundle> => {
  const key = pagePairKey(viaId, pageFolder);
  const existing = strategyBundleInflight.get(key);
  if (existing) return existing;
  const promise = Promise.all([
    requestFacebookViaApi<FacebookPost[]>(FB_VIA_ROUTES.posts(viaId, pageFolder, FB_VIA_SCAN.SCOPE_POST)),
    loadDevelopment(viaId, pageFolder),
  ])
    .then(([posts, development]) => {
      const bundle: CachedStrategyBundle = { posts, development };
      if (strategyBundleInflight.get(key) === promise) strategyBundleCache.set(key, bundle);
      return strategyBundleCache.get(key) ?? bundle;
    })
    .finally(() => {
      if (strategyBundleInflight.get(key) === promise) strategyBundleInflight.delete(key);
    });
  strategyBundleInflight.set(key, promise);
  return promise;
};

export const getCachedPageAds = (viaId: string, pageFolder: string): FacebookPageAdsOverview | undefined =>
  pageAdsCache.get(pagePairKey(viaId, pageFolder));

export const setCachedPageAds = (viaId: string, pageFolder: string, data: FacebookPageAdsOverview): void => {
  pageAdsCache.set(pagePairKey(viaId, pageFolder), data);
};

export const fetchPageAdsWithCache = (viaId: string, pageFolder: string): Promise<FacebookPageAdsOverview> => {
  const key = pagePairKey(viaId, pageFolder);
  const existing = pageAdsInflight.get(key);
  if (existing) return existing;
  const promise = requestFacebookViaApi<FacebookPageAdsOverview>(FB_VIA_ROUTES.pageAds(viaId, pageFolder))
    .then((data) => {
      pageAdsCache.set(key, data);
      return data;
    })
    .finally(() => {
      pageAdsInflight.delete(key);
    });
  pageAdsInflight.set(key, promise);
  return promise;
};

export const getCachedWritingRules = (): FacebookWebWritingRules | null => writingRulesCache;

export const setCachedWritingRules = (rules: FacebookWebWritingRules): void => {
  writingRulesCache = rules;
};

export const fetchWritingRulesWithCache = (): Promise<FacebookWebWritingRules> => {
  if (writingRulesInflight) return writingRulesInflight;
  writingRulesInflight = requestFacebookViaApi<FacebookWebWritingRules>(FB_VIA_ROUTES.WEB_WRITING_RULES)
    .then((data) => {
      writingRulesCache = data;
      return data;
    })
    .finally(() => {
      writingRulesInflight = null;
    });
  return writingRulesInflight;
};

export const buildInitialPostsRoute = (viaId: string, pageFolder: string): string =>
  FB_VIA_ROUTES.postsPaginated(viaId, pageFolder, {
    page: FB_VIA_PAGINATION.FIRST_PAGE,
    pageSize: FB_VIA_PAGINATION.DEFAULT_PAGE_SIZE,
    dateFilter: getLocalDateKeyForPosts(),
    tzOffsetMinutes: new Date().getTimezoneOffset(),
    statusFilter: FB_VIA_UI.STATUS_FILTER_ALL,
  });

export const buildAllDatesPostsRoute = (viaId: string, pageFolder: string): string =>
  FB_VIA_ROUTES.postsPaginated(viaId, pageFolder, {
    page: FB_VIA_PAGINATION.FIRST_PAGE,
    pageSize: FB_VIA_PAGINATION.DEFAULT_PAGE_SIZE,
    dateFilter: FB_VIA_UI.FILTER_ALL,
    tzOffsetMinutes: new Date().getTimezoneOffset(),
    statusFilter: FB_VIA_UI.STATUS_FILTER_ALL,
  });

export const buildInitialBlogsRoute = (viaId: string, pageFolder: string): string =>
  FB_VIA_ROUTES.postsPaginated(viaId, pageFolder, {
    scope: FB_VIA_SCAN.SCOPE_BLOG,
    page: FB_VIA_PAGINATION.FIRST_PAGE,
    pageSize: FB_VIA_PAGINATION.DEFAULT_PAGE_SIZE,
    blogFilter: FB_VIA_UI.BLOG_FILTER_ALL,
    query: "",
  });

export const buildInitialBlogSlotsSummaryRoute = (viaId: string, pageFolder: string): string =>
  FB_VIA_ROUTES.postsPaginated(viaId, pageFolder, {
    scope: FB_VIA_SCAN.SCOPE_POST,
    page: FB_VIA_PAGINATION.FIRST_PAGE,
    pageSize: FB_VIA_PAGINATION.FIRST_PAGE,
    dateFilter: FB_VIA_UI.FILTER_ALL,
  });

// Checks synchronously whether all required cache entries for a Page detail tab are already hydrated in memory.
export const isFacebookPageTabReady = (
  viaId: string,
  pageFolder: string,
  tab: FacebookPageDetailTab,
): boolean => {
  const pairKey = pagePairKey(viaId, pageFolder);
  if (tab === FB_VIA_UI.TAB_BRANDING) return true;
  if (tab === FB_VIA_UI.TAB_RULES) return Boolean(writingRulesCache);
  if (tab === FB_VIA_UI.TAB_ADS) return pageAdsCache.has(pairKey);
  if (tab === FB_VIA_UI.TAB_STRATEGY) return strategyBundleCache.has(pairKey);
  if (tab === FB_VIA_UI.TAB_BLOGS) {
    return (
      paginatedPostsCache.has(buildInitialBlogsRoute(viaId, pageFolder)) &&
      paginatedPostsCache.has(buildInitialBlogSlotsSummaryRoute(viaId, pageFolder)) &&
      allBlogPostsCache.has(pairKey)
    );
  }
  return (
    paginatedPostsCache.has(buildInitialPostsRoute(viaId, pageFolder)) &&
    strategyBundleCache.has(pairKey)
  );
};

// Prefetches the active Page tab synchronously (awaitable) and warms all sibling tabs in the background.
export const prefetchFacebookPageTab = async (
  viaId: string,
  pageFolder: string,
  tab: FacebookPageDetailTab,
): Promise<void> => {
  try {
    if (tab === FB_VIA_UI.TAB_BLOGS) {
      await Promise.all([
        fetchPaginatedPostsWithCache(buildInitialBlogsRoute(viaId, pageFolder)),
        fetchAllBlogPostsWithCache(viaId, pageFolder).catch(() => []),
        fetchPaginatedPostsWithCache(buildInitialBlogSlotsSummaryRoute(viaId, pageFolder)).catch(() => null),
      ]);
      return;
    }
    if (tab === FB_VIA_UI.TAB_STRATEGY) {
      await fetchStrategyBundleWithCache(viaId, pageFolder);
      return;
    }
    if (tab === FB_VIA_UI.TAB_RULES) {
      await fetchWritingRulesWithCache();
      return;
    }
    if (tab === FB_VIA_UI.TAB_ADS) {
      await fetchPageAdsWithCache(viaId, pageFolder);
      return;
    }
    if (tab === FB_VIA_UI.TAB_POSTS) {
      await Promise.all([
        fetchPaginatedPostsWithCache(buildInitialPostsRoute(viaId, pageFolder)),
        fetchPaginatedPostsWithCache(buildAllDatesPostsRoute(viaId, pageFolder)).catch(() => null),
        fetchStrategyBundleWithCache(viaId, pageFolder).catch(() => null),
      ]);
    }
  } catch {
    // Let individual panel surface its own error UI if needed.
  }
};

// Warms all detail tabs and full post/blog lists for a Page so tab and filter switching occur in 0ms.
export const warmFacebookPageAllTabs = (viaId: string, pageFolder: string): void => {
  const postsRoute = buildInitialPostsRoute(viaId, pageFolder);
  if (!paginatedPostsCache.has(postsRoute)) {
    void fetchPaginatedPostsWithCache(postsRoute).catch(() => undefined);
  }
  const allDatesRoute = buildAllDatesPostsRoute(viaId, pageFolder);
  if (!paginatedPostsCache.has(allDatesRoute)) {
    void fetchPaginatedPostsWithCache(allDatesRoute).catch(() => undefined);
  }
  const blogsRoute = buildInitialBlogsRoute(viaId, pageFolder);
  if (!paginatedPostsCache.has(blogsRoute)) {
    void fetchPaginatedPostsWithCache(blogsRoute).catch(() => undefined);
    void fetchPaginatedPostsWithCache(buildInitialBlogSlotsSummaryRoute(viaId, pageFolder)).catch(() => undefined);
  }
  const pairKey = pagePairKey(viaId, pageFolder);
  if (!strategyBundleCache.has(pairKey)) {
    void fetchStrategyBundleWithCache(viaId, pageFolder).catch(() => undefined);
  }
  if (!allBlogPostsCache.has(pairKey)) {
    void fetchAllBlogPostsWithCache(viaId, pageFolder).catch(() => undefined);
  }
  if (!pageAdsCache.has(pairKey)) {
    void fetchPageAdsWithCache(viaId, pageFolder).catch(() => undefined);
  }
  if (!writingRulesCache) {
    void fetchWritingRulesWithCache().catch(() => undefined);
  }
};
