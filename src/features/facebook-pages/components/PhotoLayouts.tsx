import { useCallback, useMemo, useState } from "react";
import { BarChart3, Check, Download, LayoutGrid, Link2, Sparkles, ZoomIn } from "lucide-react";
import { ImagePreviewModal, type ImagePreviewState } from "../../../components/common/ImagePreviewModal.js";
import { Button } from "../../../components/ui/Button.js";
import { Modal } from "../../../components/ui/Modal.js";
import { FB_POST_STYLES as PS, FB_VIA_STYLES as S, FB_VIA_UI } from "../../../constants/facebookVia.js";
import { cn } from "../../../lib/utils.js";
import type { FacebookPost } from "../../../types/facebookVia";
import {
  layoutBrief,
  layoutHistory,
  layoutGuidePath,
  layoutIds,
  layoutPreviewPath,
  layouts,
  layoutsEn,
  linkLayouts,
  treatments,
  variants,
  type LayoutId,
  type Treatment,
} from "../lib/photoLayouts.js";

type PreviewId = Parameters<typeof layoutPreviewPath>[0];
type LayoutFilterMode = "all" | "link" | "measured";

const TREATMENT_DESCRIPTIONS_VI: Record<Treatment, string> = {
  CLEAN: "Ảnh kể chuyện tự nhiên, không chèn chữ hay thanh trang trí.",
  QUOTE: "Trích dẫn xác thực căn giữa trên nền chuyển tối mềm ở đáy.",
  NEWS: "Nhãn đỏ vát chéo bên trái, hai sọc đỏ và gạch trắng. Tiêu đề trắng hai dòng căn giữa trên nền tối dần. Chỉ dùng BREAKING NEWS cho tin nóng.",
  QUESTION: "Nền giấy trắng ngà phía dưới ảnh, chữ in hoa viết tay bằng bút đen, nhấn từ khóa màu đỏ.",
  SIGN: "Hai tay giữ hai mép bảng giấy trắng ngà dưới ngực, chữ bút dạ đen, từ khóa cuối màu đỏ.",
  MATCHUP: "Hai đối thủ hướng vào giữa kèm màu đội và nhãn VS gọn.",
  INFO: "Số liệu đã kiểm chứng, nhãn ngắn gọn và phân cấp rõ ràng.",
  OVERLAY: "Chữ trắng đậm nghiêng, căn giữa trên vùng tối dần ở chân ảnh, không dải tin.",
  HEADLINE: "Một câu kể trọn câu chuyện, 3–4 dòng chữ in hoa ở chân ảnh; tên người và từ khóa màu vàng, phần còn lại màu trắng.",
  BIRTHDAY: "Lời chúc sinh nhật người còn sống: số tuổi vàng thật lớn, tên ở dòng cuối.",
  HEAVENLY: "Sinh nhật người đã mất: Happy Heavenly Birthday, tên, năm sinh – năm mất và số tuổi đáng lẽ tròn hôm nay.",
  WEDDING: "Kỷ niệm ngày cưới: ảnh hai người, số năm thật lớn và tên cả hai. Nếu một người đã mất, tự chuyển sang bản lặng hơn, ghi số năm bên nhau.",
  ANNIVERSARY: "Ngày ra phim, ra nhạc hoặc mốc lớn: bao nhiêu năm trước, tên phim hoặc album thật lớn và năm.",
  MEMORIAL: "Tưởng nhớ người đã mất: ảnh dịu màu, tên và năm sinh – năm mất màu trắng.",
};

const LAYOUT_COUNT = layoutIds.length;
const STYLE_COUNT = Object.keys(TREATMENT_DESCRIPTIONS_VI).length;

const PHOTO_LAYOUT_TEXTS = {
  vi: {
    btn: `${LAYOUT_COUNT} bố cục`,
    stylesTab: `${STYLE_COUNT} kiểu trình bày`,
    modalTitle: `${LAYOUT_COUNT} bố cục ảnh & Hiệu quả Page`,
    modalSub: "Thống kê 90 ngày (mốc đo 24h ±4h, xếp hạng khi ≥ 5 bài) · Nhấn vào ảnh mẫu để phóng to",
    filterAll: "Tất cả",
    filterLink: "Ưu tiên link",
    filterMeasured: "Đã đo",
    stylesHint: "AI tự chọn theo bài · Nhấn ảnh để phóng to",
    linkPriority: "Ưu tiên link",
    rankedBadge: "Đủ mẫu ≥5",
    albumSpec: "3–5 ảnh nguồn · Đăng rời",
    singleFileSpec: (sources: number) => `${sources} ảnh nguồn · 1 tệp · 4:5`,
    zoomHint: "Nhấn để phóng to ảnh mẫu",
    variantLeft: "Trái",
    variantRight: "Phải",
    variantTop: "Trên",
    variantBottom: "Dưới",
    kpiReachLabel: "Reach 24h",
    kpiLinkLabel: "Có link · CTR",
    kpiNoLinkLabel: "0-Link",
    postsCount: (n: number) => `${n} bài`,
    clicksCount: (clicksStr: string) => `${clicksStr} click`,
    clicksSub: (clicksStr: string, clickN: number) => `${clicksStr} click (${clickN} bài)`,
    emptyMeasured: "Chưa có bố cục nào có dữ liệu đo 24h trong 90 ngày qua.",
    close: "Đóng",
    locale: "vi-VN",
  },
  en: {
    btn: `${LAYOUT_COUNT} layouts`,
    stylesTab: `${STYLE_COUNT} visual styles`,
    modalTitle: `${LAYOUT_COUNT} Photo Layouts & Page Performance`,
    modalSub: "90-day stats (24h ±4h checkpoint, ranked at ≥ 5 posts) · Click any sample photo to zoom",
    filterAll: "All",
    filterLink: "Link priority",
    filterMeasured: "Measured",
    stylesHint: "AI selects per post · Click image to zoom",
    linkPriority: "Link priority",
    rankedBadge: "Ranked ≥5",
    albumSpec: "3–5 photos · Separate files",
    singleFileSpec: (sources: number) => `${sources} photo${sources > 1 ? "s" : ""} · 1 file · 4:5`,
    zoomHint: "Click to zoom sample image",
    variantLeft: "Left",
    variantRight: "Right",
    variantTop: "Top",
    variantBottom: "Bottom",
    kpiReachLabel: "24h Reach",
    kpiLinkLabel: "Link · CTR",
    kpiNoLinkLabel: "0-Link",
    postsCount: (n: number) => `${n} post${n === 1 ? "" : "s"}`,
    clicksCount: (clicksStr: string) => `${clicksStr} clicks`,
    clicksSub: (clicksStr: string, clickN: number) => `${clicksStr} clicks (${clickN})`,
    emptyMeasured: "No layouts have 24h measured posts in the last 90 days.",
    close: "Close",
    locale: "en-US",
  },
} as const;

function Sample({
  id,
  label,
  large = true,
  zoomTitle,
  onPreview,
}: {
  id: PreviewId;
  label: string;
  large?: boolean;
  zoomTitle?: string;
  onPreview?: (url: string) => void;
}) {
  const src = layoutPreviewPath(id);
  return (
    <Button
      variant={FB_VIA_UI.UNSTYLED}
      type={FB_VIA_UI.TYPE_BUTTON}
      title={zoomTitle || label}
      aria-label={label}
      onClick={() => onPreview?.(src)}
      className={cn(
        "studio-media-tile relative block shrink-0 self-center overflow-hidden rounded-xl border border-[var(--studio-border)] bg-slate-950/75 !p-0 cursor-zoom-in select-none",
        large ? "w-[124px] sm:w-[132px]" : "w-20",
      )}>
      <img
        src={src}
        alt={label}
        width={360}
        height={450}
        loading="lazy"
        className="block aspect-[4/5] w-full object-cover pointer-events-none"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-2 right-2 inline-flex h-6 w-6 items-center justify-center rounded-lg border border-white/25 bg-black/70 !text-white">
        <ZoomIn className="h-3.5 w-3.5" />
      </span>
    </Button>
  );
}

export function LayoutPreview({
  id,
  count,
  size = "md",
  lang = "vi",
  onPreview,
}: {
  id: LayoutId;
  count?: number;
  size?: "md" | "lg";
  lang?: "vi" | "en";
  onPreview?: (url: string) => void;
}) {
  const [standaloneUrl, setStandaloneUrl] = useState<string | null>(null);
  const uiLang = lang === "en" ? "en" : "vi";
  const label = layoutBrief(id, count, uiLang).name;
  const handlePreview = useCallback(
    (url: string) => {
      if (onPreview) {
        onPreview(url);
        return;
      }
      setStandaloneUrl(url);
    },
    [onPreview],
  );

  return (
    <>
      <Sample
        id={id}
        label={label}
        large={size === "lg"}
        zoomTitle={`${id} · ${label}`}
        onPreview={handlePreview}
      />
      {!onPreview && (
        <ImagePreviewModal
          imageUrl={standaloneUrl}
          currentLang={uiLang}
          onClose={() => setStandaloneUrl(null)}
        />
      )}
    </>
  );
}

export function LayoutLibrary({
  posts,
  buttonClass,
  lang = "vi",
}: {
  posts: readonly FacebookPost[];
  buttonClass: string;
  lang?: "vi" | "en";
}) {
  const [open, setOpen] = useState(false);
  const [stylesView, setStylesView] = useState(false);
  const [filterMode, setFilterMode] = useState<LayoutFilterMode>("all");
  const [activeVariants, setActiveVariants] = useState<{ L05: boolean; L06: boolean }>({
    L05: true,
    L06: false,
  });
  const [preview, setPreview] = useState<ImagePreviewState | null>(null);

  const uiLang = lang === "en" ? "en" : "vi";
  const tx = PHOTO_LAYOUT_TEXTS[uiLang];
  const dict = uiLang === "en" ? layoutsEn : layouts;
  const data = useMemo(() => (open ? layoutHistory(posts) : []), [open, posts]);

  const measuredCount = useMemo(() => data.filter((item) => item.n > 0).length, [data]);

  const filteredData = useMemo(() => {
    const predicates: Record<LayoutFilterMode, (item: (typeof data)[number]) => boolean> = {
      all: () => true,
      link: (item) => linkLayouts.includes(item.id),
      measured: (item) => item.n > 0,
    };
    return data.filter(predicates[filterMode]);
  }, [data, filterMode]);

  const layoutGalleryUrls = useMemo(
    () =>
      filteredData.flatMap((item) => {
        if (item.id === "L05" || item.id === "L06") {
          return activeVariants[item.id]
            ? [layoutPreviewPath(variants[item.id]), layoutPreviewPath(item.id)]
            : [layoutPreviewPath(item.id), layoutPreviewPath(variants[item.id])];
        }
        return [layoutPreviewPath(item.id)];
      }),
    [activeVariants, filteredData],
  );

  const treatmentEntries = useMemo(
    () => Object.entries(treatments) as Array<[Treatment, (typeof treatments)[Treatment]]>,
    [],
  );

  const styleGalleryUrls = useMemo(
    () => Array.from(new Set(treatmentEntries.map(([, [, , ref]]) => layoutPreviewPath(ref)))),
    [treatmentEntries],
  );

  const fmt = (v: number | null) =>
    v === null ? "—" : v.toLocaleString(tx.locale, { maximumFractionDigits: 2 });

  const openGalleryPreview = useCallback((url: string, urls: readonly string[]) => {
    setPreview({ url, urls });
  }, []);

  const handleCloseModal = useCallback(() => {
    setPreview(null);
    setOpen(false);
  }, []);

  return (
    <>
      <Button variant="unstyled" type="button" className={buttonClass} onClick={() => setOpen(true)}>
        <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
        <span>{tx.btn}</span>
      </Button>

      <Modal
        isOpen={open}
        onClose={handleCloseModal}
        maxWidth="max-w-5xl"
        bodyClassName="!p-0 flex flex-col overflow-hidden"
        title={
          <div className={S.MODAL_TITLE_WRAP}>
            <div className={S.MODAL_TITLE_ICON}>
              <LayoutGrid className={S.ICON_4} />
            </div>
            <div className={S.MIN_W_0_LEFT}>
              <div className={S.MODAL_TITLE_TEXT}>{tx.modalTitle}</div>
              <div className={S.MODAL_TITLE_SUB}>{tx.modalSub}</div>
            </div>
          </div>
        }
        footer={<>
          <a href={layoutGuidePath} download="layout-guide.png" className={cn(PS.BTN, "mr-auto no-underline")}>
            <Download className={S.ICON_3_5} />
            <span>{uiLang === "vi" ? "Tải ảnh mẫu cho AI" : "Download AI reference sheet"}</span>
          </a>
          <Button variant="primary" type="button" onClick={handleCloseModal}>
            <Check className={S.ICON_3_5} />
            <span>{tx.close}</span>
          </Button>
        </>}>
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 px-5 py-3 border-b border-[var(--studio-border)] bg-[var(--studio-surface-raised)]">
          <div className={PS.FILTER_GROUP}>
            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              aria-pressed={!stylesView}
              onClick={() => setStylesView(false)}
              className={cn(PS.FILTER_SEG_BASE, !stylesView ? PS.FILTER_SEG_ACTIVE : PS.FILTER_SEG_IDLE)}>
              <LayoutGrid className={PS.ICON_3_5} />
              <span>{tx.btn}</span>
            </Button>
            <Button
              variant={FB_VIA_UI.UNSTYLED}
              type={FB_VIA_UI.TYPE_BUTTON}
              aria-pressed={stylesView}
              onClick={() => setStylesView(true)}
              className={cn(PS.FILTER_SEG_BASE, stylesView ? PS.FILTER_SEG_ACTIVE : PS.FILTER_SEG_IDLE)}>
              <Sparkles className={PS.ICON_3_5} />
              <span>{tx.stylesTab}</span>
            </Button>
          </div>

          {!stylesView ? (
            <div className={PS.FILTER_GROUP}>
              {(
                [
                  { key: "all" as const, label: tx.filterAll, count: data.length },
                  { key: "link" as const, label: tx.filterLink, count: linkLayouts.length },
                  { key: "measured" as const, label: tx.filterMeasured, count: measuredCount },
                ] as const
              ).map((tab) => {
                const active = filterMode === tab.key;
                return (
                  <Button
                    key={tab.key}
                    variant={FB_VIA_UI.UNSTYLED}
                    type={FB_VIA_UI.TYPE_BUTTON}
                    aria-pressed={active}
                    onClick={() => setFilterMode(tab.key)}
                    className={cn(PS.FILTER_SEG_BASE, active ? PS.FILTER_SEG_ACTIVE : PS.FILTER_SEG_IDLE)}>
                    <span>{tab.label}</span>
                    <span className={PS.FILTER_COUNT}>{FB_VIA_UI.filterCount(tab.count)}</span>
                  </Button>
                );
              })}
            </div>
          ) : (
            <span className={PS.SUMMARY_PILL}>
              <ZoomIn className="h-3.5 w-3.5 text-[var(--studio-accent)] shrink-0" />
              <span>{tx.stylesHint}</span>
            </span>
          )}
        </div>

        <div
          className={cn(
            "flex-1 min-h-0 overflow-y-auto scrollbar-none p-4",
            !stylesView && filteredData.length === 0 && "flex flex-col",
          )}>
          {stylesView ? (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              {treatmentEntries.map(([key, [vi, en, ref, ruleEn]]) => {
                const titleText = uiLang === "vi" ? vi : en;
                const descText = uiLang === "vi" ? TREATMENT_DESCRIPTIONS_VI[key] : ruleEn;
                const imgUrl = layoutPreviewPath(ref);
                return (
                  <div
                    key={key}
                    className="flex flex-col justify-between gap-2.5 rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] p-3">
                    <div className="space-y-2.5">
                      <Button
                        variant={FB_VIA_UI.UNSTYLED}
                        type={FB_VIA_UI.TYPE_BUTTON}
                        title={`${titleText} · ${tx.zoomHint}`}
                        aria-label={titleText}
                        onClick={() => openGalleryPreview(imgUrl, styleGalleryUrls)}
                        className="studio-media-tile relative block w-full overflow-hidden rounded-xl border border-[var(--studio-border)] bg-slate-950/75 !p-0 cursor-zoom-in select-none">
                        <img
                          src={imgUrl}
                          alt={titleText}
                          width={360}
                          height={450}
                          loading="lazy"
                          className="block aspect-[4/5] w-full object-cover pointer-events-none"
                        />
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute bottom-2.5 right-2.5 inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/25 bg-black/70 !text-white">
                          <ZoomIn className="h-3.5 w-3.5" />
                        </span>
                      </Button>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <strong
                            className="text-[13px] font-extrabold text-[var(--studio-text)] truncate"
                            title={titleText}>
                            {titleText}
                          </strong>
                          <span className="inline-flex h-5 items-center rounded-md border border-[var(--studio-border)] bg-[var(--studio-surface)] px-1.5 font-mono text-[10px] font-bold text-[var(--studio-accent)] shrink-0">
                            {key}
                          </span>
                        </div>
                        <p
                          className="min-h-[38px] line-clamp-2 text-xs leading-[19px] text-[var(--studio-text-secondary)]"
                          title={descText}>
                          {descText}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : filteredData.length === 0 ? (
            <div className={PS.EMPTY_BOX}>
              <div className={PS.EMPTY_ICON_WRAP}>
                <BarChart3 className={PS.EMPTY_ICON} />
              </div>
              <p className={PS.EMPTY_TEXT}>{tx.emptyMeasured}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {filteredData.map(({ id, n, reach, clicks, clickN, ctr, ctrN, rate, rateN }) => {
                const brief = layoutBrief(id, 3, uiLang);
                const hasVariant = id === "L05" || id === "L06";
                const isAltVariant = hasVariant && activeVariants[id];
                const previewAssetId: PreviewId = hasVariant && isAltVariant ? variants[id] : id;
                const isLinkPreferred = linkLayouts.includes(id);
                const isRanked = (isLinkPreferred ? ctrN >= 5 : rateN >= 5) || ctrN >= 5 || rateN >= 5;
                const specText =
                  id === "L10" ? tx.albumSpec : tx.singleFileSpec(brief.sources);

                return (
                  <div
                    key={id}
                    className="flex items-stretch gap-3.5 rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] p-3">
                    <Sample
                      id={previewAssetId}
                      label={`${id} · ${dict[id][0]}`}
                      zoomTitle={`${id} · ${dict[id][0]} — ${tx.zoomHint}`}
                      large
                      onPreview={(url) => openGalleryPreview(url, layoutGalleryUrls)}
                    />

                    <div className="flex min-w-0 flex-1 flex-col justify-between gap-2.5">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 flex-nowrap min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
                            <span className="box-border inline-flex h-[24px] items-center rounded-md border border-[var(--studio-accent)]/35 bg-[var(--studio-accent-soft)] px-2 font-mono text-xs font-black leading-none text-[var(--studio-accent)] shrink-0">
                              {id}
                            </span>
                            <strong
                              className="text-[14px] font-extrabold text-[var(--studio-text)] truncate"
                              title={dict[id][0]}>
                              {dict[id][0]}
                            </strong>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {isLinkPreferred && (
                              <span className="box-border inline-flex h-[24px] items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/12 px-2 text-[10.5px] font-extrabold leading-none text-emerald-500">
                                <Link2 className="h-3 w-3 shrink-0" />
                                <span>{tx.linkPriority}</span>
                              </span>
                            )}
                            {isRanked && (
                              <span className="box-border inline-flex h-[24px] items-center rounded-md border border-amber-500/35 bg-amber-500/12 px-2 text-[10.5px] font-extrabold leading-none text-amber-500">
                                {tx.rankedBadge}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-1.5 h-[24px] min-h-[24px] max-h-[24px]">
                          <span className="box-border inline-flex h-[24px] items-center rounded-md border border-[var(--studio-border)] bg-[var(--studio-surface)] px-2 text-[11px] font-semibold text-[var(--studio-text-secondary)] truncate">
                            {specText}
                          </span>

                          {hasVariant && (
                            <div className="fb-segmented-bar box-border inline-flex h-[24px] items-stretch overflow-hidden rounded-md border border-[var(--studio-border)] bg-[var(--studio-surface)] p-0">
                              {[false, true].map((alt) => {
                                const selected = isAltVariant === alt;
                                const vLabel =
                                  id === "L05"
                                    ? alt
                                      ? tx.variantRight
                                      : tx.variantLeft
                                    : alt
                                      ? tx.variantBottom
                                      : tx.variantTop;
                                return (
                                  <Button
                                    key={String(alt)}
                                    variant={FB_VIA_UI.UNSTYLED}
                                    type={FB_VIA_UI.TYPE_BUTTON}
                                    aria-pressed={selected}
                                    onClick={() =>
                                      setActiveVariants((prev) => ({
                                        ...prev,
                                        [id]: alt,
                                      }))
                                    }
                                    className={cn(
                                      "btn-tag inline-flex items-center justify-center px-2 text-[10.5px] font-extrabold !h-full !min-h-0 !max-h-full !border-0 cursor-pointer",
                                      selected
                                        ? "bg-[var(--studio-primary)] text-[var(--studio-on-primary)]"
                                        : "bg-transparent text-[var(--studio-text-muted)]",
                                    )}>
                                    {vLabel}
                                  </Button>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        <p
                          className="min-h-[38px] line-clamp-2 text-xs leading-[19px] text-[var(--studio-text-secondary)]"
                          title={dict[id][2]}>
                          {dict[id][2]}
                        </p>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 pt-1.5 border-t border-[var(--studio-border)]/65">
                        <div className="rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] px-2 py-1.5 min-w-0">
                          <div className="text-[10px] font-semibold text-[var(--studio-text-muted)] truncate">
                            {tx.kpiReachLabel}
                          </div>
                          <div className="mt-0.5 flex items-baseline justify-between gap-1 font-mono text-[11px]">
                            <span className="font-extrabold text-[var(--studio-text)]">{fmt(reach)}</span>
                            <span className="text-[10px] text-[var(--studio-text-muted)]">{tx.postsCount(n)}</span>
                          </div>
                        </div>

                        <div className="rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] px-2 py-1.5 min-w-0">
                          <div className="text-[10px] font-semibold text-[var(--studio-text-muted)] truncate">
                            {tx.kpiLinkLabel}
                          </div>
                          <div className="mt-0.5 flex items-baseline justify-between gap-1 font-mono text-[11px]">
                            <span className="font-extrabold text-[var(--studio-text)]">
                              {ctr === null ? "—" : `${fmt(ctr)}%`}
                            </span>
                            <span className="text-[10px] text-[var(--studio-text-muted)] truncate" title={tx.clicksSub(fmt(clicks), clickN)}>
                              {tx.clicksCount(fmt(clicks))}
                            </span>
                          </div>
                        </div>

                        <div className="rounded-lg border border-[var(--studio-border)] bg-[var(--studio-surface)] px-2 py-1.5 min-w-0">
                          <div className="text-[10px] font-semibold text-[var(--studio-text-muted)] truncate">
                            {tx.kpiNoLinkLabel}
                          </div>
                          <div className="mt-0.5 flex items-baseline justify-between gap-1 font-mono text-[11px]">
                            <span className="font-extrabold text-[var(--studio-text)]">
                              {rate === null ? "—" : `${fmt(rate)}%`}
                            </span>
                            <span className="text-[10px] text-[var(--studio-text-muted)]">{tx.postsCount(rateN)}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Modal>

      <ImagePreviewModal
        imageUrl={preview?.url ?? null}
        images={preview?.urls}
        currentLang={uiLang}
        onClose={() => setPreview(null)}
      />
    </>
  );
}
