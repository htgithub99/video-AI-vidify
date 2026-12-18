import { useMemo, useState } from "react";
import { Camera, FileText, Images, Layers, Newspaper, Quote, UserSquare2 } from "lucide-react";
import type { FacebookPost } from "../../../types/facebookVia";
import { Button } from "../../../components/ui/Button.js";
import { Modal } from "../../../components/ui/Modal.js";
import { layoutBrief, layoutHistory, layouts, layoutsEn, linkLayouts, type LayoutId } from "../lib/photoLayouts.js";

const PHOTO_LAYOUT_TEXTS = {
  vi: {
    btn: "15 bố cục ảnh",
    modalTitle: "Bố cục ảnh và hiệu quả trên Page",
    note1:
      "AI đề xuất bố cục trong kế hoạch. Tab Bài viết hiển thị nhãn khi nội dung khớp duy nhất với một đề xuất. Thống kê chỉ dùng bố cục đã ghi nhận hoặc album được nhận diện từ Facebook và 3–5 ảnh trên máy.",
    note2:
      "Bài đăng trong 90 ngày, có lần đo gần nhất từ 24 giờ đến 7 ngày sau đăng. Xếp hạng khi có ít nhất 5 bài cùng mục tiêu. Dấu — là thiếu dữ liệu.",
    linkPriority: "Ưu tiên link",
    albumSpec: "3–5 ảnh nguồn · Đăng rời từng ảnh",
    singleFileSpec: (sources: number) => `${sources} ảnh nguồn · 1 tệp · 4:5 (1080×1350)`,
    reachPrefix: (n: number) => `${n} bài · Tiếp cận trung vị `,
    linkStats: (clicksStr: string, clickN: number, ctrStr: string, ctrN: number) =>
      `Có link · ${clicksStr} lượt nhấp (${clickN} bài) · CTR ${ctrStr} (${ctrN} bài)`,
    noLinkStats: (rateStr: string, rateN: number) => `Không link · Tương tác trung vị ${rateStr} (${rateN} bài)`,
    locale: "vi-VN",
  },
  en: {
    btn: "15 photo layouts",
    modalTitle: "Photo Layouts & Page Performance",
    note1:
      "AI proposes photo layouts in the daily plan. The Posts tab shows a layout badge when a post caption uniquely matches a proposal. Statistics only include confirmed layouts or 3–5 photo albums detected on Facebook and disk.",
    note2:
      "Includes posts from the last 90 days measured between 24h and 7d after publishing. Ranked once a layout reaches ≥ 5 measured posts. Dash (—) indicates insufficient data.",
    linkPriority: "Link priority",
    albumSpec: "3–5 source photos · Separate files",
    singleFileSpec: (sources: number) => `${sources} source photo${sources > 1 ? "s" : ""} · 1 file · 4:5 (1080×1350)`,
    reachPrefix: (n: number) => `${n} post${n === 1 ? "" : "s"} · Median reach `,
    linkStats: (clicksStr: string, clickN: number, ctrStr: string, ctrN: number) =>
      `With link · ${clicksStr} clicks (${clickN} posts) · CTR ${ctrStr} (${ctrN} posts)`,
    noLinkStats: (rateStr: string, rateN: number) => `No link · Median engagement ${rateStr} (${rateN} posts)`,
    locale: "en-US",
  },
} as const;

type SingleKind = "portrait" | "wide" | "quote" | "news" | "doc";

const SINGLE_KIND: Partial<Record<LayoutId, SingleKind>> = {
  L01: "portrait",
  L02: "wide",
  L11: "quote",
  L12: "news",
  L15: "doc",
};

function SingleGlyph({ kind, large }: { kind: SingleKind; large: boolean }) {
  const cls = `${large ? "h-7 w-7" : "h-6 w-6"} text-[var(--studio-accent)]`;
  if (kind === "portrait") return <UserSquare2 className={cls} />;
  if (kind === "quote") return <Quote className={cls} />;
  if (kind === "news") return <Newspaper className={cls} />;
  if (kind === "doc") return <FileText className={cls} />;
  return <Camera className={cls} />;
}

export function LayoutPreview({
  id,
  count,
  size = "md",
  lang = "vi",
}: {
  id: LayoutId;
  count?: number;
  size?: "md" | "lg";
  lang?: "vi" | "en";
}) {
  const { name, sources } = layoutBrief(id, count, lang);
  const rows = layouts[id][1].split("/");
  const areas = rows.map((row) => '"' + row.split("").join(" ") + '"').join(" ");
  const cells = Array.from(new Set(rows.join(""))).sort();
  const album = id === "L10";
  const inset = id === "L14";
  const singleKind = SINGLE_KIND[id];
  const isLarge = size === "lg";
  const sizeCls = isLarge ? "w-[112px] min-h-[140px] self-stretch" : "w-[80px] min-h-[100px] self-stretch";

  return (
    <div
      aria-label={name}
      role="img"
      className={`relative grid ${sizeCls} shrink-0 select-none gap-[4px] overflow-hidden !rounded-[9px] border-[1.5px] border-[var(--studio-border)] bg-[var(--studio-page)] p-[5px]`}
      style={
        album || inset
          ? {}
          : {
              gridTemplateAreas: areas,
              gridTemplateRows: `repeat(${rows.length}, minmax(0, 1fr))`,
              gridTemplateColumns: id === "L05" ? "56fr 44fr" : `repeat(${rows[0].length}, minmax(0, 1fr))`,
            }
      }
    >
      {album ? (
        <div className="relative flex h-full w-full items-center justify-center">
          {[0, 1, 2].map((layer) => (
            <span
              key={layer}
              className="absolute !rounded-[5px] border-[1.5px]"
              style={{
                width: "72%",
                height: "74%",
                left: `${6 + layer * 8}%`,
                top: `${5 + layer * 7}%`,
                background:
                  layer === 2
                    ? "color-mix(in srgb, var(--studio-accent) 24%, var(--studio-surface))"
                    : "color-mix(in srgb, var(--studio-text) 10%, var(--studio-surface))",
                borderColor:
                  layer === 2
                    ? "color-mix(in srgb, var(--studio-accent) 78%, transparent)"
                    : "color-mix(in srgb, var(--studio-text) 30%, transparent)",
              }}
            />
          ))}
          <span className="relative z-10 mt-2.5 ml-2.5 inline-flex flex-col items-center justify-center gap-0.5 text-[var(--studio-accent)]">
            <Images className={isLarge ? "h-5 w-5" : "h-[18px] w-[18px]"} />
            <span className="text-[11px] leading-none font-extrabold text-[var(--studio-text)]">{sources}</span>
          </span>
        </div>
      ) : (
        cells.map((cell, i) => {
          const isPrimary = i === 0;
          const gridAreaVal = id === "L05" ? (i === 0 ? "1 / 1 / 3 / 2" : i === 1 ? "1 / 2 / 2 / 3" : "2 / 2 / 3 / 3") : cell;

          return (
            <span
              key={cell}
              className="flex items-center justify-center overflow-hidden !rounded-[5px] border-[1.5px] text-center"
              style={{
                background: isPrimary
                  ? "color-mix(in srgb, var(--studio-accent) 24%, var(--studio-surface))"
                  : "color-mix(in srgb, var(--studio-text) 12%, var(--studio-surface-raised))",
                borderColor: isPrimary
                  ? "color-mix(in srgb, var(--studio-accent) 76%, transparent)"
                  : "color-mix(in srgb, var(--studio-text) 34%, transparent)",
                ...(inset
                  ? i > 0
                    ? {
                        position: "absolute",
                        right: 7,
                        bottom: 7,
                        width: "44%",
                        height: "40%",
                        background: "var(--studio-surface-raised)",
                        borderColor: "color-mix(in srgb, var(--studio-accent) 82%, transparent)",
                      }
                    : { width: "100%", height: "100%" }
                  : id === "L05"
                    ? { gridArea: gridAreaVal }
                    : { gridArea: cell }),
              }}
            >
              {singleKind ? (
                <SingleGlyph kind={singleKind} large={isLarge} />
              ) : (
                <span
                  className={`font-sans leading-none font-extrabold ${
                    cells.length >= 9 ? "text-[11px]" : cells.length >= 5 ? "text-xs" : "text-sm"
                  } ${isPrimary ? "text-[var(--studio-accent)]" : "text-[var(--studio-text)]"}`}
                >
                  {i + 1}
                </span>
              )}
            </span>
          );
        })
      )}

      {id === "L12" && (
        <span className="pointer-events-none absolute inset-x-[7px] bottom-[7px] h-[13px] !rounded-[3px] bg-[var(--studio-primary)]/90" />
      )}
    </div>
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
  const uiLang = lang === "en" ? "en" : "vi";
  const tx = PHOTO_LAYOUT_TEXTS[uiLang];
  const dict = uiLang === "en" ? layoutsEn : layouts;
  const data = useMemo(() => (open ? layoutHistory(posts) : []), [open, posts]);
  const fmt = (v: number | null) => (v === null ? "—" : v.toLocaleString(tx.locale, { maximumFractionDigits: 2 }));
  return (
    <>
      <Button variant="unstyled" type="button" className={buttonClass} onClick={() => setOpen(true)}>
        <Layers className="h-3.5 w-3.5 shrink-0" />
        <span>{tx.btn}</span>
      </Button>
      <Modal isOpen={open} onClose={() => setOpen(false)} title={tx.modalTitle} maxWidth="max-w-5xl">
        <div className="space-y-3.5 text-sm">
          <div className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] p-3 text-xs leading-relaxed text-[var(--studio-text-secondary)] space-y-1">
            <p>{tx.note1}</p>
            <p className="text-[var(--studio-text-muted)]">{tx.note2}</p>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {data.map(({ id, n, reach, clicks, clickN, ctr, ctrN, rate, rateN }) => {
              const brief = layoutBrief(id, 3, uiLang);
              return (
                <div key={id} className="flex items-stretch gap-4 rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] p-3.5">
                  <LayoutPreview id={id} size="lg" lang={uiLang} />
                  <div className="flex min-w-0 flex-1 flex-col justify-between gap-1 py-0.5">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex h-[22px] items-center !rounded-[5px] border border-[var(--studio-border)] bg-[var(--studio-accent-soft)] px-1.5 text-xs font-extrabold leading-none text-[var(--studio-accent)]">
                          {id}
                        </span>
                        <strong className="text-sm font-extrabold text-[var(--studio-text)]">{dict[id][0]}</strong>
                        {linkLayouts.includes(id) && (
                          <span className="inline-flex h-[22px] items-center !rounded-[5px] border border-[var(--studio-border)] bg-[var(--studio-surface)] px-2 text-[10px] font-bold leading-none text-[var(--studio-accent)]">
                            {tx.linkPriority}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-semibold text-[var(--studio-text-muted)]">
                        {id === "L10" ? tx.albumSpec : tx.singleFileSpec(brief.sources)}
                      </p>
                      <p className="text-xs leading-snug text-[var(--studio-text-secondary)]">{dict[id][2]}</p>
                    </div>
                    <div className="space-y-0.5 border-t border-[var(--studio-border)]/60 pt-1.5 text-[11px] text-[var(--studio-text-muted)]">
                      <p>
                        {tx.reachPrefix(n)}
                        <span className="font-bold text-[var(--studio-text)]">{fmt(reach)}</span>
                      </p>
                      <p>{tx.linkStats(fmt(clicks), clickN, ctr === null ? "—" : fmt(ctr) + "%", ctrN)}</p>
                      <p>{tx.noLinkStats(rate === null ? "—" : fmt(rate) + "%", rateN)}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </Modal>
    </>
  );
}
