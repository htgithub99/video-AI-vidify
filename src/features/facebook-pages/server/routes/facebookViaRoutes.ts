import { Router, type Request, type Response } from "express";
import type { Request as ExpressRequest, Response as ExpressResponse } from "express";
import { FB_VIA_ERRORS, FB_VIA_ROUTES } from "../../../../constants/facebookVia.js";
import {
  closeFacebookViaSession,
  getFacebookViaDetail,
  importFacebookVias,
  listFacebookPagePosts,
  listFacebookViaPages,
  listFacebookVias,
  openFacebookViaSession,
  pickParentFolder,
  readFacebookViaWorkspace,
  removeFacebookVia,
  removeFacebookViaPages,
  removeFacebookVias,
  resolveFacebookBrandingAsset,
  resolveFacebookPostAsset,
  restoreFacebookViaPages,
  saveFacebookVia,
  saveFacebookViaWorkspaceSnapshot,
  syncOverduePagePosts,
  syncOverdueViaPosts,
  updateFacebookPagePost,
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
router.get(
  FB_VIA_ROUTES.ROOT,
  handle(() => listFacebookVias()),
);
router.get(
  FB_VIA_ROUTES.WORKSPACE,
  handle(() => readFacebookViaWorkspace()),
);
router.put(
  FB_VIA_ROUTES.WORKSPACE,
  handle((req) => saveFacebookViaWorkspaceSnapshot(req.body)),
);
router.post(
  FB_VIA_ROUTES.PICK_FOLDER,
  handle(() => pickParentFolder()),
);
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
  handle((req) => listFacebookViaPages(req.params.id)),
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
  handle((req) => listFacebookPagePosts(req.params.id, req.params.pageFolder)),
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
router.get(FB_VIA_ROUTES.ASSETS_BY_ID, (req: ExpressRequest, res: ExpressResponse) => {
  const page = String(req.query.page || "");
  const post = String(req.query.post || "");
  const file = String(req.query.file || "");
  void sendAssetFile(res, resolveFacebookPostAsset(req.params.id, page, post, file));
});
router.get(FB_VIA_ROUTES.BRANDING_BY_ID, (req: ExpressRequest, res: ExpressResponse) => {
  const page = String(req.query.page || "");
  const file = String(req.query.file || "");
  void sendAssetFile(res, resolveFacebookBrandingAsset(req.params.id, page, file));
});
export default router;
