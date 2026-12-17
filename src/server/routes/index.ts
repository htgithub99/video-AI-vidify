import { SOURCE_TEXT_PROXIES } from "../../constants/sourceText.js";
import express from "express";
import { SERVER_ROUTES } from "../../constants/apiRoutes.js";
import { getVoices } from "../controllers/voiceController.js";
import { captchaAlertState } from "../services/captchaAlertService.js";
import settingsRoutes from "../../features/settings/server/routes/settingsRoutes.js";
import proxyRoutes from "../../features/proxy/server/routes/proxyRoutes.js";
import shortsRoutes from "../../features/shorts/server/routes/shortsRoutes.js";
import videoExportRoutes from "../../features/video-export/server/routes/videoExportRoutes.js";
import reupRoutes from "../../features/reup/server/routes/reupRoutes.js";
import facebookViaRoutes from "../../features/facebook-pages/server/routes/facebookViaRoutes.js";
import voiceRoutes from "../voice/routes/voiceRoutes.js";

const router = express.Router();

router.get(SERVER_ROUTES.VOICES, getVoices);
router.get(SERVER_ROUTES.CAPTCHA_ALERT, (_req, res) => void res.json(captchaAlertState()));
router.use(SERVER_ROUTES.SETTINGS, settingsRoutes);
router.use(SOURCE_TEXT_PROXIES, proxyRoutes);
router.use(SERVER_ROUTES.SHORTS, shortsRoutes);
router.use(SERVER_ROUTES.VIDEO_EXPORT, videoExportRoutes);
router.use(SERVER_ROUTES.REUP, reupRoutes);
router.use(SERVER_ROUTES.FB_PAGES, facebookViaRoutes);
router.use(SERVER_ROUTES.VOICE_LIBRARY, voiceRoutes);

export default router;
