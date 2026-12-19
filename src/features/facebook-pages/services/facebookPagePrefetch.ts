import {
  FB_VIA_PAGINATION,
  FB_VIA_ROUTES,
  FB_VIA_SCAN,
  FB_VIA_UI,
} from "../../../constants/facebookVia.js";
import type {
  FacebookAiMarketingPlan,
  FacebookAiMarketingPlanStatusResult,
  FacebookPageAdsOverview,
  FacebookPageDetailTab,
  FacebookPaginatedPostsResult,
  FacebookPost,
  FacebookWebWritingRules,
} from "../../../types/facebookVia.js";
import { requestFacebookViaApi } from "./facebookViaApi.js";

export interface CachedStrategyBundle {
  posts: FacebookPost[];
  aiPlan: FacebookAiMarketingPlan | null;
  statusRes: FacebookAiMarketingPlanStatusResult | null;
}

const paginatedPostsCache = new Map<string, FacebookPaginatedPostsResult>();
const paginatedPostsInflight = new Map<string, Promise<FacebookPaginatedPostsResult>>();

const strategyBundleCache = new Map<string, CachedStrategyBundle>();
const strategyBundleInflight = new Map<string, Promise<CachedStrategyBundle>>();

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
  strategyBundleCache.delete(pagePairKey(viaId, pageFolder));
  strategyBundleInflight.delete(pagePairKey(viaId, pageFolder));
}

export const getCachedPaginatedPosts = (routeUrl: string): FacebookPaginatedPostsResult | undefined =>
  paginatedPostsCache.get(routeUrl);

export const setCachedPaginatedPosts = (routeUrl: string, data: FacebookPaginatedPostsResult): void => {
  paginatedPostsCache.set(routeUrl, data);
};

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

export const getCachedStrategyBundle = (viaId: string, pageFolder: string): CachedStrategyBundle | undefined =>
  strategyBundleCache.get(pagePairKey(viaId, pageFolder));

export const setCachedStrategyBundle = (viaId: string, pageFolder: string, bundle: CachedStrategyBundle): void => {
  const key = pagePairKey(viaId, pageFolder);
  strategyBundleInflight.delete(key);
  strategyBundleCache.set(key, bundle);
};

export const fetchStrategyBundleWithCache = (viaId: string, pageFolder: string): Promise<CachedStrategyBundle> => {
  const key = pagePairKey(viaId, pageFolder);
  const existing = strategyBundleInflight.get(key);
  if (existing) return existing;
  const promise = Promise.all([
    requestFacebookViaApi<FacebookPost[]>(FB_VIA_ROUTES.posts(viaId, pageFolder, FB_VIA_SCAN.SCOPE_POST)),
    requestFacebookViaApi<FacebookAiMarketingPlan | null>(FB_VIA_ROUTES.pageAiMarketingPlan(viaId, pageFolder)).catch(() => null),
    requestFacebookViaApi<FacebookAiMarketingPlanStatusResult>(FB_VIA_ROUTES.pageAiMarketingPlanStatus(viaId, pageFolder)).catch(
      () => null,
    ),
  ])
    .then(([posts, aiPlan, statusRes]) => {
      const bundle: CachedStrategyBundle = { posts, aiPlan, statusRes };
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
      await fetchPaginatedPostsWithCache(buildInitialPostsRoute(viaId, pageFolder));
    }
  } catch {
    // Let individual panel surface its own error UI if needed.
  }
};

// Warms all detail tabs for a Page in the background so tab switching has zero loading states.
export const warmFacebookPageAllTabs = (viaId: string, pageFolder: string): void => {
  const postsRoute = buildInitialPostsRoute(viaId, pageFolder);
  if (!paginatedPostsCache.has(postsRoute)) {
    void fetchPaginatedPostsWithCache(postsRoute).catch(() => undefined);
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
  if (!pageAdsCache.has(pairKey)) {
    void fetchPageAdsWithCache(viaId, pageFolder).catch(() => undefined);
  }
  if (!writingRulesCache) {
    void fetchWritingRulesWithCache().catch(() => undefined);
  }
};
