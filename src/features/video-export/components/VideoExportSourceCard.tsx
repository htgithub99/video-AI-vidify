import { RUNTIME_TEXT as RT_VIDEO_EXPORT } from "../constants/runtimeText.js";
import { RUNTIME_TEXT as RT_SHARED } from "../../../constants/runtime/shared.js";
import { StudioCard, StudioSegmentButton, StudioSegmentedControl } from "../../../components/ui/Studio.js";
import { VideoExportSectionHeading } from "./VideoExportSectionHeading";
import {
  VIDEO_EXPORT_TEMPLATE_SYMBOL_5,
  VIDEO_EXPORT_TEXT_BUTTON,
  VIDEO_EXPORT_TEXT_LAZY,
  VIDEO_EXPORT_TEXT_SYMBOL_4,
  VIDEO_EXPORT_TEXT_SYMBOL_5,
  VIDEO_EXPORT_TEXT_SYMBOL_6,
  VIDEO_EXPORT_TEXT_SYMBOL_7,
  VIDEO_EXPORT_TEXT_TEXT_AMBER_400,
  VIDEO_EXPORT_TEXT_TEXT_BLUE_400,
  VIDEO_EXPORT_TEXT_TEXT_PINK_400,
  VIDEO_EXPORT_TEXT_TEXT_PURPLE_400,
  VIDEO_EXPORT_TEXT_UNSTYLED,
  VIDEO_EXPORT_TEXT_VIDEO_EXPORT_AI_RANK,
  VIDEO_EXPORT_TEXT_VIDEO_EXPORT_AI_RANK_CANCEL,
  VIDEO_EXPORT_TEXT_VIDEO_EXPORT_AUDIO_SELECT_ALL,
  VIDEO_EXPORT_TEXT_VIDEO_EXPORT_CHANGE_FOLDER,
  VIDEO_EXPORT_TEXT_VIDEO_EXPORT_IMAGE_SELECT_ALL,
  VIDEO_EXPORT_TEXT_VIDEO_EXPORT_PICK_FOLDER,
  VIDEO_EXPORT_TEXT_VIDEO_EXPORT_TAB_AUDIO,
  VIDEO_EXPORT_TEXT_VIDEO_EXPORT_TAB_IMAGE,
} from "../../../constants/videoExportText";
import { FC, useEffect, useRef, useState } from "react";
import _ from "lodash";
import {
  ArrowDown,
  ArrowUp,
  Bot,
  Check,
  CheckSquare,
  Clock,
  FolderOpen,
  HardDrive,
  ImageIcon,
  Music,
  Pause,
  Play,
  Sparkles,
  Square,
  Trophy,
  Upload,
  X,
} from "lucide-react";
import { Button } from "../../../components/ui/Button.js";
import { MotionLoadingIcon, MotionPickButton } from "../../../components/studio/StudioControls.js";
import { holdInitialAppLoading, isInitialAppLoadingActive, releaseInitialAppLoading } from "../../../lib/appStartupGate.js";
import { cn } from "../../../lib/utils.js";
import { formatCleanTime } from "../../../lib/timeUtils.js";
import { VideoExporterState } from "../hooks/useVideoExporter.js";
import { formatFileSize } from "./videoExportUtils.js";
import { VideoExportSourceTab } from "../types/videoExport.js";

type VideoExportSourceCardProps = {
  exporter: Pick<
    VideoExporterState,
    | "text"
    | "source"
    | "audios"
    | "images"
    | "selectedAudioIds"
    | "selectedImageIds"
    | "selectedAudios"
    | "selectedImages"
    | "totalAudioSeconds"
    | "totalAudioBytes"
    | "isScanning"
    | "sourceLoaded"
    | "savedFolderPath"
    | "isBusy"
    | "isRanking"
    | "sourceTab"
    | "setSourceTab"
    | "selectFolder"
    | "toggleAudio"
    | "toggleImage"
    | "setAllAudiosSelected"
    | "setAllImagesSelected"
    | "moveAudio"
    | "rankWithAi"
    | "cancelRanking"
  >;
};

const StatTile: FC<{ icon: typeof Clock; iconClassName: string; label: string; value: string }> = ({
  icon: Icon,
  iconClassName,
  label,
  value,
}) => (
  <div className={cn(RT_VIDEO_EXPORT.BG_SLATE_950_60_BORDER_BORDER_SLATE_800_ROUNDED_XL)}>
    <Icon className={cn(RT_SHARED.W_4_H_4_SHRINK_0, iconClassName)} />
    <div className={cn(RT_SHARED.MIN_W_0)}>
      <div className={cn(RT_VIDEO_EXPORT.TEXT_10PX_TEXT_SLATE_400_FONT_MONO_UPPERCASE_TRUNCATE)}>{label}</div>
      <div className={cn(RT_SHARED.TEXT_XS_FONT_BOLD_TEXT_SLATE_200_TRUNCATE)}>{value}</div>
    </div>
  </div>
);

export const VideoExportSourceCard: FC<VideoExportSourceCardProps> = ({ exporter }) => {
  const {
    text,
    source,
    audios,
    images,
    selectedAudioIds,
    selectedImageIds,
    selectedAudios,
    selectedImages,
    totalAudioSeconds,
    totalAudioBytes,
    isScanning,
    sourceLoaded,
    savedFolderPath,
    isBusy,
    isRanking,
    sourceTab,
    setSourceTab,
  } = exporter;
  const [playingId, setPlayingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const hasSource = Boolean(source);
  const isRestoring = !hasSource && (!sourceLoaded || isScanning) && Boolean(savedFolderPath);

  useEffect(() => {
    if (isRestoring) {
      holdInitialAppLoading("video-export-source");
      return () => releaseInitialAppLoading("video-export-source");
    }
    releaseInitialAppLoading("video-export-source");
  }, [isRestoring]);

  const isAllAudioSelected = !_.isEmpty(audios) && selectedAudioIds.length === audios.length;
  const isAllImageSelected = !_.isEmpty(images) && selectedImageIds.length === images.length;

  useEffect(() => {
    audioRef.current?.pause();
    setPlayingId(null);
  }, [source?.token]);

  useEffect(() => () => audioRef.current?.pause(), []);

  const togglePlay = (id: string, url: string) => {
    const player = audioRef.current;
    if (!player) return;
    if (playingId === id) {
      player.pause();
      setPlayingId(null);
      return;
    }
    player.src = url;
    player.play().then(
      () => setPlayingId(id),
      () => setPlayingId(null),
    );
  };

  const isAudioTab = sourceTab === VideoExportSourceTab.AUDIO;
  const currentTabItemsEmpty = isAudioTab ? _.isEmpty(audios) : _.isEmpty(images);
  const isCurrentAllSelected = isAudioTab ? isAllAudioSelected : isAllImageSelected;

  return (
    <StudioCard className={cn(RT_VIDEO_EXPORT.GLASS_CARD_ROUNDED_2XL_SM_ROUNDED_3XL_P_5_SPACE)}>
      <audio ref={audioRef} className={cn(RT_SHARED.HIDDEN)} onEnded={() => setPlayingId(null)} onError={() => setPlayingId(null)} />
      <div className={cn(RT_SHARED.FLEX_ITEMS_CENTER_JUSTIFY_BETWEEN_RELATIVE_Z_10_FLEX_WRAP)}>
        <VideoExportSectionHeading
          step={text.STEP_01}
          title={text.SOURCE_TITLE}
          icon={FolderOpen}
          titleClassName={cn(RT_SHARED.TEXT_XS_FONT_BOLD_UPPERCASE_TRACKING_WIDER_TEXT_SLATE_100)}
          iconClassName={cn(RT_SHARED.W_3_5_H_3_5_TEXT_PURPLE_400)}
        >
          <span className={cn(RT_VIDEO_EXPORT.PX_1_5_PY_0_5_ROUNDED_TEXT_9PX_BG)}>{text.SOURCE_BADGE}</span>
        </VideoExportSectionHeading>
        {(hasSource || isScanning || isRestoring) && (
          <MotionPickButton
            id={VIDEO_EXPORT_TEXT_VIDEO_EXPORT_CHANGE_FOLDER}
            label={text.CHANGE_FOLDER_BTN}
            loading={isScanning}
            disabled={isBusy || isRestoring}
            onClick={() => void exporter.selectFolder()}
            className={cn(RT_VIDEO_EXPORT.TEXT_XS_FONT_SEMIBOLD_TEXT_PURPLE_400_HOVER_TEXT_PURPLE)}
          />
        )}
      </div>

      {isRestoring ? (
        isInitialAppLoadingActive() ? null : (
          <div className="flex min-h-[180px] items-center justify-center rounded-2xl bg-[var(--studio-surface-raised)] py-10 px-6">
            <Sparkles className={cn(RT_SHARED.W_7_H_7_TEXT_PURPLE_400_ANIMATE_SPIN)} />
          </div>
        )
      ) : !hasSource ? (
        <Button
          id={VIDEO_EXPORT_TEXT_VIDEO_EXPORT_PICK_FOLDER}
          variant={VIDEO_EXPORT_TEXT_UNSTYLED}
          type={VIDEO_EXPORT_TEXT_BUTTON}
          onClick={exporter.selectFolder}
          disabled={isBusy}
          className={cn("studio-media-tile", RT_VIDEO_EXPORT.W_FULL_MIN_H_240PX_BORDER_2_BORDER_DASHED_ROUNDED)}
        >
          <div className={cn(RT_SHARED.W_12_H_12_ROUNDED_2XL_BG_SLATE_900_BORDER)}>
            {isScanning ? (
              <MotionLoadingIcon className={cn(RT_VIDEO_EXPORT.W_6_H_6_TEXT_PURPLE_400_ANIMATE_SPIN)} />
            ) : (
              <Upload className={cn(RT_SHARED.W_6_H_6_TEXT_PURPLE_400_GROUP_HOVER_TEXT)} />
            )}
          </div>
          <p className={cn(RT_SHARED.TEXT_SM_FONT_MEDIUM_TEXT_SLATE_200)}>{isScanning ? text.SOURCE_SCANNING : text.SOURCE_PICK_TITLE}</p>
          <p className={cn(RT_VIDEO_EXPORT.TEXT_XS_TEXT_SLATE_400_MT_1)}>{text.SOURCE_PICK_HINT}</p>
        </Button>
      ) : (
        <>
          <div
            className="box-border flex h-10 min-h-[40px] items-center gap-2 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] px-3 text-xs font-semibold text-[var(--studio-text-secondary)]"
            title={source?.folderPath}
          >
            <FolderOpen className="h-4 w-4 shrink-0 text-[var(--studio-accent)]" />
            <span className="truncate">{source?.folderPath}</span>
          </div>

          <div className={cn(RT_VIDEO_EXPORT.GRID_GRID_COLS_2_SM_GRID_COLS_4_GAP_2)}>
            <StatTile
              icon={Music}
              iconClassName={VIDEO_EXPORT_TEXT_TEXT_PURPLE_400}
              label={text.STAT_TRACKS}
              value={VIDEO_EXPORT_TEMPLATE_SYMBOL_5(`${selectedAudios.length}`, `${audios.length}`)}
            />
            <StatTile icon={Clock} iconClassName={VIDEO_EXPORT_TEXT_TEXT_BLUE_400} label={text.STAT_DURATION} value={formatCleanTime(totalAudioSeconds)} />
            <StatTile
              icon={ImageIcon}
              iconClassName={VIDEO_EXPORT_TEXT_TEXT_PINK_400}
              label={text.STAT_IMAGES}
              value={VIDEO_EXPORT_TEMPLATE_SYMBOL_5(`${selectedImages.length}`, `${images.length}`)}
            />
            <StatTile icon={HardDrive} iconClassName={VIDEO_EXPORT_TEXT_TEXT_AMBER_400} label={text.STAT_SIZE} value={formatFileSize(totalAudioBytes)} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <StudioSegmentedControl className="flex-1 min-w-[240px]">
              <StudioSegmentButton
                id={VIDEO_EXPORT_TEXT_VIDEO_EXPORT_TAB_AUDIO}
                selected={isAudioTab}
                onClick={() => setSourceTab(VideoExportSourceTab.AUDIO)}
              >
                <Music className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {text.TAB_AUDIO}
                  {VIDEO_EXPORT_TEXT_SYMBOL_4}
                  {audios.length}
                  {VIDEO_EXPORT_TEXT_SYMBOL_5}
                </span>
              </StudioSegmentButton>
              <StudioSegmentButton
                id={VIDEO_EXPORT_TEXT_VIDEO_EXPORT_TAB_IMAGE}
                selected={!isAudioTab}
                onClick={() => setSourceTab(VideoExportSourceTab.IMAGE)}
              >
                <ImageIcon className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {text.TAB_IMAGE}
                  {VIDEO_EXPORT_TEXT_SYMBOL_4}
                  {images.length}
                  {VIDEO_EXPORT_TEXT_SYMBOL_5}
                </span>
              </StudioSegmentButton>
            </StudioSegmentedControl>

            {!currentTabItemsEmpty && (
              <Button
                id={isAudioTab ? VIDEO_EXPORT_TEXT_VIDEO_EXPORT_AUDIO_SELECT_ALL : VIDEO_EXPORT_TEXT_VIDEO_EXPORT_IMAGE_SELECT_ALL}
                variant="outline"
                size="sm"
                type={VIDEO_EXPORT_TEXT_BUTTON}
                disabled={isAudioTab && isRanking}
                onClick={() =>
                  isAudioTab
                    ? exporter.setAllAudiosSelected(!isAllAudioSelected)
                    : exporter.setAllImagesSelected(!isAllImageSelected)
                }
                className="shrink-0"
              >
                {isCurrentAllSelected ? (
                  <CheckSquare className="h-4 w-4 shrink-0 text-[var(--studio-accent)]" />
                ) : (
                  <Square className="h-4 w-4 shrink-0 text-[var(--studio-text-muted)]" />
                )}
                <span>{isCurrentAllSelected ? text.DESELECT_ALL : text.SELECT_ALL}</span>
              </Button>
            )}
          </div>

          {isAudioTab ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] p-3">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--studio-border)] bg-[var(--studio-accent-soft)] text-[var(--studio-accent)]">
                    <Bot className={cn("h-4 w-4", { "animate-pulse": isRanking })} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-[var(--studio-text)]">{text.AI_RANK_TITLE}</p>
                    <p className="truncate text-[11px] text-[var(--studio-text-secondary)]">
                      {isRanking ? text.AI_RANKING : text.AI_RANK_DESC}
                    </p>
                  </div>
                </div>
                {isRanking ? (
                  <Button
                    id={VIDEO_EXPORT_TEXT_VIDEO_EXPORT_AI_RANK_CANCEL}
                    variant="danger"
                    size="sm"
                    type={VIDEO_EXPORT_TEXT_BUTTON}
                    onClick={exporter.cancelRanking}
                  >
                    <X className="h-3.5 w-3.5 shrink-0" />
                    <span>{text.AI_RANK_CANCEL}</span>
                  </Button>
                ) : (
                  <Button
                    id={VIDEO_EXPORT_TEXT_VIDEO_EXPORT_AI_RANK}
                    variant="primary"
                    size="sm"
                    type={VIDEO_EXPORT_TEXT_BUTTON}
                    onClick={exporter.rankWithAi}
                    disabled={isBusy || _.isEmpty(selectedAudios)}
                  >
                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    <span>{text.AI_RANK_BTN}</span>
                  </Button>
                )}
              </div>

              {_.isEmpty(audios) ? (
                <div className="rounded-2xl border border-dashed border-[var(--studio-border)] bg-[var(--studio-surface-raised)] py-8 text-center text-xs font-medium text-[var(--studio-text-secondary)]">
                  {text.AUDIO_EMPTY}
                </div>
              ) : (
                <ul className="max-h-[360px] space-y-2 overflow-y-auto custom-scrollbar pr-0.5">
                  {_.map(audios, (item, position) => {
                    const isSelected = _.includes(selectedAudioIds, item.id);
                    const isPlaying = playingId === item.id;
                    return (
                      <li
                        key={item.id}
                        className={cn(
                          "flex items-center gap-2.5 rounded-xl border p-2.5",
                          isSelected
                            ? "border-[var(--studio-accent)] bg-[var(--studio-surface-raised)]"
                            : "border-[var(--studio-border)] bg-[var(--studio-surface)] opacity-65",
                        )}
                      >
                        <Button
                          variant={VIDEO_EXPORT_TEXT_UNSTYLED}
                          type={VIDEO_EXPORT_TEXT_BUTTON}
                          disabled={isRanking}
                          onClick={() => exporter.toggleAudio(item.id)}
                          className="btn-icon-tiny flex h-7 w-7 shrink-0 items-center justify-center rounded-lg cursor-pointer disabled:cursor-not-allowed"
                          title={item.name}
                        >
                          {isSelected ? (
                            <CheckSquare className="h-4 w-4 text-[var(--studio-accent)]" />
                          ) : (
                            <Square className="h-4 w-4 text-[var(--studio-text-muted)]" />
                          )}
                        </Button>
                        <span className="w-5 shrink-0 text-center font-mono text-[11px] font-bold text-[var(--studio-text-muted)]">
                          {position + 1}
                        </span>
                        <Button
                          variant={VIDEO_EXPORT_TEXT_UNSTYLED}
                          type={VIDEO_EXPORT_TEXT_BUTTON}
                          onClick={() => togglePlay(item.id, item.url)}
                          title={isPlaying ? text.PAUSE : text.PLAY}
                          className="btn-icon-tiny flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--studio-border)] bg-[var(--studio-accent-soft)] text-[var(--studio-accent)] cursor-pointer"
                        >
                          {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="ml-0.5 h-3.5 w-3.5" />}
                        </Button>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-[var(--studio-text)]" title={item.relativePath}>
                            {item.name}
                          </p>
                          <p className="font-mono text-[11px] text-[var(--studio-text-secondary)]">
                            {item.durationSeconds > 0 ? formatCleanTime(item.durationSeconds) : VIDEO_EXPORT_TEXT_SYMBOL_6}
                            {VIDEO_EXPORT_TEXT_SYMBOL_7}
                            {formatFileSize(item.sizeBytes)}
                          </p>
                        </div>
                        {_.isNumber(item.aiScore) && (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--studio-border)] bg-[var(--studio-accent-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--studio-accent)]">
                            <Trophy className="h-3 w-3 shrink-0" />
                            <span>
                              {item.aiScore} {text.AI_SCORE_SUFFIX}
                            </span>
                          </span>
                        )}
                        <div className="flex shrink-0 items-center gap-1">
                          <Button
                            variant={VIDEO_EXPORT_TEXT_UNSTYLED}
                            type={VIDEO_EXPORT_TEXT_BUTTON}
                            disabled={isRanking || position === 0}
                            onClick={() => exporter.moveAudio(item.id, -1)}
                            title={text.MOVE_UP}
                            className="btn-icon-tiny flex h-7 w-7 items-center justify-center rounded-lg text-[var(--studio-text-secondary)] cursor-pointer disabled:opacity-35"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant={VIDEO_EXPORT_TEXT_UNSTYLED}
                            type={VIDEO_EXPORT_TEXT_BUTTON}
                            disabled={isRanking || position === audios.length - 1}
                            onClick={() => exporter.moveAudio(item.id, 1)}
                            title={text.MOVE_DOWN}
                            className="btn-icon-tiny flex h-7 w-7 items-center justify-center rounded-lg text-[var(--studio-text-secondary)] cursor-pointer disabled:opacity-35"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ) : _.isEmpty(images) ? (
            <div className="rounded-2xl border border-dashed border-[var(--studio-border)] bg-[var(--studio-surface-raised)] py-8 text-center text-xs font-medium text-[var(--studio-text-secondary)]">
              {text.IMAGE_EMPTY}
            </div>
          ) : (
            <div className="grid max-h-[420px] grid-cols-2 gap-3 overflow-y-auto custom-scrollbar pr-0.5 sm:grid-cols-3">
              {_.map(images, (item) => {
                const selectedOrder = _.indexOf(selectedImageIds, item.id);
                const isSelected = selectedOrder >= 0;
                const displayOrder = _.findIndex(selectedImages, (image) => image.id === item.id) + 1;
                return (
                  <Button
                    key={item.id}
                    variant={VIDEO_EXPORT_TEXT_UNSTYLED}
                    type={VIDEO_EXPORT_TEXT_BUTTON}
                    onClick={() => exporter.toggleImage(item.id)}
                    title={item.relativePath}
                    className={cn(
                      "studio-media-tile relative aspect-video w-full overflow-hidden rounded-xl border-2 bg-[var(--studio-surface-raised)] p-0 text-left cursor-pointer",
                      isSelected
                        ? "border-[var(--studio-accent)] opacity-100"
                        : "border-[var(--studio-border)] opacity-60",
                    )}
                  >
                    <img
                      src={item.url}
                      alt={item.name}
                      loading={VIDEO_EXPORT_TEXT_LAZY}
                      className="h-full w-full object-cover"
                    />
                    <span
                      className={cn(
                        "absolute left-2 top-2 inline-flex h-6 min-w-[24px] items-center justify-center rounded-lg px-1.5 text-[11px] font-extrabold leading-none",
                        isSelected
                          ? "bg-[var(--studio-primary)] text-[var(--studio-on-primary)]"
                          : "border border-white/25 bg-black/70 text-white",
                      )}
                    >
                      {isSelected ? displayOrder : <Check className="h-3.5 w-3.5 opacity-40" />}
                    </span>
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/55 to-transparent px-2.5 pb-2 pt-5">
                      <span className="block truncate text-xs font-semibold text-white">{item.name}</span>
                    </div>
                  </Button>
                );
              })}
            </div>
          )}
        </>
      )}
    </StudioCard>
  );
};
