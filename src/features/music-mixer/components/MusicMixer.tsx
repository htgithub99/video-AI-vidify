import * as RT_MAINTENANCE from "../../../constants/runtime/maintenance.js";
import { StudioEmptyState, StudioHeader, StudioPage, StudioCanvas, StudioDisclosureButton, StudioFieldset, StudioCard, StudioInput } from "../../../components/ui/Studio.js";
import {
  SOURCE_TEMPLATE_SYMBOL_86,
  SOURCE_TEMPLATE_SYMBOL_126,
  SOURCE_TEXT_SYMBOL_56,
  SOURCE_TEXT_SYMBOL_52,
  SOURCE_TEMPLATE_SYMBOL_148,
  SOURCE_TEMPLATE_SYMBOL_149,
  SOURCE_TEMPLATE_SYMBOL_75,
  SOURCE_TEMPLATE_SYMBOL_170,
  SOURCE_TEXT_TEXT_11PX_TEXT_SLATE_400_MT_0,
  SOURCE_TEXT_FLEX_ITEMS_CENTER_GAP_2_SELF_START,
  SOURCE_TEXT_GLASS_CARD_ROUNDED_2XL_P_4_BG,
  SOURCE_TEXT_GRID_GRID_COLS_1_LG_GRID_COLS_2,
  SOURCE_TEXT_LG_COL_SPAN_2_FLEX_FLEX_COL,
  SOURCE_TEXT_GLASS_CARD_ROUNDED_2XL_SM_ROUNDED_3XL,
  SOURCE_TEXT_FLEX_ITEMS_CENTER_JUSTIFY_BETWEEN_RELATIVE_Z,
  SOURCE_TEXT_FLEX_ITEMS_CENTER_GAP_2_5_MIN,
  SOURCE_TEXT_W_6_H_6_ROUNDED_XL_BG,
  SOURCE_TEXT_TEXT_XS_FONT_BOLD_UPPERCASE_TRACKING_WIDER,
  SOURCE_TEXT_W_3_5_H_3_5_TEXT,
  SOURCE_TEXT_PX_1_5_PY_0_2_ROUNDED_3,
  SOURCE_TEXT_FLEX_ITEMS_CENTER_GAP_1_5,
  SOURCE_TEXT_W_4_H_4_SHRINK_0,
  SOURCE_TEXT_W_8_H_8_BG_TRANSPARENT_HOVER_2,
  SOURCE_TEXT_SR_ONLY,
  SOURCE_TEXT_BORDER_2_BORDER_DASHED_ROUNDED_2XL_P,
  SOURCE_TEXT_W_12_H_12_ROUNDED_2XL_BG,
  SOURCE_TEXT_W_6_H_6,
  SOURCE_TEXT_TEXT_CENTER,
  SOURCE_TEXT_TEXT_XS_FONT_BOLD_TEXT_SLATE_100,
  SOURCE_TEXT_SPACE_Y_2_PT_1_FLEX_1,
  SOURCE_TEXT_FLEX_ITEMS_CENTER_JUSTIFY_BETWEEN_TEXT_11PX,
  SOURCE_TEXT_FLEX_ITEMS_CENTER_GAP_1_5_FONT,
  SOURCE_TEXT_TEXT_PURPLE_300_FONT_BOLD,
  SOURCE_TEXT_PX_2_PY_0_5_ROUNDED_MD,
  SOURCE_TEXT_FLEX_1_MIN_H_140PX_FLEX_FLEX,
  SOURCE_TEXT_GRID_GRID_COLS_1_SM_GRID_COLS_2,
  SOURCE_TEXT_GROUP_RELATIVE_FLEX_FLEX_COL_JUSTIFY_BETWEEN,
  SOURCE_TEXT_FLEX_ITEMS_CENTER_JUSTIFY_BETWEEN_GAP_2_3,
  SOURCE_TEXT_FLEX_ITEMS_CENTER_GAP_2_5_MIN_2,
  SOURCE_TEXT_W_7_H_7_ROUNDED_XL_BG,
  SOURCE_TEXT_W_3_5_H_3_5,
  SOURCE_TEXT_TEXT_XS_FONT_BOLD_TEXT_SLATE_100_2,
  SOURCE_TEXT_W_5_H_5_BG_TRANSPARENT_HOVER,
  SOURCE_TEXT_FLEX_ITEMS_CENTER_JUSTIFY_BETWEEN_GAP_2_4,
  SOURCE_TEXT_INLINE_FLEX_ITEMS_CENTER_GAP_1_5_2,
  SOURCE_TEXT_W_1_5_H_1_5_ROUNDED_2,
  SOURCE_TEXT_TEXT_SLATE_400_TRUNCATE_TEXT_10PX_SELECT,
  SOURCE_TEXT_LG_COL_SPAN_1_FLEX_FLEX_COL,
  SOURCE_TEXT_GLASS_CARD_BG_SLATE_900_90_BORDER,
  SOURCE_TEXT_FLEX_ITEMS_CENTER_JUSTIFY_BETWEEN_BORDER_B,
  SOURCE_TEXT_W_8_H_8_ROUNDED_LG_BG,
  SOURCE_TEXT_W_FULL_H_FULL_BG_SLATE_950_3,
  SOURCE_TEXT_W_4_H_4_TEXT_AMBER_400,
  SOURCE_TEXT_PX_2_PY_0_5_ROUNDED_FULL_4,
  SOURCE_TEXT_SPACE_Y_2,
  SOURCE_TEXT_FLEX_ITEMS_CENTER_JUSTIFY_BETWEEN,
  SOURCE_TEXT_TEXT_10PX_FONT_MONO_FONT_BOLD_TEXT,
  SOURCE_TEXT_TEXT_XS_FONT_MONO_FONT_BOLD_TEXT,
  SOURCE_TEXT_GRID_GRID_COLS_5_GAP_1_5,
  SOURCE_TEXT_H_8_ROUNDED_XL_BORDER_FONT_MONO,
  SOURCE_TEXT_W_FULL_H_8_5_BG_SLATE,
  SOURCE_TEXT_SPACE_Y_2_PT_1,
  SOURCE_TEXT_TEXT_XS_FONT_MONO_FONT_BOLD_TEXT_2,
  SOURCE_TEXT_W_FULL_H_8_5_BG_SLATE_2,
  SOURCE_TEXT_TEXT_XS_FONT_MONO_FONT_BOLD_TEXT_3,
  SOURCE_TEXT_GRID_GRID_COLS_3_GAP_1_5,
  SOURCE_TEXT_H_8_ROUNDED_XL_BORDER_FONT_MONO_2,
  SOURCE_TEXT_TRUNCATE,
  SOURCE_TEXT_P_3_ROUNDED_XL_BG_SLATE_955,
  SOURCE_TEXT_FONT_BOLD_TEXT_SLATE_200,
  SOURCE_TEXT_FONT_BOLD_TEXT_PURPLE_300,
  SOURCE_TEXT_FLEX_ITEMS_CENTER_JUSTIFY_BETWEEN_BORDER_T,
  SOURCE_TEXT_FONT_BOLD_TEXT_AMBER_300,
  SOURCE_TEXT_ROUNDED_XL_BORDER_BORDER_AMBER_500_40,
  SOURCE_TEXT_W_4_H_4_TEXT_AMBER_400_2,
  SOURCE_TEXT_ROUNDED_XL_BORDER_BORDER_ROSE_500_40,
  SOURCE_TEXT_W_4_H_4_TEXT_ROSE_400_2,
  SOURCE_TEXT_FLEX_ITEMS_CENTER_GAP_2,
  SOURCE_TEXT_FLEX_1_H_11_MIN_H_44PX,
  SOURCE_TEXT_W_4_H_4_ANIMATE_SPIN_TEXT_2,
  SOURCE_TEXT_TRUNCATE_INLINE_FLEX_ITEMS_CENTER_LEADING_NONE,
  SOURCE_TEXT_INLINE_FLEX_ITEMS_CENTER_LEADING_NONE,
  SOURCE_TEXT_H_11_MIN_H_44PX_PX_4,
  SOURCE_TEXT_W_3_5_H_3_5_FILL,
  SOURCE_TEXT_GLASS_CARD_ROUNDED_2XL_SM_ROUNDED_3XL_2,
  SOURCE_TEXT_FLEX_FLEX_COL_SM_FLEX_ROW_SM_2,
  SOURCE_TEXT_TEXT_SM_FONT_BOLD_UPPERCASE_TRACKING_WIDER,
  SOURCE_TEXT_W_4_H_4_TEXT_PURPLE_400,
  SOURCE_TEXT_PX_2_PY_0_5_ROUNDED_FULL_5,
  SOURCE_TEXT_H_9_PX_4_ROUNDED_XL_FONT,
  SOURCE_TEXT_W_3_5_H_3_5_ANIMATE,
  SOURCE_TEXT_PY_16_FLEX_FLEX_COL_ITEMS_CENTER,
  SOURCE_TEXT_W_14_H_14_ROUNDED_2XL_BORDER,
  SOURCE_TEXT_SPACE_Y_1,
  SOURCE_TEXT_TEXT_SM_FONT_EXTRABOLD_TEXT_SLATE_200,
  SOURCE_TEXT_TEXT_XS_TEXT_SLATE_400_FONT_MONO_2,
  SOURCE_TEXT_GRID_GRID_COLS_1_MD_GRID_COLS,
  SOURCE_TEXT_ROUNDED_2XL_BORDER_BORDER_SLATE_800_90,
  SOURCE_TEXT_FLEX_ITEMS_CENTER_JUSTIFY_BETWEEN_GAP_2_5,
  SOURCE_TEXT_FLEX_ITEMS_CENTER_GAP_2_MIN_W,
  SOURCE_TEXT_W_7_H_7_ROUNDED_LG_BG,
  SOURCE_TEXT_TEXT_XS_FONT_BOLD_TEXT_PURPLE_300,
  SOURCE_TEXT_TEXT_10PX_FONT_MONO_TEXT_SLATE_400,
  SOURCE_TEXT_H_7_PX_2_5_ROUNDED_LG,
  SOURCE_TEXT_W_3_H_3_ANIMATE_SPIN,
  SOURCE_TEXT_W_3_H_3,
  SOURCE_TEXT_GRID_GRID_COLS_1_GAP_1_5,
  SOURCE_TEXT_FLEX_ITEMS_CENTER_JUSTIFY_BETWEEN_GAP_2_6,
  SOURCE_TEXT_W_3_H_3_TEXT_INDIGO_400,
  SOURCE_TEXT_FONT_MONO_TEXT_SLATE_400_TEXT_10PX,
  SOURCE_TEXT_FONT_MEDIUM_TEXT_SLATE_200_TRUNCATE_TEXT,
  SOURCE_TEXT_TEXT_10PX_FONT_MONO_TEXT_SLATE_500,
  SOURCE_TEXT_W_7_H_7_ROUNDED_LG_BG_2,
  SOURCE_TEXT_FONT_BOLD_TEXT_SM_TRACKING_WIDE,
  SOURCE_TEXT_TEXT_10PX_FONT_MONO_FONT_BOLD_PX,
  SOURCE_TEXT_SPACE_Y_3,
  SOURCE_TEXT_FLEX_ITEMS_CENTER_JUSTIFY_BETWEEN_GAP_3,
  SOURCE_TEXT_TEXT_SLATE_400_TEXT_XS,
  SOURCE_TEXT_FLEX_ITEMS_CENTER_GAP_1_5_PX,
  SOURCE_TEXT_W_3_5_H_3_5_TEXT_8,
  SOURCE_TEXT_W_3_5_H_3_5_TEXT_9,
  SOURCE_TEXT_MAX_H_72_OVERFLOW_Y_AUTO_SPACE,
  SOURCE_TEXT_GROUP_FLEX_ITEMS_CENTER_JUSTIFY_BETWEEN_GAP,
  SOURCE_TEXT_W_4_H_4_FLEX_ITEMS_CENTER,
  SOURCE_TEXT_W_4_H_4_TEXT_SLATE_500,
  SOURCE_TEXT_W_6_H_6_ROUNDED_MD_FLEX,
  SOURCE_TEXT_MIN_W_0_FLEX_1,
  SOURCE_TEXT_TEXT_XS_FONT_SEMIBOLD_TRUNCATE_TRANSITION_COLORS,
  SOURCE_TEXT_TEXT_10PX_FONT_MONO_TEXT_SLATE_500_2,
  SOURCE_TEXT_SHRINK_0,
  SOURCE_TEXT_INLINE_FLEX_ITEMS_CENTER_GAP_1_PX,
  SOURCE_TEXT_W_3_H_3_SHRINK_0,
  SOURCE_TEXT_TEXT_SLATE_200_FONT_BOLD,
  SOURCE_TEXT_FLEX_ITEMS_CENTER_GAP_2_SHRINK_0,
  SOURCE_TEXT_PX_3_PY_1_5_ROUNDED_LG,
  SOURCE_TEXT_PX_3_5_PY_1_5_ROUNDED,
  SOURCE_TEXT_DESC,
  SOURCE_TEMPLATE_0,
  SOURCE_TEMPLATE_SYMBOL,
  SOURCE_TEMPLATE_SYMBOL_16,
  SOURCE_TEMPLATE_SYMBOL_18,
  SOURCE_TEMPLATE_SYMBOL_19,
  SOURCE_TEMPLATE_SYMBOL_20,
  SOURCE_TEMPLATE_SYMBOL_21,
  SOURCE_TEMPLATE_SYMBOL_22,
  SOURCE_TEMPLATE_SYMBOL_23,
  SOURCE_TEMPLATE_SYMBOL_24,
  SOURCE_TEMPLATE_SYMBOL_25,
  SOURCE_TEMPLATE_SYMBOL_26,
  SOURCE_TEMPLATE_SYMBOL_27,
  SOURCE_TEMPLATE_SYMBOL_28,
  SOURCE_TEMPLATE_SYMBOL_5,
  SOURCE_TEMPLATE_SYMBOL_8,
  SOURCE_TEMPLATE_TRACKS,
  SOURCE_TEXT_0,
  SOURCE_TEXT_1,
  SOURCE_TEXT_100,
  SOURCE_TEXT_AI,
  SOURCE_TEXT_ALERT,
  SOURCE_TEXT_APPLICATION_JSON,
  SOURCE_TEXT_BUTTON,
  SOURCE_TEXT_EN,
  SOURCE_TEXT_END,
  SOURCE_TEXT_FEATURED,
  SOURCE_TEXT_FILE,
  SOURCE_TEXT_FOLDER_2,
  SOURCE_TEXT_ID,
  SOURCE_TEXT_MAX_W_LG,
  SOURCE_TEXT_MUSIC_MIXER_UPLOAD,
  SOURCE_TEXT_NAME,
  SOURCE_TEXT_NUMBER,
  SOURCE_TEXT_POST,
  SOURCE_TEXT_RANDOM,
  SOURCE_TEXT_READONLY,
  SOURCE_TEXT_READWRITE,
  SOURCE_TEXT_RESULTS,
  SOURCE_TEXT_SYMBOL,
  SOURCE_TEXT_SYMBOL_10,
  SOURCE_TEXT_SYMBOL_11,
  SOURCE_TEXT_SYMBOL_12,
  SOURCE_TEXT_SYMBOL_16,
  SOURCE_TEXT_SYMBOL_22,
  SOURCE_TEXT_SYMBOL_23,
  SOURCE_TEXT_SYMBOL_7,
  SOURCE_TEXT_TRACKS,
  SOURCE_TEXT_TRUE,
  SOURCE_TEXT_UNSTYLED,
  SOURCE_TEXT_VI,
} from "../../../constants/sourceText.js";
import { stringifyJson } from "../../../lib/jsonStringify.js";
import { ChangeEvent, DragEvent, FC, useEffect, useMemo, useRef, useState } from "react";
import _ from "lodash";
import { Download, FolderOpen, FolderPlus, Music2, Shuffle, Trash2, Sparkles, SlidersHorizontal, X, Disc3, Layers, FileArchive, AlertCircle, Square, CheckSquare } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../../../components/ui/Button";
import { Tooltip } from "../../../components/ui/Tooltip";
import { MotionPickButton } from "../../../components/studio/StudioControls.js";
import { REUP_STYLES } from "../../reup/constants/reupStyles.js";
import { Modal } from "../../../components/ui/Modal";
import { Lang } from "../../../lib/lang.js";
import { MUSIC_MIXER_TEXTS } from "../../../constants/texts";
import { cn } from "../../../lib/utils";
import { jsonUtils } from "../../../lib/json";
import ChatPlanningSettingsBlock from "../../../components/common/ChatPlanningSettingsBlock";
import { LOADING_CONFIG } from "../../../constants/loading.js";
import { PageReadyGate } from "../../../components/common/PageReadyGate.js";
import { useChatExecutionPolicy } from "../../../hooks/useChatExecutionPolicy";
import { CHAT_EXECUTION_POLICY } from "../../../constants/chatExecutionPolicy";
import { AiPlanningChatModel, AiPlanningExecutionMode, AiPlanningFallbackProvider } from "../../../types";
import { API_ROUTES } from "../../../constants";
import { MUSIC_MIXER_SERVER } from "../../../constants/musicMixer";
import { countMusicMixerSongs, deduplicateMusicMixerTracks, distributeMusicMixerTracks, getMusicMixerTrackKey } from "../services/musicMixerTracks";
import { recordWorkflowActivity } from "../../../services/workflowActivity";
import { WORKFLOW_ACTIVITY_CONFIG, WORKFLOW_ACTIVITY_EVENT } from "../../../constants/workflowActivity";
type Track = { file: File; name?: string; path: string; folder: string; folderPath?: string; sourcePath?: string; sourceUrl?: string; size?: number; durationSeconds?: number };
type SeoData = ReturnType<typeof createSeo>;
type ResultFolder = { name: string; tracks: Track[]; seo?: SeoData; seoOptions?: any[] };
const AUDIO_EXT = /\.(mp3|wav|m4a|aac|flac|ogg|opus|webm)$/i;
const MIXER_DB = MUSIC_MIXER_SERVER.DATABASE_NAME;
const getTrackFileName = (track: { file?: File; name?: string; path?: string; sourcePath?: string }): string => track?.file?.name || track?.name || _.compact(String(track?.path || track?.sourcePath || "").split(/[\\/]/)).pop() || RT_MAINTENANCE.TRACK_MP3;
const cleanTrackTitle = (name: string) => {
  const raw = String(name || "").replace(/\.[^.]+$/, "");
  const stripped = raw
    .replace(/^\d+[\s._-]*/, "")
    .replace(/\s*\(\d+\)$/, "")
    .trim();
  return stripped || raw.trim() || RT_MAINTENANCE.TRACK;
};
const numberedName = (file: File | { name?: string }, index: number, fallbackTrack?: Track) => {
  const rawName = file?.name || (fallbackTrack ? getTrackFileName(fallbackTrack) : RT_MAINTENANCE.TRACK_MP3);
  const safeStem = cleanTrackTitle(rawName).replace(new RegExp(RT_MAINTENANCE.INVALID_FILE_NAME_PATTERN, RT_MAINTENANCE.REGEXP_GLOBAL), RT_MAINTENANCE.UNDERSCORE);
  const ext = rawName.match(/\.[^.]+$/)?.[0] || "";
  return SOURCE_TEMPLATE_SYMBOL_18(SOURCE_TEMPLATE_SYMBOL_86(`${String(index + 1).padStart(2, SOURCE_TEXT_0)}`), SOURCE_TEMPLATE_SYMBOL_86(`${safeStem}`), SOURCE_TEMPLATE_SYMBOL_86(`${ext}`));
};
const getDisplayFolderName = (folderName: string, folderPath?: string) => {
  if (!folderPath) return folderName;
  const normalized = folderPath.replace(/^[A-Za-z]:[\\/]/, "");
  const parts = _.compact(normalized.split(/[\\/]/));
  if (parts.length >= 2) {
    return SOURCE_TEMPLATE_SYMBOL_19(SOURCE_TEMPLATE_SYMBOL_86(`${parts[parts.length - 2]}`), SOURCE_TEMPLATE_SYMBOL_86(`${parts[parts.length - 1]}`));
  }
  return parts[0] || folderName;
};
const selectZipDestination = async (name: string): Promise<string | null> => {
  const destinationResponse = await fetch(API_ROUTES.PIPELINE_MUSIC_MIXER_SELECT_ZIP_DESTINATION, { method: SOURCE_TEXT_POST, headers: { "Content-Type": SOURCE_TEXT_APPLICATION_JSON }, body: stringifyJson({ suggestedName: name }) });
  const destination = await destinationResponse.json();
  if (!destinationResponse.ok || !destination.success) throw new Error(destination.error || MUSIC_MIXER_SERVER.ZIP_SAVE_ERROR);
  return destination.cancelled ? null : destination.token;
};
type SourceFolder = { folderPath: string; files: Array<{ name: string; relativePath: string; sourcePath: string; url: string; size: number; type: string }> };
const tracksFromSourceFolder = (source: SourceFolder): Track[] => {
  const folder = _.compact(source.folderPath.split(/[\\/]/)).pop() || MUSIC_MIXER_SERVER.DEFAULT_FOLDER_NAME;
  return _.map(source.files, (item) => ({ file: new File([], item.name, { type: item.type }), path: SOURCE_TEMPLATE_SYMBOL(SOURCE_TEMPLATE_SYMBOL_86(`${folder}`), SOURCE_TEMPLATE_SYMBOL_86(`${item.relativePath.replaceAll(SOURCE_TEXT_SYMBOL_22, SOURCE_TEXT_SYMBOL)}`)), folder, folderPath: source.folderPath, sourcePath: item.sourcePath, sourceUrl: item.url, size: item.size }));
};
const persistTracks = (next: Track[]) => {
  const request = indexedDB.open(MIXER_DB, MUSIC_MIXER_SERVER.DATABASE_VERSION);
  request.onupgradeneeded = () => {
    if (!request.result.objectStoreNames.contains(SOURCE_TEXT_TRACKS)) request.result.createObjectStore(SOURCE_TEXT_TRACKS, { keyPath: SOURCE_TEXT_ID });
    if (!request.result.objectStoreNames.contains(SOURCE_TEXT_RESULTS)) request.result.createObjectStore(SOURCE_TEXT_RESULTS, { keyPath: SOURCE_TEXT_ID });
  };
  request.onsuccess = () => {
    const store = request.result.transaction(SOURCE_TEXT_TRACKS, SOURCE_TEXT_READWRITE).objectStore(SOURCE_TEXT_TRACKS);
    store.clear();
    next.forEach((track) => store.put({ id: getMusicMixerTrackKey(track), blob: track.file, name: track.file.name, type: track.file.type, lastModified: track.file.lastModified, path: track.path, folder: track.folder, folderPath: track.folderPath, sourcePath: track.sourcePath, sourceUrl: track.sourceUrl, size: track.size, durationSeconds: track.durationSeconds }));
  };
};
// Re-reads every folder picked from disk so the list matches the files that are there now. Dropped/uploaded tracks are kept as they are.
const rescanSourceFolders = async (current: Track[]): Promise<{ tracks: Track[]; added: number; removed: number }> => {
  const folderPaths = _.uniq(_.compact(_.map(_.filter(current, (track) => !!track.sourcePath), (track) => track.folderPath)));
  if (!folderPaths.length) return { tracks: current, added: 0, removed: 0 };
  const response = await fetch(API_ROUTES.PIPELINE_MUSIC_MIXER_RESCAN, { method: SOURCE_TEXT_POST, headers: { "Content-Type": SOURCE_TEXT_APPLICATION_JSON }, body: stringifyJson({ folderPaths }) });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.success) throw new Error(payload.error || MUSIC_MIXER_SERVER.SOURCE_READ_ERROR);
  const rescanned = deduplicateMusicMixerTracks(_.flatMap(payload.folders || [], (folder: SourceFolder) => tracksFromSourceFolder(folder)));
  const durations = new Map(_.map(current, (track) => [getMusicMixerTrackKey(track), track.durationSeconds] as const));
  const scannedPaths = new Set(folderPaths);
  const kept = _.filter(current, (track) => !track.sourcePath || !track.folderPath || !scannedPaths.has(track.folderPath));
  const fresh = _.map(rescanned, (track) => ({ ...track, durationSeconds: durations.get(getMusicMixerTrackKey(track)) ?? track.durationSeconds }));
  const before = new Set(_.map(_.filter(current, (track) => !!track.sourcePath && !!track.folderPath && scannedPaths.has(track.folderPath)), getMusicMixerTrackKey));
  const after = new Set(_.map(fresh, getMusicMixerTrackKey));
  const added = _.filter([...after], (key) => !before.has(key)).length;
  const removed = _.filter([...before], (key) => !after.has(key)).length;
  return { tracks: added || removed ? [...kept, ...fresh] : current, added, removed };
};
const checkSourceFiles = async (folders: ResultFolder[]): Promise<void> => {
  const paths = _.uniq(_.compact(_.flatMap(folders, (folder) => _.map(folder.tracks, (track) => track.sourcePath))));
  if (!paths.length) return;
  const response = await fetch(API_ROUTES.PIPELINE_MUSIC_MIXER_CHECK_FILES, { method: SOURCE_TEXT_POST, headers: { "Content-Type": SOURCE_TEXT_APPLICATION_JSON }, body: stringifyJson({ paths }) });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.success) throw new Error(payload.error || MUSIC_MIXER_SERVER.SOURCE_READ_ERROR);
  const missing: string[] = payload.missing || [];
  if (missing.length) throw new Error(MUSIC_MIXER_SERVER.ERROR_FILES_MISSING(missing.length, _.map(missing, (filePath) => _.compact(filePath.split(/[\\/]/)).pop() || filePath)));
};
const trackTimeline = (folder: ResultFolder): string[] => {
  let elapsed = 0;
  return _.map(folder.tracks, (track) => {
    const minutes = Math.floor(elapsed / 60);
    const seconds = Math.floor(elapsed % 60);
    const stamp = SOURCE_TEMPLATE_SYMBOL_8(SOURCE_TEMPLATE_SYMBOL_86(`${_.padStart(_.toString(minutes), 2, SOURCE_TEXT_0)}`), SOURCE_TEMPLATE_SYMBOL_86(`${_.padStart(_.toString(seconds), 2, SOURCE_TEXT_0)}`));
    elapsed += track.durationSeconds || 0;
    return SOURCE_TEMPLATE_SYMBOL_126(`${stamp}`, `${cleanTrackTitle(getTrackFileName(track))}`);
  });
};
const createSeo = (folder: ResultFolder) => {
  const title = SOURCE_TEMPLATE_SYMBOL_20(SOURCE_TEMPLATE_SYMBOL_86(`${folder.name}`), SOURCE_TEMPLATE_SYMBOL_86(`${MUSIC_MIXER_SERVER.DEFAULT_SEO_TITLE_SUFFIX}`));
  const tracks = trackTimeline(folder);
  return {
    title,
    description: SOURCE_TEMPLATE_TRACKS(SOURCE_TEMPLATE_SYMBOL_86(`${MUSIC_MIXER_SERVER.DEFAULT_SEO_DESCRIPTION_PREFIX}`), SOURCE_TEMPLATE_SYMBOL_86(`${folder.tracks.length}`), SOURCE_TEMPLATE_SYMBOL_86(`${MUSIC_MIXER_SERVER.DEFAULT_SEO_DESCRIPTION_SUFFIX}`)),
    tags: MUSIC_MIXER_SERVER.DEFAULT_SEO_TAGS,
    chapters: _.map(tracks, (name, index) => ({ position: index + 1, label: name })),
    tracks,
  };
};
const ensureTrackFile = async (track: Track, sourceTracks: Track[] = []): Promise<File> => {
  const fileName = getTrackFileName(track);
  if (track.file?.size > 0) return track.file;
  if (!track.sourcePath && !track.sourceUrl) {
    const key = getMusicMixerTrackKey(track);
    const matched = _.find(sourceTracks, (candidate) => getMusicMixerTrackKey(candidate) === key && candidate.file?.size > 0);
    if (matched) return matched.file;
    return track.file;
  }
  const response = track.sourcePath ? await fetch(API_ROUTES.PIPELINE_MUSIC_MIXER_SOURCE_FILE, { method: SOURCE_TEXT_POST, headers: { "Content-Type": SOURCE_TEXT_APPLICATION_JSON }, body: stringifyJson({ sourcePath: track.sourcePath }) }) : await fetch(track.sourceUrl!);
  if (!response.ok) throw new Error(MUSIC_MIXER_SERVER.SOURCE_READ_ERROR);
  const blob = await response.blob();
  if (!blob.size) throw new Error(MUSIC_MIXER_SERVER.ERROR_EMPTY_TRACK(fileName));
  return new File([blob], fileName, { type: blob.type || track.file?.type || "" });
};
const formatList = (val: unknown, sep: string = SOURCE_TEXT_SYMBOL_10): string => {
  if (_.isArray(val)) return _.join(_.compact(val), sep);
  return _.isString(val) ? val : "";
};
const formatSeoText = (folder: ResultFolder) => {
  const orderedTracks = _.map(folder.tracks, (track) => cleanTrackTitle(getTrackFileName(track)));
  const timeline = trackTimeline(folder);
  const options = !_.isEmpty(folder.seoOptions) ? folder.seoOptions : [{ title: folder.seo?.title || "", description: folder.seo?.description || "", hashtags: [], tags: [], seoScore: SOURCE_TEXT_AI }];
  return SOURCE_TEMPLATE_SYMBOL_149(
    `${MUSIC_MIXER_SERVER.SEO_FILE_HEADER}`,
    `${MUSIC_MIXER_SERVER.SEO_PLAYLIST_URL_LABEL}`,
    `${_.map(options, (option, index) => SOURCE_TEMPLATE_SYMBOL_21(SOURCE_TEMPLATE_SYMBOL_86(`${MUSIC_MIXER_SERVER.SEO_SAMPLE_PREFIX}`), SOURCE_TEMPLATE_SYMBOL_86(`${index + 1}`), SOURCE_TEMPLATE_SYMBOL_86(`${MUSIC_MIXER_SERVER.SEO_SCORE_LABEL}`), SOURCE_TEMPLATE_SYMBOL_86(`${option?.seoScore || SOURCE_TEXT_AI}`), SOURCE_TEMPLATE_SYMBOL_86(`${MUSIC_MIXER_SERVER.SEO_TITLE_LABEL}`), SOURCE_TEMPLATE_SYMBOL_86(`${option?.title || ""}`), SOURCE_TEMPLATE_SYMBOL_86(`${MUSIC_MIXER_SERVER.SEO_DESCRIPTION_LABEL}`), SOURCE_TEMPLATE_SYMBOL_86(`${option?.description || ""}`), SOURCE_TEMPLATE_SYMBOL_86(`${timeline.join(SOURCE_TEXT_SYMBOL_56)}`), SOURCE_TEMPLATE_SYMBOL_86(`${MUSIC_MIXER_SERVER.SEO_ORDER_LABEL}`), SOURCE_TEMPLATE_SYMBOL_86(`${orderedTracks.join(MUSIC_MIXER_SERVER.SEO_TRACK_SEPARATOR)}`), SOURCE_TEMPLATE_SYMBOL_86(`${MUSIC_MIXER_SERVER.SEO_HASHTAGS_LABEL}`), SOURCE_TEMPLATE_SYMBOL_86(`${formatList(option?.hashtags, SOURCE_TEXT_SYMBOL_52)}`), SOURCE_TEMPLATE_SYMBOL_86(`${MUSIC_MIXER_SERVER.SEO_TAGS_LABEL}`), SOURCE_TEMPLATE_SYMBOL_86(`${formatList(option?.tags, SOURCE_TEXT_SYMBOL_10)}`))).join(SOURCE_TEMPLATE_SYMBOL_148(`${MUSIC_MIXER_SERVER.SEO_DIVIDER}`))}`,
  );
};
const stageTrackForZipBuild = async (token: string, track: Track, sourceTracks: Track[]): Promise<string> => {
  const file = await ensureTrackFile(track, sourceTracks);
  if (!file?.size) throw new Error(MUSIC_MIXER_SERVER.ERROR_EMPTY_TRACK(getTrackFileName(track)));
  const response = await fetch(API_ROUTES.PIPELINE_MUSIC_MIXER_STAGE_ZIP_FILE, { method: SOURCE_TEXT_POST, headers: { "Content-Type": MUSIC_MIXER_SERVER.HEADER_CONTENT_TYPE_OCTET_STREAM, [MUSIC_MIXER_SERVER.HEADER_ZIP_TOKEN]: token, [MUSIC_MIXER_SERVER.HEADER_FILE_NAME]: encodeURIComponent(getTrackFileName(track)) }, body: file });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.success || !payload.sourcePath) {
    throw new Error(payload.error || MUSIC_MIXER_SERVER.SOURCE_READ_ERROR);
  }
  return String(payload.sourcePath);
};
const resolveFoldersWithSourcePaths = async (token: string, resultFolders: ResultFolder[], sourceTracks: Track[]): Promise<ResultFolder[]> => {
  const stagedByKey = new Map<string, string>();
  const resolvedFolders: ResultFolder[] = [];
  for (const folder of resultFolders) {
    const resolvedTracks: Track[] = [];
    for (const track of folder.tracks) {
      if (track.sourcePath) {
        resolvedTracks.push(track);
        continue;
      }
      const key = getMusicMixerTrackKey(track);
      let stagedPath = stagedByKey.get(key);
      if (!stagedPath) {
        stagedPath = await stageTrackForZipBuild(token, track, sourceTracks);
        stagedByKey.set(key, stagedPath);
      }
      resolvedTracks.push({ ...track, sourcePath: stagedPath });
    }
    resolvedFolders.push({ ...folder, tracks: resolvedTracks });
  }
  return resolvedFolders;
};
const buildZipDirectly = async (token: string, resultFolders: ResultFolder[]) => {
  const payload = {
    token,
    folders: _.map(resultFolders, (folder) => {
      const seo = folder.seo || createSeo(folder);
      return {
        name: folder.name,
        files: _.map(folder.tracks, (track, index) => ({ sourcePath: track.sourcePath, zipPath: SOURCE_TEMPLATE_SYMBOL(SOURCE_TEMPLATE_SYMBOL_86(`${folder.name}`), SOURCE_TEMPLATE_SYMBOL_86(`${numberedName(track.file, index, track)}`)) })),
        texts: [
          { zipPath: SOURCE_TEMPLATE_SYMBOL(SOURCE_TEMPLATE_SYMBOL_86(`${folder.name}`), SOURCE_TEMPLATE_SYMBOL_86(`${MUSIC_MIXER_SERVER.SEO_JSON_FILENAME}`)), content: stringifyJson({ ...seo, options: folder.seoOptions || [] }, null, 2) },
          { zipPath: SOURCE_TEMPLATE_SYMBOL(SOURCE_TEMPLATE_SYMBOL_86(`${folder.name}`), SOURCE_TEMPLATE_SYMBOL_86(`${MUSIC_MIXER_SERVER.SEO_TXT_FILENAME}`)), content: formatSeoText(folder) },
        ],
      };
    }),
  };
  const response = await fetch(API_ROUTES.PIPELINE_MUSIC_MIXER_BUILD_ZIP, { method: SOURCE_TEXT_POST, headers: { "Content-Type": SOURCE_TEXT_APPLICATION_JSON }, body: stringifyJson(payload) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.success) throw new Error(result.error || MUSIC_MIXER_SERVER.ZIP_SAVE_ERROR);
};
const buildSingleFolderZipDirectly = async (token: string, folder: ResultFolder) => {
  const seo = folder.seo || createSeo(folder);
  const payload = {
    token,
    folders: [
      {
        name: folder.name,
        files: _.map(folder.tracks, (track, index) => ({ sourcePath: track.sourcePath, zipPath: numberedName(track.file, index, track) })),
        texts: [
          { zipPath: MUSIC_MIXER_SERVER.SEO_JSON_FILENAME, content: stringifyJson({ ...seo, options: folder.seoOptions || [] }, null, 2) },
          { zipPath: MUSIC_MIXER_SERVER.SEO_TXT_FILENAME, content: formatSeoText(folder) },
        ],
      },
    ],
  };
  const response = await fetch(API_ROUTES.PIPELINE_MUSIC_MIXER_BUILD_ZIP, { method: SOURCE_TEXT_POST, headers: { "Content-Type": SOURCE_TEXT_APPLICATION_JSON }, body: stringifyJson(payload) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.success) throw new Error(result.error || MUSIC_MIXER_SERVER.ZIP_SAVE_ERROR);
};
const readEntries = (reader: any): Promise<any[]> => new Promise((resolve, reject) => reader.readEntries(resolve, reject));
const readFile = (entry: any): Promise<File> => new Promise((resolve, reject) => entry.file(resolve, reject));
const walkEntry = async (entry: any): Promise<Track[]> => {
  if (entry.isFile) {
    const file = await readFile(entry);
    const path = String(entry.fullPath || file.name).replace(/^\//, "");
    const parts = _.compact(path.split(SOURCE_TEXT_SYMBOL));
    const folder = parts.length > 2 ? parts[parts.length - 2] : parts[0] || SOURCE_TEXT_FOLDER_2;
    return AUDIO_EXT.test(file.name) ? [{ file, name: file.name, path, folder, size: file.size }] : [];
  }
  if (!entry.isDirectory) return [];
  const reader = entry.createReader();
  const children: any[] = [];
  let reading = true;
  while (reading) {
    const page = await readEntries(reader);
    if (!page.length) {
      reading = false;
      continue;
    }
    children.push(...page);
  }
  return (await Promise.all(_.map(children, walkEntry))).flat();
};
const PRESET_SONGS_PER_RESULT = [5, 10, 15, 20, 25];
const PRESET_RESULT_COUNTS = [2, 3, 5, 8, 10];
const MusicMixer: FC<{ currentLang: Lang }> = ({ currentLang }) => {
  const vi = currentLang === SOURCE_TEXT_VI;
  const text = MUSIC_MIXER_TEXTS[vi ? SOURCE_TEXT_VI : SOURCE_TEXT_EN];
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [songsPerResult, setSongsPerResult] = useState(10);
  const [resultCount, setResultCount] = useState(3);
  const [results, setResults] = useState<ResultFolder[]>([]);
  const [busy, setBusy] = useState(false);
  const [isSelectingFolder, setIsSelectingFolder] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadingFolder, setDownloadingFolder] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [error, setError] = useState("");
  const [seoProvider, setSeoProvider] = useState<AiPlanningFallbackProvider>(AiPlanningFallbackProvider.GeminiChat);
  const [seoModel, setSeoModel] = useState<AiPlanningChatModel>(AiPlanningChatModel.GeminiFlash);
  const [seoExecutionMode, setSeoExecutionMode] = useState<AiPlanningExecutionMode>(AiPlanningExecutionMode.RoomOnly);
  const [seoChromeHeadless, setSeoChromeHeadless] = useState(false);
  const { policy: chatPolicy, blockProps: chatPolicyProps } = useChatExecutionPolicy(CHAT_EXECUTION_POLICY.SCREENS.MUSIC_MIXER);
  const [trackOrder, setTrackOrder] = useState<"random" | "featured" | "name">(SOURCE_TEXT_FEATURED);
  const [isAiConfigOpen, setIsAiConfigOpen] = useState(false);
  const [pendingFolders, setPendingFolders] = useState<Array<{ folderPath: string; files: Array<{ name: string; relativePath: string; sourcePath: string; url: string; size: number; type: string }> }>>([]);
  const [selectedPendingFolders, setSelectedPendingFolders] = useState<string[]>([]);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [dbHydrated, setDbHydrated] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const projectIdRef = useRef<string | null>(null);
  const folderProjectIdsRef = useRef<string[]>([]);
  useEffect(() => {
    let active = true;
    try {
      const saved = jsonUtils.getItem<Record<string, any>>(MUSIC_MIXER_SERVER.SETTINGS_STORAGE_KEY, {});
      if (Number.isFinite(saved.songsPerResult) && saved.songsPerResult > 0) setSongsPerResult(saved.songsPerResult);
      if (Number.isFinite(saved.resultCount) && saved.resultCount > 0) setResultCount(saved.resultCount);
      if (_.includes([SOURCE_TEXT_RANDOM, SOURCE_TEXT_FEATURED, SOURCE_TEXT_NAME], saved.trackOrder)) setTrackOrder(saved.trackOrder);
      if (saved.seoProvider) setSeoProvider(saved.seoProvider);
      if (saved.seoModel) setSeoModel(saved.seoModel);
      if (saved.seoExecutionMode) setSeoExecutionMode(saved.seoExecutionMode);
      if (typeof saved.seoChromeHeadless === "boolean") setSeoChromeHeadless(saved.seoChromeHeadless);
    } catch {
    } finally {
      setSettingsLoaded(true);
    }
    const idbFallbackTimer = setTimeout(() => {
      if (active) setDbHydrated(true);
    }, LOADING_CONFIG.IDB_OPEN_TIMEOUT_MS);
    try {
      const request = indexedDB.open(MIXER_DB, MUSIC_MIXER_SERVER.DATABASE_VERSION);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(SOURCE_TEXT_TRACKS)) request.result.createObjectStore(SOURCE_TEXT_TRACKS, { keyPath: SOURCE_TEXT_ID });
        if (!request.result.objectStoreNames.contains(SOURCE_TEXT_RESULTS)) request.result.createObjectStore(SOURCE_TEXT_RESULTS, { keyPath: SOURCE_TEXT_ID });
      };
      request.onblocked = () => {
        clearTimeout(idbFallbackTimer);
        if (active) setDbHydrated(true);
      };
      request.onerror = () => {
        clearTimeout(idbFallbackTimer);
        if (active) setDbHydrated(true);
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          try {
            db.close();
          } catch {}
        };
        const tracksPromise = new Promise<Track[]>((resolve) => {
          const get = db.transaction(SOURCE_TEXT_TRACKS, SOURCE_TEXT_READONLY).objectStore(SOURCE_TEXT_TRACKS).getAll();
          get.onerror = () => resolve([]);
          get.onsuccess = () => {
            const restored: Track[] = deduplicateMusicMixerTracks(_.map(get.result, (item: any) => ({ file: new File([item.blob], item.name, { type: item.type, lastModified: item.lastModified }), name: item.name, path: item.path, folder: item.folder, folderPath: item.folderPath, sourcePath: item.sourcePath, sourceUrl: item.sourceUrl, size: item.size, durationSeconds: item.durationSeconds })));
            resolve(restored);
          };
        });
        const resultsPromise = new Promise<ResultFolder[]>((resolve) => {
          const savedResults = db.transaction(SOURCE_TEXT_RESULTS, SOURCE_TEXT_READONLY).objectStore(SOURCE_TEXT_RESULTS).get(MUSIC_MIXER_SERVER.RESULTS_STORE_KEY);
          savedResults.onerror = () => resolve([]);
          savedResults.onsuccess = () => {
            if (!Array.isArray(savedResults.result?.value)) {
              resolve([]);
              return;
            }
            resolve(
              _.map(savedResults.result.value, (folder: any) => ({
                ...folder,
                tracks: _.map(folder.tracks || [], (item: any) => {
                  const name = getTrackFileName(item);
                  const blobPart = item.file instanceof Blob ? [item.file] : [];
                  return { ...item, name, file: new File(blobPart, name, { type: item.file?.type || item.type || "", lastModified: item.file?.lastModified ?? item.lastModified ?? 0 }) };
                }),
              })),
            );
          };
        });
        void Promise.all([tracksPromise, resultsPromise]).then(([finalTracks, finalResults]) => {
          clearTimeout(idbFallbackTimer);
          if (!active) return;
          setTracks(finalTracks);
          if (finalResults.length > 0) setResults(finalResults);
          setDbHydrated(true);
          if (finalTracks.length > 0) {
            void rescanSourceFolders(finalTracks)
              .then((rescan) => {
                if (!active || (!rescan.added && !rescan.removed)) return;
                setTracks(rescan.tracks);
                persistTracks(rescan.tracks);
                toast.info(text.RESCAN_CHANGED(rescan.added, rescan.removed), { id: MUSIC_MIXER_SERVER.RESCAN_TOAST_ID });
              })
              .catch(() => undefined);
          }
        });
      };
    } catch {
      clearTimeout(idbFallbackTimer);
      setDbHydrated(true);
    }
    return () => {
      active = false;
      clearTimeout(idbFallbackTimer);
    };
  }, []);
  useEffect(() => {
    if (!settingsLoaded) return;
    jsonUtils.setItem(MUSIC_MIXER_SERVER.SETTINGS_STORAGE_KEY, { songsPerResult, resultCount, trackOrder, seoProvider, seoModel, seoExecutionMode, seoChromeHeadless });
  }, [settingsLoaded, songsPerResult, resultCount, trackOrder, seoProvider, seoModel, seoExecutionMode, seoChromeHeadless]);
  useEffect(() => {
    if (!results.length) return;
    const serializedResults = _.map(results, (folder) => ({
      ...folder,
      tracks: _.map(folder.tracks, (track) => {
        const name = getTrackFileName(track);
        return { ...track, name, size: track.size ?? track.file?.size ?? 0, file: new File([], name, { type: track.file?.type || "", lastModified: track.file?.lastModified ?? 0 }) };
      }),
    }));
    const request = indexedDB.open(MIXER_DB, MUSIC_MIXER_SERVER.DATABASE_VERSION);
    request.onsuccess = () => request.result.transaction(SOURCE_TEXT_RESULTS, SOURCE_TEXT_READWRITE).objectStore(SOURCE_TEXT_RESULTS).put({ id: MUSIC_MIXER_SERVER.RESULTS_STORE_KEY, value: serializedResults });
  }, [results]);
  useEffect(() => {
    if (!tracks.length || !results.length) return;
    const currentKeys = new Set(tracks.map(getMusicMixerTrackKey));
    const resultKeys = _.map(
      _.flatMap(results, (folder) => folder.tracks),
      getMusicMixerTrackKey,
    );
    const hasRepeatedTrack = results.some((folder) => new Set(folder.tracks.map(getMusicMixerTrackKey)).size !== folder.tracks.length);
    if (hasRepeatedTrack || _.some(resultKeys, (key) => !currentKeys.has(key))) {
      setResults([]);
      const request = indexedDB.open(MIXER_DB, MUSIC_MIXER_SERVER.DATABASE_VERSION);
      request.onsuccess = () => request.result.transaction(SOURCE_TEXT_RESULTS, SOURCE_TEXT_READWRITE).objectStore(SOURCE_TEXT_RESULTS).delete(MUSIC_MIXER_SERVER.RESULTS_STORE_KEY);
    }
  }, [tracks, results]);
  const groupKeyOf = useMemo(() => {
    const own = (track: Track) => track.folderPath || track.folder;
    const parentOf = (key: string) => key.replace(/[\\/][^\\/]+[\\/]?$/, "");
    const parents = _.countBy(_.uniq(_.map(tracks, own)), parentOf);
    return (track: Track) => {
      const key = own(track);
      const parent = parentOf(key);
      return parent && parent !== key && parents[parent] > 1 && /[\\/]/.test(parent) ? parent : key;
    };
  }, [tracks]);
  const groups = useMemo(() => {
    const grouped = _.groupBy(tracks, groupKeyOf);
    return _.map(_.uniq(_.map(tracks, groupKeyOf)), (key) => [key, grouped[key]] as const);
  }, [tracks, groupKeyOf]);
  const addTracks = (incoming: Track[]) => {
    if (_.isEmpty(incoming)) {
      toast.info(text.EMPTY_SOURCE_HINT);
      return;
    }
    setTracks((current) => {
      const uniqueCurrent = deduplicateMusicMixerTracks(current);
      const known = new Set(uniqueCurrent.map(getMusicMixerTrackKey));
      const newItems = deduplicateMusicMixerTracks(incoming).filter((track) => !known.has(getMusicMixerTrackKey(track)));
      if (newItems.length > 0) {
        toast.success(SOURCE_TEMPLATE_SYMBOL_22(SOURCE_TEMPLATE_SYMBOL_86(`${text.TOTAL_LOADED}`), SOURCE_TEMPLATE_SYMBOL_86(`${newItems.length}`), SOURCE_TEMPLATE_SYMBOL_86(`${text.TRACK_UNIT}`)), { id: SOURCE_TEXT_MUSIC_MIXER_UPLOAD });
      }
      const next = [...uniqueCurrent, ...newItems];
      const request = indexedDB.open(MIXER_DB, MUSIC_MIXER_SERVER.DATABASE_VERSION);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(SOURCE_TEXT_TRACKS)) request.result.createObjectStore(SOURCE_TEXT_TRACKS, { keyPath: SOURCE_TEXT_ID });
        if (!request.result.objectStoreNames.contains(SOURCE_TEXT_RESULTS)) request.result.createObjectStore(SOURCE_TEXT_RESULTS, { keyPath: SOURCE_TEXT_ID });
      };
      request.onsuccess = () => {
        const transaction = request.result.transaction(SOURCE_TEXT_TRACKS, SOURCE_TEXT_READWRITE);
        const store = transaction.objectStore(SOURCE_TEXT_TRACKS);
        store.clear();
        next.forEach((track) => store.put({ id: getMusicMixerTrackKey(track), blob: track.file, name: track.file.name, type: track.file.type, lastModified: track.file.lastModified, path: track.path, folder: track.folder, folderPath: track.folderPath, sourcePath: track.sourcePath, sourceUrl: track.sourceUrl, size: track.size, durationSeconds: track.durationSeconds }));
      };
      return next;
    });
    setResults([]);
    setError("");
  };
  const chooseFolder = async () => {
    setIsSelectingFolder(true);
    try {
      const response = await fetch(API_ROUTES.PIPELINE_MUSIC_MIXER_SELECT_SOURCE, { method: SOURCE_TEXT_POST });
      const selection = await response.json();
      if (!selection.success) return;
      if (!selection.folders || selection.folders.length === 0) {
        toast.info(text.NO_AUDIO_FILES_FOUND);
        return;
      }
      setPendingFolders(selection.folders || []);
      setSelectedPendingFolders((selection.folders || []).map((source: { folderPath: string }) => source.folderPath));
    } catch {
      setError(text.DROP_ERROR);
    } finally {
      setIsSelectingFolder(false);
    }
  };
  const confirmPendingFolders = () => {
    const collected: Track[] = _.flatMap(
      _.filter(pendingFolders, (source) => _.includes(selectedPendingFolders, source.folderPath)),
      tracksFromSourceFolder,
    );
    addTracks(collected);
    setPendingFolders([]);
    setSelectedPendingFolders([]);
  };
  const handleRemoveFolder = (folderName: string) => {
    setTracks((current) => {
      const next = _.filter(current, (track) => groupKeyOf(track) !== folderName);
      const request = indexedDB.open(MIXER_DB, MUSIC_MIXER_SERVER.DATABASE_VERSION);
      request.onsuccess = () => {
        const store = request.result.transaction(SOURCE_TEXT_TRACKS, SOURCE_TEXT_READWRITE).objectStore(SOURCE_TEXT_TRACKS);
        store.clear();
        next.forEach((track) => store.put({ id: getMusicMixerTrackKey(track), blob: track.file, name: track.file.name, type: track.file.type, lastModified: track.file.lastModified, path: track.path, folder: track.folder, folderPath: track.folderPath, sourcePath: track.sourcePath, sourceUrl: track.sourceUrl, size: track.size, durationSeconds: track.durationSeconds }));
      };
      return next;
    });
    setResults([]);
    const resultDb = indexedDB.open(MIXER_DB, MUSIC_MIXER_SERVER.DATABASE_VERSION);
    resultDb.onsuccess = () => resultDb.result.transaction(SOURCE_TEXT_RESULTS, SOURCE_TEXT_READWRITE).objectStore(SOURCE_TEXT_RESULTS).clear();
  };
  const handleClearAll = () => {
    setTracks([]);
    const request = indexedDB.open(MIXER_DB, MUSIC_MIXER_SERVER.DATABASE_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(SOURCE_TEXT_TRACKS)) request.result.createObjectStore(SOURCE_TEXT_TRACKS, { keyPath: SOURCE_TEXT_ID });
      if (!request.result.objectStoreNames.contains(SOURCE_TEXT_RESULTS)) request.result.createObjectStore(SOURCE_TEXT_RESULTS, { keyPath: SOURCE_TEXT_ID });
    };
    request.onsuccess = () => request.result.transaction(SOURCE_TEXT_TRACKS, SOURCE_TEXT_READWRITE).objectStore(SOURCE_TEXT_TRACKS).clear();
    setResults([]);
    const resultDb = indexedDB.open(MIXER_DB, MUSIC_MIXER_SERVER.DATABASE_VERSION);
    resultDb.onsuccess = () => resultDb.result.transaction(SOURCE_TEXT_RESULTS, SOURCE_TEXT_READWRITE).objectStore(SOURCE_TEXT_RESULTS).clear();
    setError("");
  };
  const onFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const files = _.filter([...(event.target.files || [])], (file) => AUDIO_EXT.test(file.name));
    addTracks(
      _.map(files, (file) => {
        const path = file.webkitRelativePath || file.name;
        return { file, path, folder: path.split(/[\\/]/)[0] };
      }),
    );
    event.target.value = "";
  };
  const onDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragOver(true);
  };
  const onDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragOver(false);
  };
  const onDrop = async (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragOver(false);
    setBusy(true);
    try {
      const entries = _.compact(_.map([...event.dataTransfer.items], (item) => (item as any).webkitGetAsEntry?.()));
      const found = entries.length
        ? (await Promise.all(_.map(entries, walkEntry))).flat()
        : _.map(
            _.filter([...event.dataTransfer.files], (file) => AUDIO_EXT.test(file.name)),
            (file) => ({ file, path: file.name, folder: SOURCE_TEXT_FOLDER_2 }),
          );
      addTracks(found);
    } catch {
      setError(text.DROP_ERROR);
      toast.error(text.DROP_ERROR);
    } finally {
      setBusy(false);
    }
  };
  const generate = async () => {
    if (abortRef.current) return;
    let currentTracks = tracks;
    try {
      const rescan = await rescanSourceFolders(tracks);
      if (rescan.added || rescan.removed) {
        currentTracks = rescan.tracks;
        setTracks(rescan.tracks);
        persistTracks(rescan.tracks);
        toast.info(text.RESCAN_CHANGED(rescan.added, rescan.removed), { id: MUSIC_MIXER_SERVER.RESCAN_TOAST_ID });
      }
    } catch (rescanError: any) {
      setError(rescanError?.message || text.DROP_ERROR);
      return;
    }
    const uniqueTracks = deduplicateMusicMixerTracks(currentTracks);
    if (abortRef.current || !uniqueTracks.length || songsPerResult < 1 || resultCount < 1) {
      return;
    }
    if (songsPerResult > countMusicMixerSongs(uniqueTracks)) {
      setError(text.INSUFFICIENT);
      return;
    }
    setBusy(true);
    const abortController = new AbortController();
    abortRef.current = abortController;
    const useAi = trackOrder === SOURCE_TEXT_FEATURED;
    projectIdRef.current = useAi ? SOURCE_TEMPLATE_SYMBOL_75(`${MUSIC_MIXER_SERVER.ANALYZE_RUN_PREFIX}`, `${crypto.randomUUID()}`) : null;
    recordWorkflowActivity(WORKFLOW_ACTIVITY_CONFIG.AREAS.mixer, WORKFLOW_ACTIVITY_EVENT.musicMixerStart, tracks.length, MUSIC_MIXER_SERVER.LOG_MIX_START(resultCount, songsPerResult));
    try {
      const source = trackOrder === SOURCE_TEXT_NAME ? _.clone(uniqueTracks).sort((a, b) => a.file.name.localeCompare(b.file.name)) : _.shuffle(uniqueTracks);
      const folders: ResultFolder[] = distributeMusicMixerTracks(source, songsPerResult, resultCount).map((folderTracks, index) => ({ name: SOURCE_TEMPLATE_SYMBOL_75(`${MUSIC_MIXER_SERVER.EMPTY_MIX_NAME_PREFIX}`, `${String(index + 1).padStart(2, SOURCE_TEXT_0)}`), tracks: folderTracks }));
      folderProjectIdsRef.current = !useAi ? [] : _.map(folders, (folder) => SOURCE_TEMPLATE_SYMBOL_5(SOURCE_TEMPLATE_SYMBOL_86(`${projectIdRef.current}`), SOURCE_TEMPLATE_SYMBOL_86(`${folder.name}`)));
      const foldersWithSeo: ResultFolder[] = [];
      const maxConcurrentFolders = MUSIC_MIXER_SERVER.MAX_CONCURRENT_FOLDERS;
      for (let batchStart = 0; batchStart < folders.length; batchStart += maxConcurrentFolders) {
        const batch = _.slice(folders, batchStart, batchStart + maxConcurrentFolders);
        const batchResults = await Promise.all(
          _.map(batch, async (folder) => {
            if (!useAi || !_.every(folder.tracks, (track) => track.sourcePath)) return { ...folder, seo: createSeo(folder), seoOptions: [] };
            const folderProjectId = SOURCE_TEMPLATE_SYMBOL_5(SOURCE_TEMPLATE_SYMBOL_86(`${projectIdRef.current}`), SOURCE_TEMPLATE_SYMBOL_86(`${folder.name}`));
            const response = await fetch(API_ROUTES.PIPELINE_MUSIC_MIXER_RANK, {
              method: SOURCE_TEXT_POST,
              signal: abortController.signal,
              headers: { "Content-Type": SOURCE_TEXT_APPLICATION_JSON },
              body: stringifyJson({ ...chatPolicy, projectId: folderProjectId, tracks: _.map(folder.tracks, (track) => ({ sourcePath: track.sourcePath, title: track.file.name })), model: seoModel, provider: seoProvider, executionMode: seoExecutionMode, chromeHeadless: seoChromeHeadless }),
            });
            const ranking = await response.json();
            if (!response.ok || !ranking.success) throw new Error(ranking.error || text.RANK_ERROR);
            const scores = new Map<number, { score: number; durationSeconds?: number }>(ranking.scores.map((item: { index: number; score: number; durationSeconds?: number }) => [item.index - 1, item]));
            const orderedTracks = _.map(
              _.orderBy(
                _.map(folder.tracks, (track, index) => ({ track: { ...track, durationSeconds: scores.get(index)?.durationSeconds || track.durationSeconds }, score: scores.get(index)?.score ?? 0 })),
                [(item) => item.score],
                [SOURCE_TEXT_DESC],
              ),
              (item) => item.track,
            );
            const seoResponse = await fetch(API_ROUTES.PIPELINE_MUSIC_MIXER_SEO, {
              method: SOURCE_TEXT_POST,
              signal: abortController.signal,
              headers: { "Content-Type": SOURCE_TEXT_APPLICATION_JSON },
              body: stringifyJson({ ...chatPolicy, titles: _.map(orderedTracks, (track) => cleanTrackTitle(track.file.name)), roomId: ranking.roomId, aiExecution: { provider: seoProvider, model: seoModel, chromeHeadless: seoChromeHeadless } }),
            });
            const seoPayload = await seoResponse.json();
            if (!seoResponse.ok || !seoPayload.success) throw new Error(seoPayload.error || text.RANK_ERROR);
            return { ...folder, tracks: orderedTracks, seo: createSeo({ ...folder, tracks: orderedTracks }), seoOptions: seoPayload.playlistSeoOptions || [] };
          }),
        );
        foldersWithSeo.push(...batchResults);
      }
      setResults(foldersWithSeo);
      recordWorkflowActivity(WORKFLOW_ACTIVITY_CONFIG.AREAS.mixer, WORKFLOW_ACTIVITY_EVENT.musicMixerDone, folders.length, MUSIC_MIXER_SERVER.LOG_MIX_DONE);
      setError("");
      toast.success(SOURCE_TEMPLATE_SYMBOL_23(SOURCE_TEMPLATE_SYMBOL_86(`${text.RESULTS_TITLE}`), SOURCE_TEMPLATE_SYMBOL_86(`${folders.length}`), SOURCE_TEMPLATE_SYMBOL_86(`${text.FOLDER_UNIT}`)));
    } catch (err: any) {
      if (abortController.signal.aborted) {
        recordWorkflowActivity(WORKFLOW_ACTIVITY_CONFIG.AREAS.mixer, WORKFLOW_ACTIVITY_EVENT.musicMixerStop);
        return;
      }
      const message = err?.message || text.DROP_ERROR;
      setError(message);
      toast.error(message);
      recordWorkflowActivity(WORKFLOW_ACTIVITY_CONFIG.AREAS.mixer, WORKFLOW_ACTIVITY_EVENT.musicMixerFail, undefined, message);
    } finally {
      const finishedProjectId = projectIdRef.current;
      const finishedFolderProjectIds = [...folderProjectIdsRef.current];
      if (finishedProjectId || finishedFolderProjectIds.length) {
        await fetch(API_ROUTES.PIPELINE_MUSIC_MIXER_CANCEL, { method: SOURCE_TEXT_POST, headers: { "Content-Type": SOURCE_TEXT_APPLICATION_JSON }, body: stringifyJson({ projectIds: finishedFolderProjectIds, projectId: finishedProjectId, provider: seoProvider }) }).catch(() => undefined);
      }
      projectIdRef.current = null;
      folderProjectIdsRef.current = [];
      abortRef.current = null;
      setBusy(false);
    }
  };
  const stopGenerate = () => {
    const controller = abortRef.current;
    if (!controller) return;
    controller.abort();
  };
  const downloadAll = async () => {
    if (_.isEmpty(results)) return;
    recordWorkflowActivity(WORKFLOW_ACTIVITY_CONFIG.AREAS.mixer, WORKFLOW_ACTIVITY_EVENT.musicMixerDownloadStart, results.length);
    setIsDownloading(true);
    setDownloadingFolder(MUSIC_MIXER_SERVER.ALL_DOWNLOAD_TARGET);
    setError("");
    try {
      const destinationToken = await selectZipDestination(SOURCE_TEMPLATE_SYMBOL_170(`${MUSIC_MIXER_SERVER.DEFAULT_ZIP_NAME_PREFIX}`, `${Date.now()}`, `${MUSIC_MIXER_SERVER.ZIP_EXTENSION}`));
      if (!destinationToken) return;
      await checkSourceFiles(results);
      const resolvedFolders = await resolveFoldersWithSourcePaths(destinationToken, results, tracks);
      await buildZipDirectly(destinationToken, resolvedFolders);
      recordWorkflowActivity(WORKFLOW_ACTIVITY_CONFIG.AREAS.mixer, WORKFLOW_ACTIVITY_EVENT.musicMixerDownloadDone, results.length);
      toast.success(text.ZIP_SUCCESS);
    } catch (error: any) {
      setError(text.ZIP_ERROR);
      recordWorkflowActivity(WORKFLOW_ACTIVITY_CONFIG.AREAS.mixer, WORKFLOW_ACTIVITY_EVENT.musicMixerDownloadFail, undefined, error?.message || text.ZIP_ERROR);
      toast.error(SOURCE_TEMPLATE_SYMBOL_126(`${text.ZIP_ERROR}`, `${error?.message || ""}`).trim());
    } finally {
      setIsDownloading(false);
      setDownloadingFolder(null);
    }
  };
  const downloadFolder = async (folder: ResultFolder) => {
    recordWorkflowActivity(WORKFLOW_ACTIVITY_CONFIG.AREAS.mixer, WORKFLOW_ACTIVITY_EVENT.musicMixerDownloadStart, 1, folder.name);
    setIsDownloading(true);
    setDownloadingFolder(folder.name);
    try {
      const destinationToken = await selectZipDestination(SOURCE_TEMPLATE_SYMBOL_75(`${folder.name}`, `${MUSIC_MIXER_SERVER.ZIP_EXTENSION}`));
      if (!destinationToken) return;
      await checkSourceFiles([folder]);
      const [resolvedFolder] = await resolveFoldersWithSourcePaths(destinationToken, [folder], tracks);
      await buildSingleFolderZipDirectly(destinationToken, resolvedFolder);
      recordWorkflowActivity(WORKFLOW_ACTIVITY_CONFIG.AREAS.mixer, WORKFLOW_ACTIVITY_EVENT.musicMixerDownloadDone, 1, folder.name);
      toast.success(SOURCE_TEMPLATE_SYMBOL_24(SOURCE_TEMPLATE_SYMBOL_86(`${text.ZIP_SUCCESS}`), SOURCE_TEMPLATE_SYMBOL_86(`${folder.name}`)));
    } catch (error: any) {
      setError(text.ZIP_ERROR);
      recordWorkflowActivity(WORKFLOW_ACTIVITY_CONFIG.AREAS.mixer, WORKFLOW_ACTIVITY_EVENT.musicMixerDownloadFail, undefined, SOURCE_TEMPLATE_SYMBOL_16(SOURCE_TEMPLATE_SYMBOL_86(`${folder.name}`), SOURCE_TEMPLATE_SYMBOL_86(`${error?.message || text.ZIP_ERROR}`)));
      toast.error(SOURCE_TEMPLATE_SYMBOL_126(`${text.ZIP_ERROR}`, `${error?.message || ""}`).trim());
    } finally {
      setIsDownloading(false);
      setDownloadingFolder(null);
    }
  };
  const isInsufficient = songsPerResult > tracks.length && tracks.length > 0;
  const isFormValid = tracks.length > 0 && songsPerResult >= 1 && resultCount >= 1 && !isInsufficient;
  const isBusy = busy || isDownloading;
  return (
    <PageReadyGate pageId="music-mixer" ready={settingsLoaded && dbHydrated}>
      <StudioPage aria-busy={isBusy}>
      <StudioCanvas>
        <StudioHeader
          icon={Shuffle}
          title={<>{text.HEADER_TITLE}</>}
          badge={<>{text.HEADER_BADGE}</>}
          actions={
            <div className={cn(SOURCE_TEXT_FLEX_ITEMS_CENTER_GAP_2_SELF_START)}>
              <Tooltip content={text.AI_CONFIG_TOOLTIP} align={SOURCE_TEXT_END}>
                <StudioDisclosureButton type={SOURCE_TEXT_BUTTON} onClick={() => setIsAiConfigOpen(!isAiConfigOpen)} disabled={isBusy} expanded={isAiConfigOpen} label={<>{text.AI_CONFIG_TITLE}</>} />
              </Tooltip>
            </div>
          }
        />
        {isAiConfigOpen && (
          <StudioFieldset disabled={isBusy} className={cn(SOURCE_TEXT_GLASS_CARD_ROUNDED_2XL_P_4_BG)}>
            <ChatPlanningSettingsBlock {...chatPolicyProps} provider={seoProvider} model={seoModel} executionMode={seoExecutionMode} chromeHeadless={seoChromeHeadless} onProviderChange={setSeoProvider} onModelChange={setSeoModel} onExecutionModeChange={setSeoExecutionMode} onChromeHeadlessChange={setSeoChromeHeadless} currentLang={currentLang} />
          </StudioFieldset>
        )}
        <div className={cn(SOURCE_TEXT_GRID_GRID_COLS_1_LG_GRID_COLS_2)}>
          <div className={cn(SOURCE_TEXT_LG_COL_SPAN_2_FLEX_FLEX_COL)}>
            <StudioCard className={cn(SOURCE_TEXT_GLASS_CARD_ROUNDED_2XL_SM_ROUNDED_3XL)}>
              <div className={cn(SOURCE_TEXT_FLEX_ITEMS_CENTER_JUSTIFY_BETWEEN_RELATIVE_Z)}>
                <div className={cn(SOURCE_TEXT_FLEX_ITEMS_CENTER_GAP_2_5_MIN)}>
                  <span className={cn(SOURCE_TEXT_W_6_H_6_ROUNDED_XL_BG)}>{text.STEP_01}</span>
                  <h3 className={cn(SOURCE_TEXT_TEXT_XS_FONT_BOLD_UPPERCASE_TRACKING_WIDER)}>
                    <FolderOpen className={cn(SOURCE_TEXT_W_3_5_H_3_5_TEXT)} />
                    <span>{text.SOURCE_TITLE}</span>
                    <span className={cn(SOURCE_TEXT_PX_1_5_PY_0_2_ROUNDED_3)}>{text.SOURCE_BADGE}</span>
                  </h3>
                </div>
                <div className={cn(SOURCE_TEXT_FLEX_ITEMS_CENTER_GAP_1_5)}>
                  <MotionPickButton label={isSelectingFolder ? text.SELECTING_FOLDER : text.PICK_FOLDER_BTN} icon={FolderPlus} loading={isSelectingFolder} disabled={isBusy} onClick={chooseFolder} className={REUP_STYLES.LINK_BUTTON} />
                  {tracks.length > 0 && (
                    <Tooltip content={text.CLEAR_ALL_BTN} align={SOURCE_TEXT_END}>
                      <Button variant={SOURCE_TEXT_UNSTYLED} type={SOURCE_TEXT_BUTTON} onClick={handleClearAll} disabled={isBusy} className={cn(SOURCE_TEXT_W_8_H_8_BG_TRANSPARENT_HOVER_2)}>
                        <Trash2 className={SOURCE_TEXT_W_4_H_4_SHRINK_0} />
                      </Button>
                    </Tooltip>
                  )}
                  <StudioInput ref={fileInputRef} className={cn(SOURCE_TEXT_SR_ONLY)} type={SOURCE_TEXT_FILE} {...{ webkitdirectory: SOURCE_TEXT_TRUE, directory: SOURCE_TEXT_TRUE, multiple: true }} onChange={onFiles} />
                </div>
              </div>
              <div onDragOver={onDragOver} onDragLeave={onDragLeave} onDrop={onDrop} onClick={chooseFolder} className={cn(SOURCE_TEXT_BORDER_2_BORDER_DASHED_ROUNDED_2XL_P, { "border-purple-400 bg-purple-500/15 ring-2 ring-purple-500/30 scale-[1.01]": isDragOver, "border-slate-800/80 hover:border-purple-500/50 bg-slate-900/50 hover:bg-slate-900/80": !isDragOver })}>
                <div className={cn(SOURCE_TEXT_W_12_H_12_ROUNDED_2XL_BG)}>
                  <FolderPlus className={cn(SOURCE_TEXT_W_6_H_6)} />
                </div>
                <div className={cn(SOURCE_TEXT_TEXT_CENTER)}>
                  <p className={cn(SOURCE_TEXT_TEXT_XS_FONT_BOLD_TEXT_SLATE_100)}>{text.SOURCE_DROP_TITLE}</p>
                  <p className={cn(SOURCE_TEXT_TEXT_11PX_TEXT_SLATE_400_MT_0)}>{text.SOURCE_DROP_HINT}</p>
                </div>
              </div>
              <div className={cn(SOURCE_TEXT_SPACE_Y_2_PT_1_FLEX_1)}>
                <div className={cn(SOURCE_TEXT_FLEX_ITEMS_CENTER_JUSTIFY_BETWEEN_TEXT_11PX)}>
                  <span className={cn(SOURCE_TEXT_FLEX_ITEMS_CENTER_GAP_1_5_FONT)}>
                    <Layers className={cn(SOURCE_TEXT_W_3_5_H_3_5_TEXT)} />
                    <span>
                      {text.TOTAL_LOADED}
                      {SOURCE_TEXT_SYMBOL_7}
                      <strong className={SOURCE_TEXT_TEXT_PURPLE_300_FONT_BOLD}>{tracks.length}</strong> {text.TRACK_UNIT}
                    </span>
                  </span>
                  <span className={cn(SOURCE_TEXT_PX_2_PY_0_5_ROUNDED_MD)}>
                    {groups.length} {text.FOLDER_UNIT}
                  </span>
                </div>
                {_.isEmpty(groups) ? (
                  <div className={cn(SOURCE_TEXT_FLEX_1_MIN_H_140PX_FLEX_FLEX)}>{text.EMPTY_SOURCE_HINT}</div>
                ) : (
                  <div className={cn(SOURCE_TEXT_GRID_GRID_COLS_1_SM_GRID_COLS_2)}>
                    {_.map(groups, ([name, items]) => {
                      const merged = name !== (items[0]?.folderPath || items[0]?.folder);
                      const folderPath = merged ? name : items[0]?.folderPath || name;
                      const displayTitle = merged ? _.last(_.compact(name.split(/[\\/]/))) || name : getDisplayFolderName(items[0]?.folder || name, folderPath);
                      return (
                        <div key={name} className={cn(SOURCE_TEXT_GROUP_RELATIVE_FLEX_FLEX_COL_JUSTIFY_BETWEEN)}>
                          <div className={cn(SOURCE_TEXT_FLEX_ITEMS_CENTER_JUSTIFY_BETWEEN_GAP_2_3)}>
                            <div className={cn(SOURCE_TEXT_FLEX_ITEMS_CENTER_GAP_2_5_MIN_2)}>
                              <div className={cn(SOURCE_TEXT_W_7_H_7_ROUNDED_XL_BG)}>
                                <FolderOpen className={cn(SOURCE_TEXT_W_3_5_H_3_5)} />
                              </div>
                              <span className={cn(SOURCE_TEXT_TEXT_XS_FONT_BOLD_TEXT_SLATE_100_2)} title={displayTitle}>
                                {displayTitle}
                              </span>
                            </div>
                            <Tooltip content={text.CLEAR_FOLDER_TOOLTIP} align={SOURCE_TEXT_END}>
                              <Button
                                variant={SOURCE_TEXT_UNSTYLED}
                                type={SOURCE_TEXT_BUTTON}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRemoveFolder(name);
                                }}
                                disabled={isBusy}
                                className={cn(SOURCE_TEXT_W_5_H_5_BG_TRANSPARENT_HOVER)}
                              >
                                <X className={cn(SOURCE_TEXT_W_3_5_H_3_5)} />
                              </Button>
                            </Tooltip>
                          </div>
                          <div className={cn(SOURCE_TEXT_FLEX_ITEMS_CENTER_JUSTIFY_BETWEEN_GAP_2_4)}>
                            <span className={cn(SOURCE_TEXT_INLINE_FLEX_ITEMS_CENTER_GAP_1_5_2)}>
                              <span className={SOURCE_TEXT_W_1_5_H_1_5_ROUNDED_2}></span>
                              {items.length} {text.TRACK_UNIT}
                            </span>
                            {folderPath && (
                              <span className={cn(SOURCE_TEXT_TEXT_SLATE_400_TRUNCATE_TEXT_10PX_SELECT)} title={folderPath}>
                                {folderPath}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </StudioCard>
          </div>
          <div className={cn(SOURCE_TEXT_LG_COL_SPAN_1_FLEX_FLEX_COL)}>
            <StudioCard className={cn(SOURCE_TEXT_GLASS_CARD_BG_SLATE_900_90_BORDER)}>
              <div className={cn(SOURCE_TEXT_FLEX_ITEMS_CENTER_JUSTIFY_BETWEEN_BORDER_B)}>
                <div className={cn(SOURCE_TEXT_FLEX_ITEMS_CENTER_GAP_2_5_MIN)}>
                  <div className={cn(SOURCE_TEXT_W_8_H_8_ROUNDED_LG_BG)}>
                    <div className={cn(SOURCE_TEXT_W_FULL_H_FULL_BG_SLATE_950_3)}>
                      <SlidersHorizontal className={cn(SOURCE_TEXT_W_4_H_4_TEXT_AMBER_400)} />
                    </div>
                  </div>
                  <div>
                    <h2 className={cn(SOURCE_TEXT_TEXT_XS_FONT_BOLD_UPPERCASE_TRACKING_WIDER)}>{text.CONFIG_TITLE}</h2>
                  </div>
                </div>
                <span className={cn(SOURCE_TEXT_PX_2_PY_0_5_ROUNDED_FULL_4)}>{text.CONFIG_BADGE}</span>
              </div>
              <div className={cn(SOURCE_TEXT_SPACE_Y_2)}>
                <div className={cn(SOURCE_TEXT_FLEX_ITEMS_CENTER_JUSTIFY_BETWEEN)}>
                  <label className={cn(SOURCE_TEXT_TEXT_10PX_FONT_MONO_FONT_BOLD_TEXT)}>{text.SONGS_PER_RESULT_LABEL}</label>
                  <span className={cn(SOURCE_TEXT_TEXT_XS_FONT_MONO_FONT_BOLD_TEXT)}>
                    {songsPerResult} {text.TRACK_UNIT}
                  </span>
                </div>
                <div className={cn(SOURCE_TEXT_GRID_GRID_COLS_5_GAP_1_5)}>
                  {_.map(PRESET_SONGS_PER_RESULT, (count) => {
                    const isSelected = _.isEqual(songsPerResult, count);
                    return (
                      <Button
                        variant={SOURCE_TEXT_UNSTYLED}
                        key={count}
                        type={SOURCE_TEXT_BUTTON}
                        onClick={() => {
                          setSongsPerResult(count);
                          setResults([]);
                        }}
                        disabled={isBusy}
                        className={cn(SOURCE_TEXT_H_8_ROUNDED_XL_BORDER_FONT_MONO, { "bg-gradient-to-r from-purple-600 to-pink-600 border-purple-400 text-white shadow-purple-600/30 shadow-md": isSelected, "bg-slate-955/90 border-slate-800 text-slate-300 hover:text-white hover:border-purple-500/40 hover:bg-slate-900": !isSelected })}
                      >
                        <span>{count}</span>
                      </Button>
                    );
                  })}
                </div>
                <StudioInput
                  type={SOURCE_TEXT_NUMBER}
                  min={SOURCE_TEXT_1}
                  max={Math.max(1, tracks.length)}
                  value={songsPerResult}
                  onChange={(event) => {
                    setSongsPerResult(Math.max(1, Number(event.target.value)));
                    setResults([]);
                  }}
                  disabled={isBusy}
                  className={cn(SOURCE_TEXT_W_FULL_H_8_5_BG_SLATE)}
                />
              </div>
              <div className={cn(SOURCE_TEXT_SPACE_Y_2_PT_1)}>
                <div className={cn(SOURCE_TEXT_FLEX_ITEMS_CENTER_JUSTIFY_BETWEEN)}>
                  <label className={cn(SOURCE_TEXT_TEXT_10PX_FONT_MONO_FONT_BOLD_TEXT)}>{text.RESULT_COUNT_LABEL}</label>
                  <span className={cn(SOURCE_TEXT_TEXT_XS_FONT_MONO_FONT_BOLD_TEXT_2)}>
                    {resultCount} {text.FOLDER_UNIT}
                  </span>
                </div>
                <div className={cn(SOURCE_TEXT_GRID_GRID_COLS_5_GAP_1_5)}>
                  {_.map(PRESET_RESULT_COUNTS, (count) => {
                    const isSelected = _.isEqual(resultCount, count);
                    return (
                      <Button
                        variant={SOURCE_TEXT_UNSTYLED}
                        key={count}
                        type={SOURCE_TEXT_BUTTON}
                        onClick={() => {
                          setResultCount(count);
                          setResults([]);
                        }}
                        disabled={isBusy}
                        className={cn(SOURCE_TEXT_H_8_ROUNDED_XL_BORDER_FONT_MONO, { "bg-gradient-to-r from-amber-600 to-rose-600 border-amber-400 text-white shadow-amber-600/30 shadow-md": isSelected, "bg-slate-955/90 border-slate-800 text-slate-300 hover:text-white hover:border-amber-500/40 hover:bg-slate-900": !isSelected })}
                      >
                        <span>{count}</span>
                      </Button>
                    );
                  })}
                </div>
                <StudioInput
                  type={SOURCE_TEXT_NUMBER}
                  min={SOURCE_TEXT_1}
                  max={SOURCE_TEXT_100}
                  value={resultCount}
                  onChange={(event) => {
                    setResultCount(Math.max(1, Number(event.target.value)));
                    setResults([]);
                  }}
                  disabled={isBusy}
                  className={cn(SOURCE_TEXT_W_FULL_H_8_5_BG_SLATE_2)}
                />
              </div>
              <div className={cn(SOURCE_TEXT_SPACE_Y_2_PT_1)}>
                <div className={cn(SOURCE_TEXT_FLEX_ITEMS_CENTER_JUSTIFY_BETWEEN)}>
                  <label className={cn(SOURCE_TEXT_TEXT_10PX_FONT_MONO_FONT_BOLD_TEXT)}>{text.TRACK_ORDER_LABEL}</label>
                  <span className={cn(SOURCE_TEXT_TEXT_XS_FONT_MONO_FONT_BOLD_TEXT_3)}>{trackOrder === SOURCE_TEXT_RANDOM ? text.TRACK_ORDER_RANDOM : trackOrder === SOURCE_TEXT_FEATURED ? text.TRACK_ORDER_FEATURED : text.TRACK_ORDER_NAME}</span>
                </div>
                <div className={cn(SOURCE_TEXT_GRID_GRID_COLS_3_GAP_1_5)}>
                  {_.map(
                    [
                      { id: SOURCE_TEXT_RANDOM, label: text.TRACK_ORDER_RANDOM },
                      { id: SOURCE_TEXT_FEATURED, label: text.TRACK_ORDER_FEATURED },
                      { id: SOURCE_TEXT_NAME, label: text.TRACK_ORDER_NAME },
                    ] as const,
                    (item) => {
                      const isSelected = trackOrder === item.id;
                      return (
                        <Button
                          variant={SOURCE_TEXT_UNSTYLED}
                          key={item.id}
                          type={SOURCE_TEXT_BUTTON}
                          onClick={() => {
                            setTrackOrder(item.id);
                            setResults([]);
                          }}
                          disabled={isBusy}
                          className={cn(SOURCE_TEXT_H_8_ROUNDED_XL_BORDER_FONT_MONO_2, { "bg-gradient-to-r from-indigo-600 to-purple-600 border-indigo-400 text-white shadow-indigo-600/30 shadow-md": isSelected, "bg-slate-955/90 border-slate-800 text-slate-300 hover:text-white hover:border-indigo-500/40 hover:bg-slate-900": !isSelected })}
                        >
                          <span className={SOURCE_TEXT_TRUNCATE}>{item.label}</span>
                        </Button>
                      );
                    },
                  )}
                </div>
              </div>
              <div className={cn(SOURCE_TEXT_P_3_ROUNDED_XL_BG_SLATE_955)}>
                <div className={cn(SOURCE_TEXT_FLEX_ITEMS_CENTER_JUSTIFY_BETWEEN)}>
                  <span>
                    {text.SUMMARY_TOTAL_SOURCE}
                    {SOURCE_TEXT_SYMBOL_16}
                  </span>
                  <span className={cn(SOURCE_TEXT_FONT_BOLD_TEXT_SLATE_200)}>
                    {tracks.length} {text.TRACK_UNIT}
                  </span>
                </div>
                <div className={cn(SOURCE_TEXT_FLEX_ITEMS_CENTER_JUSTIFY_BETWEEN)}>
                  <span>
                    {text.SUMMARY_SOURCE_FOLDERS}
                    {SOURCE_TEXT_SYMBOL_16}
                  </span>
                  <span className={cn(SOURCE_TEXT_FONT_BOLD_TEXT_SLATE_200)}>
                    {groups.length} {text.FOLDER_UNIT}
                  </span>
                </div>
                <div className={cn(SOURCE_TEXT_FLEX_ITEMS_CENTER_JUSTIFY_BETWEEN)}>
                  <span>
                    {text.SUMMARY_PER_FOLDER}
                    {SOURCE_TEXT_SYMBOL_16}
                  </span>
                  <span className={cn(SOURCE_TEXT_FONT_BOLD_TEXT_PURPLE_300)}>
                    {songsPerResult} {text.TRACK_UNIT}
                  </span>
                </div>
                <div className={cn(SOURCE_TEXT_FLEX_ITEMS_CENTER_JUSTIFY_BETWEEN_BORDER_T)}>
                  <span>
                    {text.SUMMARY_TOTAL_OUTPUT}
                    {SOURCE_TEXT_SYMBOL_16}
                  </span>
                  <span className={cn(SOURCE_TEXT_FONT_BOLD_TEXT_AMBER_300)}>
                    {songsPerResult * resultCount} {text.TRACK_UNIT}
                  </span>
                </div>
              </div>
              {isInsufficient && (
                <div role={SOURCE_TEXT_ALERT} className={cn(SOURCE_TEXT_ROUNDED_XL_BORDER_BORDER_AMBER_500_40)}>
                  <AlertCircle className={cn(SOURCE_TEXT_W_4_H_4_TEXT_AMBER_400_2)} />
                  <span>{text.INSUFFICIENT_WARNING}</span>
                </div>
              )}
              {error && (
                <div role={SOURCE_TEXT_ALERT} className={cn(SOURCE_TEXT_ROUNDED_XL_BORDER_BORDER_ROSE_500_40)}>
                  <AlertCircle className={cn(SOURCE_TEXT_W_4_H_4_TEXT_ROSE_400_2)} />
                  <span>{error}</span>
                </div>
              )}
              <div className={cn(SOURCE_TEXT_SPACE_Y_2_PT_1)}>
                <div className={cn(SOURCE_TEXT_FLEX_ITEMS_CENTER_GAP_2)}>
                  <Button
                    variant={SOURCE_TEXT_UNSTYLED}
                    type={SOURCE_TEXT_BUTTON}
                    onClick={generate}
                    disabled={!isFormValid || busy}
                    className={cn(SOURCE_TEXT_FLEX_1_H_11_MIN_H_44PX, {
                      "bg-gradient-to-r from-purple-600 via-pink-600 to-indigo-600 border-purple-400/50 text-white cursor-wait animate-pulse": busy,
                      "bg-gradient-to-r from-rose-600 via-purple-600 to-indigo-600 hover:from-rose-500 hover:via-purple-500 hover:to-indigo-500 border-rose-400/40 shadow-rose-600/25 active:scale-[0.98] text-white cursor-pointer": !busy && isFormValid,
                      "bg-slate-800/80 border-slate-700 text-slate-500 cursor-not-allowed shadow-none": !busy && !isFormValid,
                    })}
                  >
                    {busy ? (
                      <>
                        <Sparkles className={cn(SOURCE_TEXT_W_4_H_4_ANIMATE_SPIN_TEXT_2)} />
                        <span className={cn(SOURCE_TEXT_TRUNCATE_INLINE_FLEX_ITEMS_CENTER_LEADING_NONE)}>{text.GENERATING_BTN}</span>
                      </>
                    ) : (
                      <>
                        <Shuffle className={cn(SOURCE_TEXT_W_4_H_4_SHRINK_0)} />
                        <span className={cn(SOURCE_TEXT_INLINE_FLEX_ITEMS_CENTER_LEADING_NONE)}>{text.GENERATE_BTN}</span>
                      </>
                    )}
                  </Button>
                  {busy && (
                    <Button variant={SOURCE_TEXT_UNSTYLED} type={SOURCE_TEXT_BUTTON} onClick={stopGenerate} className={cn(SOURCE_TEXT_H_11_MIN_H_44PX_PX_4)}>
                      <Square className={cn(SOURCE_TEXT_W_3_5_H_3_5_FILL)} />
                      <span>{text.STOP_BTN}</span>
                    </Button>
                  )}
                </div>
              </div>
            </StudioCard>
          </div>
        </div>
        <StudioCard className={cn(SOURCE_TEXT_GLASS_CARD_ROUNDED_2XL_SM_ROUNDED_3XL_2, _.isEmpty(results) && "flex-1 flex flex-col")}>
          <div className={cn(SOURCE_TEXT_FLEX_FLEX_COL_SM_FLEX_ROW_SM_2)}>
            <div className={cn(SOURCE_TEXT_FLEX_ITEMS_CENTER_GAP_2_5_MIN)}>
              <span className={cn(SOURCE_TEXT_W_6_H_6_ROUNDED_XL_BG)}>{text.STEP_03}</span>
              <div>
                <h3 className={cn(SOURCE_TEXT_TEXT_SM_FONT_BOLD_UPPERCASE_TRACKING_WIDER)}>
                  {busy ? <Sparkles className={cn(SOURCE_TEXT_W_4_H_4_TEXT_PURPLE_400, "animate-spin")} /> : <Disc3 className={cn(SOURCE_TEXT_W_4_H_4_TEXT_PURPLE_400)} />}
                  <span>{text.RESULTS_TITLE}</span>
                  <span className={cn(SOURCE_TEXT_PX_2_PY_0_5_ROUNDED_FULL_5)}>
                    {busy
                      ? SOURCE_TEMPLATE_SYMBOL_25(SOURCE_TEMPLATE_SYMBOL_86(`${resultCount}`), SOURCE_TEMPLATE_SYMBOL_86(`${text.FOLDER_UNIT}`), SOURCE_TEMPLATE_SYMBOL_86(`${songsPerResult}`), SOURCE_TEMPLATE_SYMBOL_86(`${text.TRACK_UNIT}`), SOURCE_TEMPLATE_SYMBOL_86(`${text.FOLDER_UNIT}`))
                      : results.length > 0
                        ? SOURCE_TEMPLATE_SYMBOL_25(SOURCE_TEMPLATE_SYMBOL_86(`${results.length}`), SOURCE_TEMPLATE_SYMBOL_86(`${text.FOLDER_UNIT}`), SOURCE_TEMPLATE_SYMBOL_86(`${songsPerResult}`), SOURCE_TEMPLATE_SYMBOL_86(`${text.TRACK_UNIT}`), SOURCE_TEMPLATE_SYMBOL_86(`${text.FOLDER_UNIT}`))
                        : SOURCE_TEMPLATE_0(SOURCE_TEMPLATE_SYMBOL_86(`${text.FOLDER_UNIT}`))}
                  </span>
                </h3>
              </div>
            </div>
            {!busy && results.length > 0 && (
              <Button variant={SOURCE_TEXT_UNSTYLED} type={SOURCE_TEXT_BUTTON} onClick={downloadAll} disabled={isBusy} className={cn(SOURCE_TEXT_H_9_PX_4_ROUNDED_XL_FONT)}>
                {isDownloading ? (
                  <>
                    <Sparkles className={cn(SOURCE_TEXT_W_3_5_H_3_5_ANIMATE)} />
                    <span>{text.DOWNLOADING_ZIP}</span>
                  </>
                ) : (
                  <>
                    <FileArchive className={cn(SOURCE_TEXT_W_3_5_H_3_5)} />
                    <span>{text.DOWNLOAD_ALL_ZIP}</span>
                  </>
                )}
              </Button>
            )}
          </div>
          {busy ? (
            <div className={cn(SOURCE_TEXT_PY_16_FLEX_FLEX_COL_ITEMS_CENTER)}>
              <div className={cn(SOURCE_TEXT_W_14_H_14_ROUNDED_2XL_BORDER)}>
                <Sparkles className="h-7 w-7 animate-spin text-amber-500" />
              </div>
              <div className={cn(SOURCE_TEXT_SPACE_Y_1)}>
                <p className={cn(SOURCE_TEXT_TEXT_SM_FONT_EXTRABOLD_TEXT_SLATE_200)}>{text.GENERATING_BTN}</p>
                <p className={cn(SOURCE_TEXT_TEXT_XS_TEXT_SLATE_400_FONT_MONO_2)}>{SOURCE_TEMPLATE_SYMBOL_26(SOURCE_TEMPLATE_SYMBOL_86(`${resultCount}`), SOURCE_TEMPLATE_SYMBOL_86(`${text.FOLDER_UNIT}`), SOURCE_TEMPLATE_SYMBOL_86(`${songsPerResult}`), SOURCE_TEMPLATE_SYMBOL_86(`${text.TRACK_UNIT}`), SOURCE_TEMPLATE_SYMBOL_86(`${text.FOLDER_UNIT}`))}</p>
              </div>
            </div>
          ) : _.isEmpty(results) ? (
            <StudioEmptyState icon={Music2} title={text.RESULTS_EMPTY_TITLE} />
          ) : (
            <div className={cn(SOURCE_TEXT_GRID_GRID_COLS_1_MD_GRID_COLS)}>
              {_.map(results, (folder) => (
                <StudioCard key={folder.name} className={cn(SOURCE_TEXT_ROUNDED_2XL_BORDER_BORDER_SLATE_800_90)}>
                  <div className={cn(SOURCE_TEXT_FLEX_ITEMS_CENTER_JUSTIFY_BETWEEN_GAP_2_5)}>
                    <div className={cn(SOURCE_TEXT_FLEX_ITEMS_CENTER_GAP_2_MIN_W)}>
                      <div className={cn(SOURCE_TEXT_W_7_H_7_ROUNDED_LG_BG)}>
                        <Disc3 className={cn(SOURCE_TEXT_W_3_5_H_3_5)} />
                      </div>
                      <span className={cn(SOURCE_TEXT_TEXT_XS_FONT_BOLD_TEXT_PURPLE_300)}>{folder.name}</span>
                      <span className={cn(SOURCE_TEXT_TEXT_10PX_FONT_MONO_TEXT_SLATE_400)}>
                        {folder.tracks.length} {text.TRACK_UNIT}
                      </span>
                    </div>
                    <Button variant={SOURCE_TEXT_UNSTYLED} type={SOURCE_TEXT_BUTTON} onClick={() => downloadFolder(folder)} disabled={busy || (isDownloading && downloadingFolder !== folder.name)} className={cn(SOURCE_TEXT_H_7_PX_2_5_ROUNDED_LG)}>
                      {downloadingFolder === folder.name ? <Sparkles className={cn(SOURCE_TEXT_W_3_H_3_ANIMATE_SPIN)} /> : <Download className={cn(SOURCE_TEXT_W_3_H_3)} />}
                      <span>{downloadingFolder === folder.name ? text.DOWNLOADING_ZIP : text.DOWNLOAD_FOLDER_ZIP}</span>
                    </Button>
                  </div>
                  <div className={cn(SOURCE_TEXT_GRID_GRID_COLS_1_GAP_1_5)}>
                    {_.map(folder.tracks, (track, index) => (
                      <div key={SOURCE_TEMPLATE_SYMBOL_27(SOURCE_TEMPLATE_SYMBOL_86(`${folder.name}`), SOURCE_TEMPLATE_SYMBOL_86(`${track.path}`), SOURCE_TEMPLATE_SYMBOL_86(`${index}`))} className={cn(SOURCE_TEXT_FLEX_ITEMS_CENTER_JUSTIFY_BETWEEN_GAP_2_6)}>
                        <div className={cn(SOURCE_TEXT_FLEX_ITEMS_CENTER_GAP_2_MIN_W)}>
                          <Music2 className={cn(SOURCE_TEXT_W_3_H_3_TEXT_INDIGO_400)} />
                          <span className={cn(SOURCE_TEXT_FONT_MONO_TEXT_SLATE_400_TEXT_10PX)}>
                            {String(index + 1).padStart(2, SOURCE_TEXT_0)}
                            {SOURCE_TEXT_SYMBOL_23}
                          </span>
                          <span className={cn(SOURCE_TEXT_FONT_MEDIUM_TEXT_SLATE_200_TRUNCATE_TEXT)}>{cleanTrackTitle(getTrackFileName(track))}</span>
                        </div>
                        <span className={cn(SOURCE_TEXT_TEXT_10PX_FONT_MONO_TEXT_SLATE_500)}>{track.folder}</span>
                      </div>
                    ))}
                  </div>
                </StudioCard>
              ))}
            </div>
          )}
        </StudioCard>
      </StudioCanvas>
      <Modal
        isOpen={pendingFolders.length > 0}
        onClose={() => {
          setPendingFolders([]);
          setSelectedPendingFolders([]);
        }}
        title={
          <div className={cn(SOURCE_TEXT_FLEX_ITEMS_CENTER_GAP_2, "min-w-0 flex-1 overflow-hidden")}>
            <div className={cn(SOURCE_TEXT_W_7_H_7_ROUNDED_LG_BG_2)}>
              <FolderPlus className={cn(SOURCE_TEXT_W_3_5_H_3_5)} />
            </div>
            <span className={cn(SOURCE_TEXT_FONT_BOLD_TEXT_SM_TRACKING_WIDE, "truncate")}>{text.PENDING_FOLDERS_TITLE}</span>
            {pendingFolders.length > 0 && <span className={cn(SOURCE_TEXT_TEXT_10PX_FONT_MONO_FONT_BOLD_PX, "shrink-0")}>{pendingFolders.length}</span>}
          </div>
        }
        maxWidth={SOURCE_TEXT_MAX_W_LG}
        footer={
          <div className="flex w-full items-center justify-between gap-3 min-w-0">
            <div className={cn(SOURCE_TEXT_TEXT_SLATE_400_TEXT_XS, "truncate min-w-0")}>
              <span>
                {text.PENDING_FOLDERS_SELECTED}
                {SOURCE_TEXT_SYMBOL_7}
              </span>
              <strong className={cn(SOURCE_TEXT_TEXT_PURPLE_300_FONT_BOLD)}>
                {selectedPendingFolders.length}
                {SOURCE_TEXT_SYMBOL}
                {pendingFolders.length}
              </strong>
              <span>
                {SOURCE_TEXT_SYMBOL_52}
                {text.PENDING_FOLDERS_FOUND}
                {SOURCE_TEXT_SYMBOL_11}
              </span>
              <strong className={cn(SOURCE_TEXT_TEXT_SLATE_200_FONT_BOLD)}>
                {_.reduce(
                  _.filter(pendingFolders, (f) => _.includes(selectedPendingFolders, f.folderPath)),
                  (sum, f) => sum + f.files.length,
                  0,
                )}
              </strong>
              <span>
                {SOURCE_TEXT_SYMBOL_52}
                {text.PENDING_FOLDERS_TOTAL_TRACKS}
                {SOURCE_TEXT_SYMBOL_12}
              </span>
            </div>
            <div className={cn(SOURCE_TEXT_FLEX_ITEMS_CENTER_GAP_2_SHRINK_0)}>
              <Button
                variant={SOURCE_TEXT_UNSTYLED}
                type={SOURCE_TEXT_BUTTON}
                onClick={() => {
                  setPendingFolders([]);
                  setSelectedPendingFolders([]);
                }}
                className={cn(SOURCE_TEXT_PX_3_PY_1_5_ROUNDED_LG)}
              >
                {text.PENDING_FOLDERS_CANCEL}
              </Button>
              <Button variant={SOURCE_TEXT_UNSTYLED} type={SOURCE_TEXT_BUTTON} onClick={confirmPendingFolders} disabled={!selectedPendingFolders.length} className={cn(SOURCE_TEXT_PX_3_5_PY_1_5_ROUNDED, { "opacity-40 cursor-not-allowed shadow-none": !selectedPendingFolders.length })}>
                <FolderPlus className={cn(SOURCE_TEXT_W_3_5_H_3_5)} />
                <span>
                  {text.PENDING_FOLDERS_CONFIRM}
                  {selectedPendingFolders.length > 0 && SOURCE_TEMPLATE_SYMBOL_28(SOURCE_TEMPLATE_SYMBOL_86(`${selectedPendingFolders.length}`))}
                </span>
              </Button>
            </div>
          </div>
        }
      >
        <div className={cn(SOURCE_TEXT_SPACE_Y_3)}>
          <div className={cn(SOURCE_TEXT_FLEX_ITEMS_CENTER_JUSTIFY_BETWEEN_GAP_3)}>
            <span className={cn(SOURCE_TEXT_TEXT_SLATE_400_TEXT_XS)}>{text.PENDING_FOLDERS_DESC}</span>
            <Button
              variant={SOURCE_TEXT_UNSTYLED}
              type={SOURCE_TEXT_BUTTON}
              onClick={() => {
                const isAllSelected = pendingFolders.length > 0 && selectedPendingFolders.length === pendingFolders.length;
                if (isAllSelected) {
                  setSelectedPendingFolders([]);
                } else {
                  setSelectedPendingFolders(_.map(pendingFolders, (f) => f.folderPath));
                }
              }}
              className={cn(SOURCE_TEXT_FLEX_ITEMS_CENTER_GAP_1_5_PX, {
                "bg-purple-500/15 text-purple-300 border-purple-500/30 hover:bg-purple-500/25": pendingFolders.length > 0 && selectedPendingFolders.length === pendingFolders.length,
                "bg-slate-800 text-slate-300 border-slate-700/60 hover:bg-slate-750 hover:text-white": !(pendingFolders.length > 0 && selectedPendingFolders.length === pendingFolders.length),
              })}
            >
              {pendingFolders.length > 0 && selectedPendingFolders.length === pendingFolders.length ? <CheckSquare className={cn(SOURCE_TEXT_W_3_5_H_3_5_TEXT_8)} /> : <Square className={cn(SOURCE_TEXT_W_3_5_H_3_5_TEXT_9)} />}
              <span>{pendingFolders.length > 0 && selectedPendingFolders.length === pendingFolders.length ? text.PENDING_FOLDERS_DESELECT_ALL : text.PENDING_FOLDERS_SELECT_ALL}</span>
            </Button>
          </div>
          <div className={cn(SOURCE_TEXT_MAX_H_72_OVERFLOW_Y_AUTO_SPACE)}>
            {_.map(pendingFolders, (source) => {
              const isSelected = _.includes(selectedPendingFolders, source.folderPath);
              const name = _.compact(source.folderPath.split(/[\\/]/)).pop() || source.folderPath;
              const hasFiles = source.files.length > 0;
              return (
                <div
                  key={source.folderPath}
                  onClick={() => setSelectedPendingFolders((current) => (isSelected ? _.filter(current, (path) => path !== source.folderPath) : [...current, source.folderPath]))}
                  className={cn(SOURCE_TEXT_GROUP_FLEX_ITEMS_CENTER_JUSTIFY_BETWEEN_GAP, { "bg-gradient-to-r from-purple-950/40 via-slate-900/95 to-slate-900/95 border-purple-500/50 shadow-xs ring-1 ring-purple-500/20": isSelected, "bg-slate-955/60 border-slate-800/70 hover:border-slate-700 hover:bg-slate-850/60": !isSelected })}
                >
                  <div className={cn(SOURCE_TEXT_FLEX_ITEMS_CENTER_GAP_2_5_MIN_2)}>
                    <div className={cn(SOURCE_TEXT_W_4_H_4_FLEX_ITEMS_CENTER)}>{isSelected ? <CheckSquare className={cn(SOURCE_TEXT_W_4_H_4_TEXT_PURPLE_400)} /> : <Square className={cn(SOURCE_TEXT_W_4_H_4_TEXT_SLATE_500)} />}</div>
                    <div className={cn(SOURCE_TEXT_W_6_H_6_ROUNDED_MD_FLEX, { "bg-purple-500/20 text-purple-300 border-purple-500/40": isSelected, "bg-slate-800 text-slate-400 border-slate-700/60": !isSelected })}>
                      <FolderOpen className={cn(SOURCE_TEXT_W_3_5_H_3_5)} />
                    </div>
                    <div className={cn(SOURCE_TEXT_MIN_W_0_FLEX_1)}>
                      <p className={cn(SOURCE_TEXT_TEXT_XS_FONT_SEMIBOLD_TRUNCATE_TRANSITION_COLORS, { "text-purple-200": isSelected, "text-slate-200 group-hover:text-white": !isSelected })}>{name}</p>
                      <p className={cn(SOURCE_TEXT_TEXT_10PX_FONT_MONO_TEXT_SLATE_500_2)} title={source.folderPath}>
                        {source.folderPath}
                      </p>
                    </div>
                  </div>
                  <div className={cn(SOURCE_TEXT_SHRINK_0)}>
                    <span className={cn(SOURCE_TEXT_INLINE_FLEX_ITEMS_CENTER_GAP_1_PX, { "bg-purple-500/20 text-purple-300 border-purple-500/35": hasFiles && isSelected, "bg-slate-800 text-slate-400 border-slate-700/60": hasFiles && !isSelected, "bg-rose-500/10 text-rose-400 border-rose-500/30": !hasFiles })}>
                      <Music2 className={cn(SOURCE_TEXT_W_3_H_3_SHRINK_0)} />
                      <span>{hasFiles ? SOURCE_TEMPLATE_SYMBOL_126(`${source.files.length}`, `${text.PENDING_FOLDERS_TOTAL_TRACKS}`) : text.PENDING_FOLDERS_EMPTY_FOLDER}</span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </Modal>
    </StudioPage>
    </PageReadyGate>
  );
};
export default MusicMixer;
