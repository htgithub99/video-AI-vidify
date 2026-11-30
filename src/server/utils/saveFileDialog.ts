import { MOTION_VIDEO_CONSTANTS } from "../../constants/studioConfig.js";
import path from "path";
import { MOTION_TEXT_SELECT_SAVE_FILE } from "../../constants/runtime/textValues.js";
import { SUNO_AUTOMATION_CONFIG } from "../../constants/sunoAutomation.js";
import { getStaticResourcePath, getPythonCommand } from "./paths.js";
import { execFileText } from "./mediaProbe.js";

export const pickMotionSaveFile = (suggestedName: string): Promise<string> => execFileText(getPythonCommand(), [getStaticResourcePath(SUNO_AUTOMATION_CONFIG.CAPCUT_ULTRA_TOOL_SCRIPT), MOTION_TEXT_SELECT_SAVE_FILE, path.basename(suggestedName), MOTION_VIDEO_CONSTANTS.EXT_MP4]);
