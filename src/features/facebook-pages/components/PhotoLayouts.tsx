import { useMemo, useState } from "react";
import { Camera, Images, Layers, Newspaper, Quote, Sparkles, UserSquare2 } from "lucide-react";
import type { FacebookPost } from "../../../types/facebookVia";
import { Button } from "../../../components/ui/Button.js";
import { Modal } from "../../../components/ui/Modal.js";
import { layoutBrief, layoutHistory, layouts, linkLayouts, type LayoutId } from "../lib/photoLayouts.js";

const SINGLE_META: Partial<Record<LayoutId, { tag: string; kind: "portrait" | "wide" | "quote" | "news" | "doc" }>> = {
  L01: { tag: "Cận mặt", kind: "portrait" },
  L02: { tag: "Toàn cảnh", kind: "wide" },
  L11: { tag: "Trích dẫn", kind: "quote" },
  L12: { tag: "Tin nóng", kind: "news" },
  L15: { tag: "Tư liệu", kind: "doc" },
};

function SingleGlyph({ kind }: { kind: "portrait" | "wide" | "quote" | "news" | "doc" }) {
  if (kind === "portrait") return <UserSquare2 className="h-4 w-4 text-[var(--studio-accent)]" />;
  if (kind === "quote") return <Quote className="h-4 w-4 text-[var(--studio-accent)]" />;
  if (kind === "news") return <Newspaper className="h-4 w-4 text-[var(--studio-accent)]" />;
  if (kind === "doc") return <Sparkles className="h-4 w-4 text-[var(--studio-accent)]" />;
  return <Camera className="h-4 w-4 text-[var(--studio-accent)]" />;
}

export function LayoutPreview({ id, count }: { id: LayoutId; count?: number }) {
  const { name, sources, files } = layoutBrief(id, count);
  const rows = layouts[id][1].split("/");
  const areas = rows.map((row) => '"' + row.split("").join(" ") + '"').join(" ");
  const cells = Array.from(new Set(rows.join("")));
  const album = id === "L10";
  const inset = id === "L14";
  const single = SINGLE_META[id];
  const footerText = album ? `${sources} ảnh rời` : `${sources} ảnh · ${files} tệp`;

  return (
    <div
      aria-label={name}
      role="img"
      className="flex w-[94px] shrink-0 select-none flex-col gap-1.5 rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] p-1.5"
    >
      <div className="flex items-center justify-between gap-1 px-0.5 leading-none">
        <span className="text-[10px] font-extrabold text-[var(--studio-accent)]">{id}</span>
        <span className="text-[10px] font-semibold text-[var(--studio-text-muted)]">{album ? "Album" : "4:5"}</span>
      </div>

      <div
        className="relative grid aspect-[4/5] w-full gap-1 overflow-hidden rounded-lg border border-[var(--studio-border)] bg-[var(--studio-page)] p-1"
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
                className="absolute rounded-md border"
                style={{
                  width: "70%",
                  height: "72%",
                  left: `${7 + layer * 8}%`,
                  top: `${6 + layer * 7}%`,
                  background:
                    layer === 2
                      ? "color-mix(in srgb, var(--studio-accent) 22%, var(--studio-surface))"
                      : "color-mix(in srgb, var(--studio-text) 8%, var(--studio-surface))",
                  borderColor:
                    layer === 2
                      ? "color-mix(in srgb, var(--studio-accent) 70%, transparent)"
                      : "color-mix(in srgb, var(--studio-text) 24%, transparent)",
                }}
              />
            ))}
            <span className="relative z-10 mt-2 ml-2 inline-flex flex-col items-center gap-0.5 text-[var(--studio-accent)]">
              <Images className="h-3.5 w-3.5" />
              <span className="text-[10px] font-extrabold leading-none text-[var(--studio-text)]">{sources} tệp</span>
            </span>
          </div>
        ) : (
          cells.map((cell, i) => {
            const isPrimary = i === 0;
            const gridAreaVal = id === "L05" ? (i === 0 ? "1 / 1 / 3 / 2" : i === 1 ? "1 / 2 / 2 / 3" : "2 / 2 / 3 / 3") : cell;
            const slotLabel =
              id === "L13"
                ? i === 0
                  ? "Xưa"
                  : "Nay"
                : cells.length <= 2 && rows.length === 2 && rows[0].length === 1
                  ? `Ảnh ${i + 1}`
                  : cells.length === 9
                    ? cell
                    : String(i + 1);

            return (
              <span
                key={cell}
                className="flex flex-col items-center justify-center gap-1 overflow-hidden rounded-[5px] border px-0.5 text-center"
                style={{
                  background: isPrimary
                    ? "color-mix(in srgb, var(--studio-accent) 20%, var(--studio-surface))"
                    : "color-mix(in srgb, var(--studio-text) 9%, var(--studio-surface))",
                  borderColor: isPrimary
                    ? "color-mix(in srgb, var(--studio-accent) 62%, transparent)"
                    : "color-mix(in srgb, var(--studio-text) 26%, transparent)",
                  color: isPrimary ? "var(--studio-accent)" : "var(--studio-text-secondary)",
                  ...(inset
                    ? i > 0
                      ? {
                          position: "absolute",
                          right: 5,
                          bottom: 5,
                          width: "44%",
                          height: "42%",
                          boxShadow: "0 2px 8px rgba(0,0,0,0.45)",
                          background: "var(--studio-surface-raised)",
                          borderColor: "color-mix(in srgb, var(--studio-accent) 70%, transparent)",
                          color: "var(--studio-text)",
                        }
                      : { width: "100%", height: "100%" }
                    : id === "L05"
                      ? { gridArea: gridAreaVal }
                      : { gridArea: cell }),
                }}
              >
                {single ? (
                  <>
                    <SingleGlyph kind={single.kind} />
                    <span className="max-w-full truncate text-[10px] font-bold leading-tight text-[var(--studio-text)]">
                      {single.tag}
                    </span>
                  </>
                ) : (
                  <span className="max-w-full truncate text-[10px] font-extrabold leading-none text-[var(--studio-text)]">
                    {slotLabel}
                  </span>
                )}
              </span>
            );
          })
        )}

        {id === "L12" && (
          <span className="pointer-events-none absolute inset-x-1 bottom-1 rounded bg-black/75 py-0.5 text-center text-[9px] font-bold leading-none text-[var(--studio-primary)]">
            Tiêu đề
          </span>
        )}
      </div>

      <span className="truncate text-center text-[10px] font-semibold leading-none text-[var(--studio-text-secondary)]">
        {footerText}
      </span>
    </div>
  );
}

export function LayoutLibrary({ posts, buttonClass }: { posts: readonly FacebookPost[]; buttonClass: string }) {
  const [open, setOpen] = useState(false);
  const data = useMemo(() => (open ? layoutHistory(posts) : []), [open, posts]);
  const fmt = (v: number | null) => (v === null ? "—" : v.toLocaleString("vi-VN", { maximumFractionDigits: 2 }));
  return (
    <>
      <Button variant="unstyled" type="button" className={buttonClass} onClick={() => setOpen(true)}>
        <Layers className="h-3.5 w-3.5 shrink-0" />
        <span>15 bố cục ảnh</span>
      </Button>
      <Modal isOpen={open} onClose={() => setOpen(false)} title="Bố cục ảnh và hiệu quả trên Page" maxWidth="max-w-5xl">
        <div className="space-y-3.5 text-sm">
          <div className="rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] p-3 text-xs leading-relaxed text-[var(--studio-text-secondary)] space-y-1">
            <p>AI đề xuất bố cục trong kế hoạch. Tab Bài viết hiển thị nhãn khi nội dung khớp duy nhất với một đề xuất. Thống kê chỉ dùng bố cục đã ghi nhận hoặc album được nhận diện từ Facebook và 3–5 ảnh trên máy.</p>
            <p className="text-[var(--studio-text-muted)]">Bài đăng trong 90 ngày, có lần đo gần nhất từ 24 giờ đến 7 ngày sau đăng. Xếp hạng khi có ít nhất 5 bài cùng mục tiêu. Dấu — là thiếu dữ liệu.</p>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {data.map(({ id, n, reach, clicks, clickN, ctr, ctrN, rate, rateN }) => (
              <div key={id} className="flex items-start gap-3.5 rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] p-3.5">
                <LayoutPreview id={id} />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="text-sm font-extrabold text-[var(--studio-text)]">
                      {id} · {layouts[id][0]}
                    </strong>
                    {linkLayouts.includes(id) && (
                      <span className="inline-flex h-6 items-center rounded-md border border-[var(--studio-border)] bg-[var(--studio-accent-soft)] px-2 text-[10px] font-bold leading-none text-[var(--studio-accent)]">
                        Ưu tiên link
                      </span>
                    )}
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--studio-text-secondary)]">{layouts[id][2]}</p>
                  <div className="space-y-0.5 pt-0.5 text-[11px] text-[var(--studio-text-muted)]">
                    <p>
                      {n} bài · Tiếp cận trung vị <span className="font-bold text-[var(--studio-text)]">{fmt(reach)}</span>
                    </p>
                    <p>
                      Có link · {fmt(clicks)} lượt nhấp ({clickN} bài) · CTR {ctr === null ? "—" : fmt(ctr) + "%"} ({ctrN} bài)
                    </p>
                    <p>
                      Không link · Tương tác trung vị {rate === null ? "—" : fmt(rate) + "%"} ({rateN} bài)
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </Modal>
    </>
  );
}
