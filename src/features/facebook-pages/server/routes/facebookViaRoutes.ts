import { Router, type Request, type Response } from "express";
import type { Request as ExpressRequest, Response as ExpressResponse } from "express";
import { FB_VIA_ERRORS, FB_VIA_PAGINATION, FB_VIA_ROUTES, FB_VIA_SCAN } from "../../../../constants/facebookVia.js";
import type { FacebookAssetScope } from "../../../../types/facebookVia";
import {
  assignFacebookViaPages,
  closeFacebookViaSession,
  deleteFacebookPagePosts,
  fetchAllFacebookPagePostMetrics,
  fetchAndSaveFacebookPageFollowers,
  fetchFacebookPagePostMetrics,
  generateFacebookPostCommentReplies,
  getFacebookPageAds,
  getFacebookPageAiMarketingPlan,
  getFacebookPageAiMarketingPlanStatus,
  getFacebookViaDetail,
  getFacebookWebWritingRules,
  importFacebookVias,
  listFacebookCatalogPages,
  listFacebookPagePosts,
  listFacebookViaPages,
  listFacebookVias,
  openFacebookViaSession,
  pickParentFolder,
  queryFacebookCatalogPages,
  queryFacebookPagePosts,
  queryFacebookViaPages,
  queryFacebookVias,
  readFacebookViaWorkspace,
  removeFacebookVia,
  removeFacebookViaPages,
  removeFacebookVias,
  reorderFacebookPagePost,
  resolveFacebookAdsAsset,
  resolveFacebookBrandingAsset,
  resolveFacebookCatalogBrandingAsset,
  resolveFacebookPostAsset,
  restoreFacebookViaPages,
  cancelFacebookPageAiMarketingPlan,
  runFacebookPageAiMarketingPlan,
  runFacebookPostLinkHijackPlan,
  saveFacebookVia,
  saveFacebookViaWorkspaceSnapshot,
  syncOverduePagePosts,
  syncOverdueViaPosts,
  updateFacebookPageMeta,
  updateFacebookPagePost,
  updateFacebookWebWritingRules,
} from "../services/facebookViaService.js";
const router = Router();
router.use((_req, res, next) => {
  res.setHeader(FB_VIA_ROUTES.CACHE_CONTROL_HEADER, FB_VIA_ROUTES.CACHE_NO_STORE);
  next();
});
const handle = (task: (req: Request) => Promise<unknown>) => async (req: Request, res: Response) => {
  try {
    res.json({ success: true, data: await task(req) });
  } catch (error) {
    const message = error instanceof Error ? error.message : FB_VIA_ERRORS.DEFAULT_API;
    res.status(400).json({ success: false, error: message });
  }
};
const sendAssetFile = async (res: ExpressResponse, resolver: Promise<string>) => {
  try {
    const filePath = await resolver;
    res.sendFile(filePath, (error) => {
      if (error && !res.headersSent) res.status(404).end();
    });
  } catch (error) {
    res.status(404).json({ success: false, error: error instanceof Error ? error.message : FB_VIA_ERRORS.ASSET_NOT_FOUND });
  }
};
router.get(
  FB_VIA_ROUTES.ROOT,
  handle((req) =>
    req.query[FB_VIA_PAGINATION.PARAM_PAGINATED] === FB_VIA_PAGINATION.QUERY_PAGINATED
      ? queryFacebookVias({
          page: Number(req.query[FB_VIA_PAGINATION.PARAM_PAGE]),
          pageSize: Number(req.query[FB_VIA_PAGINATION.PARAM_PAGE_SIZE]),
          query: String(req.query[FB_VIA_PAGINATION.PARAM_QUERY] || ""),
          selectedViaId: String(req.query[FB_VIA_PAGINATION.PARAM_SELECTED_VIA] || ""),
        })
      : listFacebookVias(),
  ),
);
router.get(
  FB_VIA_ROUTES.WORKSPACE,
  handle(() => readFacebookViaWorkspace()),
);
router.put(
  FB_VIA_ROUTES.WORKSPACE,
  handle((req) => saveFacebookViaWorkspaceSnapshot(req.body)),
);
router.get(
  FB_VIA_ROUTES.WEB_WRITING_RULES,
  handle(() => getFacebookWebWritingRules()),
);
router.put(
  FB_VIA_ROUTES.WEB_WRITING_RULES,
  handle((req) => updateFacebookWebWritingRules(req.body)),
);
router.post(
  FB_VIA_ROUTES.PICK_FOLDER,
  handle(() => pickParentFolder()),
);
router.get(
  FB_VIA_ROUTES.CATALOG_PAGES,
  handle((req) =>
    req.query[FB_VIA_PAGINATION.PARAM_PAGINATED] === FB_VIA_PAGINATION.QUERY_PAGINATED
      ? queryFacebookCatalogPages({
          folder: String(req.query[FB_VIA_PAGINATION.PARAM_FOLDER] || ""),
          page: Number(req.query[FB_VIA_PAGINATION.PARAM_PAGE]),
          pageSize: Number(req.query[FB_VIA_PAGINATION.PARAM_PAGE_SIZE]),
          query: String(req.query[FB_VIA_PAGINATION.PARAM_QUERY] || ""),
        })
      : listFacebookCatalogPages(String(req.query.folder || "")),
  ),
);
router.get(FB_VIA_ROUTES.CATALOG_BRANDING, (req: ExpressRequest, res: ExpressResponse) => {
  const folder = String(req.query.folder || "");
  const page = String(req.query.page || "");
  const file = String(req.query.file || "");
  void sendAssetFile(res, resolveFacebookCatalogBrandingAsset(folder, page, file));
});
router.post(
  FB_VIA_ROUTES.IMPORT,
  handle((req) => importFacebookVias(req.body?.vias)),
);
router.post(
  FB_VIA_ROUTES.BULK_DELETE,
  handle((req) => removeFacebookVias(req.body?.ids)),
);
router.get(
  FB_VIA_ROUTES.BY_ID,
  handle((req) => getFacebookViaDetail(req.params.id)),
);
router.post(
  FB_VIA_ROUTES.ROOT,
  handle((req) => saveFacebookVia(req.body)),
);
router.put(
  FB_VIA_ROUTES.BY_ID,
  handle((req) => saveFacebookVia(req.body, req.params.id)),
);
router.delete(
  FB_VIA_ROUTES.BY_ID,
  handle((req) => removeFacebookVia(req.params.id)),
);
router.post(
  FB_VIA_ROUTES.OPEN_BY_ID,
  handle((req) => openFacebookViaSession(req.params.id, { injectCookie: Boolean(req.body?.injectCookie), cookieOverride: req.body?.cookie ? String(req.body.cookie).trim() : undefined })),
);
router.post(
  FB_VIA_ROUTES.INJECT_COOKIE_BY_ID,
  handle((req) => openFacebookViaSession(req.params.id, { injectCookie: true, cookieOverride: req.body?.cookie ? String(req.body.cookie).trim() : undefined })),
);
router.post(
  FB_VIA_ROUTES.CLOSE_BY_ID,
  handle((req) => closeFacebookViaSession(req.params.id)),
);
router.get(
  FB_VIA_ROUTES.PAGES_BY_ID,
  handle((req) =>
    req.query[FB_VIA_PAGINATION.PARAM_PAGINATED] === FB_VIA_PAGINATION.QUERY_PAGINATED
      ? queryFacebookViaPages(req.params.id, {
          page: Number(req.query[FB_VIA_PAGINATION.PARAM_PAGE]),
          pageSize: Number(req.query[FB_VIA_PAGINATION.PARAM_PAGE_SIZE]),
          selectedPageFolder: String(req.query[FB_VIA_PAGINATION.PARAM_SELECTED_PAGE] || ""),
        })
      : listFacebookViaPages(req.params.id),
  ),
);
router.put(
  FB_VIA_ROUTES.PAGES_ASSIGN,
  handle((req) => assignFacebookViaPages(req.params.id, req.body?.pageFolders, req.body?.parentFolder ? String(req.body.parentFolder) : undefined)),
);
router.post(
  FB_VIA_ROUTES.PAGES_BULK_DELETE,
  handle((req) => removeFacebookViaPages(req.params.id, req.body?.pageFolders)),
);
router.post(
  FB_VIA_ROUTES.PAGES_RESTORE,
  handle((req) => restoreFacebookViaPages(req.params.id)),
);
router.get(
  FB_VIA_ROUTES.POSTS_BY_PAGE,
  handle((req) => {
    const scope: FacebookAssetScope = req.query[FB_VIA_PAGINATION.PARAM_SCOPE] === FB_VIA_SCAN.SCOPE_BLOG ? FB_VIA_SCAN.SCOPE_BLOG : FB_VIA_SCAN.SCOPE_POST;
    return req.query[FB_VIA_PAGINATION.PARAM_PAGINATED] === FB_VIA_PAGINATION.QUERY_PAGINATED
      ? queryFacebookPagePosts(req.params.id, req.params.pageFolder, {
          scope,
          page: Number(req.query[FB_VIA_PAGINATION.PARAM_PAGE]),
          pageSize: Number(req.query[FB_VIA_PAGINATION.PARAM_PAGE_SIZE]),
          dateFilter: String(req.query[FB_VIA_PAGINATION.PARAM_DATE_FILTER] || ""),
          tzOffsetMinutes: req.query[FB_VIA_PAGINATION.PARAM_TZ_OFFSET] !== undefined ? Number(req.query[FB_VIA_PAGINATION.PARAM_TZ_OFFSET]) : undefined,
          statusFilter: String(req.query[FB_VIA_PAGINATION.PARAM_STATUS_FILTER] || ""),
          blogFilter: String(req.query[FB_VIA_PAGINATION.PARAM_BLOG_FILTER] || ""),
          query: String(req.query[FB_VIA_PAGINATION.PARAM_QUERY] || ""),
        })
      : listFacebookPagePosts(req.params.id, req.params.pageFolder, scope);
  }),
);
router.post(
  FB_VIA_ROUTES.POSTS_BULK_DELETE_BY_PAGE,
  handle((req) => {
    const scope = req.body?.scope;
    return deleteFacebookPagePosts(req.params.id, req.params.pageFolder, req.body?.postFolders, scope, req.body?.hardDelete === true);
  }),
);
router.post(
  FB_VIA_ROUTES.POSTS_REORDER_BY_PAGE,
  handle((req) => reorderFacebookPagePost(req.params.id, req.params.pageFolder, req.body)),
);
router.put(
  FB_VIA_ROUTES.PAGE_META_BY_FOLDER,
  handle((req) => updateFacebookPageMeta(req.params.id, req.params.pageFolder, req.body)),
);
router.post(
  FB_VIA_ROUTES.PAGE_FETCH_ALL_METRICS,
  handle((req) => fetchAllFacebookPagePostMetrics(req.params.id, req.params.pageFolder, req.body)),
);
router.post(
  FB_VIA_ROUTES.PAGE_FETCH_FOLLOWERS,
  handle((req) => fetchAndSaveFacebookPageFollowers(req.params.id, req.params.pageFolder, req.body?.pageUrl)),
);
router.post(
  FB_VIA_ROUTES.PAGE_AI_MARKETING_PLAN_CANCEL,
  handle((req) => cancelFacebookPageAiMarketingPlan(req.params.id, req.params.pageFolder, req.body?.runId)),
);
router.get(
  FB_VIA_ROUTES.PAGE_AI_MARKETING_PLAN_STATUS,
  handle((req) => getFacebookPageAiMarketingPlanStatus(req.params.id, req.params.pageFolder)),
);
router.get(
  FB_VIA_ROUTES.PAGE_AI_MARKETING_PLAN,
  handle(async (req) => {
    const plan=await getFacebookPageAiMarketingPlan(req.params.id, req.params.pageFolder);
    if(req.query.fields!=="development") return plan;
    const state=plan?.development;
    return state?{mode:state.mode,startDate:state.startDate}:null;
  }),
);
router.post(
  FB_VIA_ROUTES.PAGE_AI_MARKETING_PLAN,
  handle((req) => runFacebookPageAiMarketingPlan(req.params.id, req.params.pageFolder, req.body?.runId, req.body?.attachOnly === true, req.body?.analysisOptions)),
);
router.get(
  FB_VIA_ROUTES.ADS_BY_PAGE,
  handle((req) => getFacebookPageAds(req.params.id, req.params.pageFolder)),
);
router.post(
  FB_VIA_ROUTES.SYNC_OVERDUE_BY_PAGE,
  handle((req) => syncOverduePagePosts(req.params.id, req.params.pageFolder)),
);
router.post(
  FB_VIA_ROUTES.SYNC_OVERDUE_BY_VIA,
  handle((req) => syncOverdueViaPosts(req.params.id)),
);
router.put(
  FB_VIA_ROUTES.POST_BY_ID,
  handle((req) => updateFacebookPagePost(req.params.id, req.params.postId, req.body)),
);
router.post(
  FB_VIA_ROUTES.POST_FETCH_METRICS_BY_ID,
  handle((req) => fetchFacebookPagePostMetrics(req.params.id, req.params.postId, req.body?.postUrl)),
);
router.post(
  FB_VIA_ROUTES.POST_LINK_HIJACK_BY_ID,
  handle((req) => runFacebookPostLinkHijackPlan(req.params.id, req.params.postId, req.body)),
);
router.post(
  FB_VIA_ROUTES.POST_REPLY_COMMENTS_BY_ID,
  handle((req) => generateFacebookPostCommentReplies(req.params.id, req.params.postId, req.body)),
);
router.get(FB_VIA_ROUTES.ASSETS_BY_ID, (req: ExpressRequest, res: ExpressResponse) => {
  const page = String(req.query.page || "");
  const post = String(req.query.post || "");
  const file = String(req.query.file || "");
  const scope: FacebookAssetScope = req.query.scope === FB_VIA_SCAN.SCOPE_BLOG ? FB_VIA_SCAN.SCOPE_BLOG : FB_VIA_SCAN.SCOPE_POST;
  void sendAssetFile(res, resolveFacebookPostAsset(req.params.id, page, post, file, scope));
});
router.get(FB_VIA_ROUTES.BRANDING_BY_ID, (req: ExpressRequest, res: ExpressResponse) => {
  const page = String(req.query.page || "");
  const file = String(req.query.file || "");
  void sendAssetFile(res, resolveFacebookBrandingAsset(req.params.id, page, file));
});
router.get(FB_VIA_ROUTES.ADS_ASSETS_BY_ID, (req: ExpressRequest, res: ExpressResponse) => {
  const page = String(req.query.page || "");
  const file = String(req.query.file || "");
  void sendAssetFile(res, resolveFacebookAdsAsset(req.params.id, page, file));
});
export default router;
