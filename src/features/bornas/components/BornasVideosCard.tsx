import { useEffect, useState, type FC } from "react";
import { ChevronLeft, ChevronRight, Clapperboard, Download, Film, Images, Play, RotateCcw, Trash2 } from "lucide-react";
import { StudioDeleteConfirm, useStudioDeleteConfirm } from "../../../components/common/StudioDeleteConfirm.js";
import { Button } from "../../../components/ui/Button.js";
import { StudioCard, StudioSelect } from "../../../components/ui/Studio.js";
import { cn } from "../../../lib/utils.js";
import { StepHeader } from "../../motion/components/MotionControls.js";
import { REUP_STYLES as S } from "../../reup/constants/reupStyles.js";
import { BORNAS_STYLES as B } from "../constants/bornasStyles.js";
import type { BornasStudio } from "../hooks/useBornasStudio.js";
import type { BornasVideoStatus } from "../types/bornas.js";

const STATE: Record<BornasVideoStatus, string> = { idle: B.STATE_IDLE, running: B.STATE_RUNNING, waiting: B.STATE_RUNNING, done: B.STATE_DONE, error: B.STATE_ERROR };
const DARK_PILL_STYLE = { backgroundColor: "rgba(15, 23, 42, 0.92)", color: "#ffffff", borderColor: "rgba(192, 132, 252, 0.45)" } as const;

export const BornasVideosCard: FC<{ studio: BornasStudio }> = ({ studio }) => {
  const { job, text } = studio;
  const [open, setOpen] = useState(0);
  const [tab, setTab] = useState<"video" | "slides">("video");
  const [slideIdx, setSlideIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [zoom2x, setZoom2x] = useState(false);
  const confirmDel = useStudioDeleteConfirm();
  const videos = job?.videos || [];
  const current = videos.find((v) => v.index === open) || videos[0];
  const slides = current?.snapUrls?.length ? current.snapUrls : current?.sheetUrl ? [current.sheetUrl] : [];
  const hasVideo = !!current?.previewUrl;
  const hasSlides = slides.length > 0;
  const activeTab = hasVideo && tab === "video" ? "video" : hasSlides ? "slides" : "video";
  const safeIdx = slides.length ? ((slideIdx % slides.length) + slides.length) % slides.length : 0;
  const curSlideUrl = slides[safeIdx] || "";

  useEffect(() => {
    setSlideIdx(0);
    setZoom2x(false);
  }, [current?.index, job?.id]);

  useEffect(() => {
    if (!lightboxOpen || !slides.length) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxOpen(false);
      else if (e.key === "ArrowLeft") setSlideIdx((p) => (p - 1 + slides.length) % slides.length);
      else if (e.key === "ArrowRight") setSlideIdx((p) => (p + 1) % slides.length);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxOpen, slides.length]);

  return (
    <StudioCard className={S.CARD}>
      <StepHeader
        n="04"
        icon={Clapperboard}
        title={text.VIDEOS}
        right={
          <div className={B.RUN_PICK}>
            <StudioSelect className={B.RUN_SELECT} value={job?.id || ""} disabled={studio.running} onChange={(e) => (e.target.value ? void studio.openJob(e.target.value) : studio.newJob())}>
              <option value="">{text.RUN_NONE}</option>
              {studio.results.map((r) => (
                <option key={r.id} value={r.id}>
                  {text.RUN_OPTION(r.channelName, new Date(r.updatedAt).toLocaleString(), text.JOB_STATES[r.status])}
                </option>
              ))}
            </StudioSelect>
            {job && (
              <Button variant="unstyled" title={text.RUN_DELETE} disabled={studio.running} className={B.CHANNEL_DELETE} onClick={() => confirmDel.ask({ names: [job.videos.map((v) => v.title).join(" · ") || job.channel.name], message: text.RESULTS_DELETE_CONFIRM, run: () => studio.deleteResults([job.id]) })}>
                <Trash2 className={S.ICON} />
              </Button>
            )}
          </div>
        }
      />
      <div className={S.BODY}>
        {(hasVideo || hasSlides) && (
          <div className={B.MEDIA_WRAP}>
            {hasVideo && hasSlides && (
              <div className={B.MEDIA_TABS}>
                <div className={B.MEDIA_TAB_GROUP}>
                  <Button variant={activeTab === "video" ? "primary" : "ghost"} className={cn(B.MEDIA_TAB, activeTab === "video" ? B.MEDIA_TAB_ON : B.MEDIA_TAB_OFF)} onClick={() => setTab("video")}>
                    <Film className={S.ICON} />
                    <span>{text.VIDEO_TAB}</span>
                  </Button>
                  <Button variant={activeTab === "slides" ? "primary" : "ghost"} className={cn(B.MEDIA_TAB, activeTab === "slides" ? B.MEDIA_TAB_ON : B.MEDIA_TAB_OFF)} onClick={() => setTab("slides")}>
                    <Images className={S.ICON} />
                    <span>{text.SLIDE_TAB(slides.length)}</span>
                  </Button>
                </div>
              </div>
            )}
            {activeTab === "video" && current?.previewUrl ? (
              <video key={current.previewUrl} className={B.PLAYER} src={current.previewUrl} controls preload="metadata" />
            ) : hasSlides ? (
              <>
                <div className={B.SLIDE_STAGE}>
                  <img
                    className={B.SLIDE_IMG}
                    src={curSlideUrl}
                    alt={text.SLIDE_COUNT(safeIdx + 1, slides.length)}
                    onClick={() => {
                      setZoom2x(false);
                      setLightboxOpen(true);
                    }}
                  />
                  <div className={B.SLIDE_TOP_BAR}>
                    <span className={B.SLIDE_BADGE} style={DARK_PILL_STYLE}>
                      {text.SLIDE_COUNT(safeIdx + 1, slides.length)}
                    </span>
                  </div>
                  {slides.length > 1 && (
                    <>
                      <Button variant="unstyled" className={B.SLIDE_NAV_PREV} onClick={() => setSlideIdx((p) => (p - 1 + slides.length) % slides.length)}>
                        <ChevronLeft className={S.ICON} />
                      </Button>
                      <Button variant="unstyled" className={B.SLIDE_NAV_NEXT} onClick={() => setSlideIdx((p) => (p + 1) % slides.length)}>
                        <ChevronRight className={S.ICON} />
                      </Button>
                    </>
                  )}
                </div>
                {slides.length > 1 && (
                  <div className={B.SLIDE_THUMBS}>
                    {slides.map((url, idx) => (
                      <Button key={url} variant="unstyled" className={cn(B.SLIDE_THUMB_BTN, idx === safeIdx ? B.SLIDE_THUMB_ON : B.SLIDE_THUMB_OFF)} onClick={() => setSlideIdx(idx)}>
                        <img className={B.SLIDE_THUMB_IMG} src={url} alt={`#${idx + 1}`} loading="lazy" />
                        <span className={B.SLIDE_THUMB_NUM}>{idx + 1}</span>
                      </Button>
                    ))}
                  </div>
                )}
              </>
            ) : null}
          </div>
        )}
        {!videos.length && <p className={S.HINT}>{text.NO_VIDEOS}</p>}
        {videos.map((v) => (
          <div key={v.index} className={cn(B.VIDEO_ROW, v.index === current?.index ? B.VIDEO_ROW_ON : B.VIDEO_ROW_OFF)} onClick={() => setOpen(v.index)}>
            <div className={B.VIDEO_HEAD}>
              <span className={B.VIDEO_TITLE}>
                {v.index + 1}. {v.title}
              </span>
              <span className={cn(B.STATE, STATE[v.status])}>{v.status === "running" && v.stage ? text.STEPS[v.stage] : text.VIDEO_STATES[v.status]}</span>
            </div>
            {(!!v.checkIssues || !!v.shortUrl) && (
              <div className={B.VIDEO_META}>
                {v.checkIssues ? <span className={S.HINT_WARN}>{text.CHECK_ISSUES(v.checkIssues)}</span> : null}
                {v.shortUrl && (
                  <a href={v.shortUrl} target="_blank" rel="noreferrer" className={S.LINK_BUTTON} onClick={(e) => e.stopPropagation()}>
                    {text.SHORT}
                  </a>
                )}
              </div>
            )}
            {v.error && <p className={S.HINT_ERROR}>{v.error}</p>}
            {(v.outputUrl || v.status === "waiting" || v.status === "error") && !studio.running && (
              <div className={B.ROW_ACTIONS} onClick={(e) => e.stopPropagation()}>
                {!v.outputUrl && v.status === "waiting" && (
                  <Button variant="primary" className={B.ACTION_CHIP} onClick={() => void studio.rerun("render", v.index)}>
                    <Play className={S.ICON} />
                    <span>{text.EXPORT_NOW}</span>
                  </Button>
                )}
                {v.outputUrl && (
                  <Button variant="ghost" className={B.ACTION_CHIP} onClick={() => job && void studio.saveVideo(job.id, v.index)}>
                    <Download className={S.ICON} />
                    <span>{text.SAVE}</span>
                  </Button>
                )}
                <Button variant="ghost" className={B.ACTION_CHIP} onClick={() => void studio.rerun(v.status === "error" && v.stage ? v.stage : "voice", v.index)}>
                  <RotateCcw className={S.ICON} />
                  <span>{text.RETRY}</span>
                </Button>
              </div>
            )}
          </div>
        ))}
      </div>
      {lightboxOpen && hasSlides && (
        <div className={B.LIGHTBOX_BACKDROP} onClick={() => setLightboxOpen(false)}>
          <div className={B.LIGHTBOX_HEADER} onClick={(e) => e.stopPropagation()}>
            <span className={B.LIGHTBOX_TITLE} style={DARK_PILL_STYLE}>
              {current?.title} · {text.SLIDE_COUNT(safeIdx + 1, slides.length)}
            </span>
          </div>
          <div className={B.LIGHTBOX_STAGE} onClick={(e) => e.stopPropagation()}>
            <img className={zoom2x ? B.LIGHTBOX_IMG_2X : B.LIGHTBOX_IMG_1X} src={curSlideUrl} alt={text.SLIDE_COUNT(safeIdx + 1, slides.length)} onClick={() => setZoom2x((z) => !z)} />
            {slides.length > 1 && (
              <>
                <Button variant="unstyled" className={B.SLIDE_NAV_PREV} onClick={() => setSlideIdx((p) => (p - 1 + slides.length) % slides.length)}>
                  <ChevronLeft className={S.ICON} />
                </Button>
                <Button variant="unstyled" className={B.SLIDE_NAV_NEXT} onClick={() => setSlideIdx((p) => (p + 1) % slides.length)}>
                  <ChevronRight className={S.ICON} />
                </Button>
              </>
            )}
          </div>
          {slides.length > 1 && (
            <div className={cn(B.SLIDE_THUMBS, "mt-3 max-w-6xl")} onClick={(e) => e.stopPropagation()}>
              {slides.map((url, idx) => (
                <Button key={url} variant="unstyled" className={cn(B.SLIDE_THUMB_BTN, idx === safeIdx ? B.SLIDE_THUMB_ON : B.SLIDE_THUMB_OFF)} onClick={() => setSlideIdx(idx)}>
                  <img className={B.SLIDE_THUMB_IMG} src={url} alt={`#${idx + 1}`} loading="lazy" />
                  <span className={B.SLIDE_THUMB_NUM}>{idx + 1}</span>
                </Button>
              ))}
            </div>
          )}
        </div>
      )}
      <StudioDeleteConfirm request={confirmDel.request} onClose={confirmDel.close} lang={studio.lang} />
    </StudioCard>
  );
};
