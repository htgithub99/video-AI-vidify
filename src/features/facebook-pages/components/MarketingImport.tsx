import { useRef, useState } from "react";
import { Check, ChevronDown, ChevronUp, FileSpreadsheet, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button, StudioTextarea } from "../../../shared/ui/index.js";
import { FB_VIA_ROUTES } from "../../../constants/facebookVia.js";
import { cn } from "../../../lib/utils.js";
import type { FacebookPost as Post, WebOutcome } from "../../../types/facebookVia.js";
import { requestFacebookViaApi } from "../services/facebookViaApi.js";

const CSV_ALLOWED_METRIC_KEYS = ["clicks", "impressions", "sessions", "views", "revenue"] as const;
type CsvMetricKey = (typeof CSV_ALLOWED_METRIC_KEYS)[number];
const CSV_HEADER_TEMPLATE = "utm_content,clicks,impressions,sessions,views,revenue";

// Parse CSV or TSV rows matched against posted items' saved UTM campaign ID.
export function parseWebRows(text: string, posts: Post[]) {
  const lines = text
    .trimEnd()
    .split(/\r?\n/)
    .filter((line) => line.trim() && !line.trimStart().startsWith("#"));
  const delimiter = lines[0]?.includes("\t") ? "\t" : ",";
  const headers = (lines.shift() || "").split(delimiter).map((v) => v.trim().toLowerCase());

  if (
    headers[0] !== "utm_content" ||
    headers.length < 2 ||
    headers.slice(1).some((key) => !CSV_ALLOWED_METRIC_KEYS.includes(key as CsvMetricKey)) ||
    new Set(headers).size !== headers.length
  ) {
    throw new Error("Kiểm tra tiêu đề cột theo mẫu: " + CSV_HEADER_TEMPLATE);
  }
  if (!lines.length) {
    throw new Error("Chưa có dòng dữ liệu hợp lệ.");
  }

  const usedUtmSet = new Set<string>();
  return lines.map((line, idx) => {
    const values = line.split(delimiter).map((v) => v.trim());
    const [utmId] = values;
    const matches = posts.filter((p) => p.metrics.web?.campaign === utmId && p.status === "posted");
    if (!utmId || matches.length !== 1 || usedUtmSet.has(utmId) || values.length !== headers.length) {
      throw new Error(`Dòng ${idx + 2}: thiếu cột, trùng hoặc chưa khớp duy nhất với UTM đã lưu.`);
    }
    usedUtmSet.add(utmId);

    const post = matches[0];
    const web: WebOutcome = { ...post.metrics.web };
    const changes = values.slice(1).flatMap((rawVal, colIdx) => {
      if (!rawVal) return [];
      const key = headers[colIdx + 1] as CsvMetricKey;
      const numVal = Number(rawVal);
      if (!/^\d+(\.\d+)?$/.test(rawVal) || !Number.isFinite(numVal) || (key !== "revenue" && !Number.isSafeInteger(numVal))) {
        throw new Error(`Số không hợp lệ ở dòng ${idx + 2} (${key}).`);
      }
      const prevLabel = web[key] ?? "—";
      web[key] = numVal;
      return [`${key}: ${prevLabel} → ${rawVal}`];
    });

    if (!changes.length) {
      throw new Error(`Dòng ${idx + 2} không có số liệu thay đổi.`);
    }
    return { post, web, changes };
  });
}

export function MarketingImport({ posts, onUpdate }: { posts: Post[]; onUpdate: (p: Post) => void }) {
  const [expanded, setExpanded] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  let parsedRows: ReturnType<typeof parseWebRows> = [];
  let parseError = "";
  if (text.trim()) {
    try {
      parsedRows = parseWebRows(text, posts);
    } catch (err) {
      parseError = (err as Error).message;
    }
  }

  const handleApplyImport = async () => {
    if (!parsedRows.length || busy) return;
    setBusy(true);
    let completed = 0;
    try {
      await parsedRows.reduce<Promise<void>>(async (prevPromise, { post, web }) => {
        await prevPromise;
        const updated = await requestFacebookViaApi<Post>(
          FB_VIA_ROUTES.postItem(post.viaId, post.id),
          FB_VIA_ROUTES.METHOD_PUT,
          { web },
        );
        onUpdate(updated);
        completed += 1;
      }, Promise.resolve());
      setText("");
      const okMsg = `Đã cập nhật ${completed} bài theo UTM.`;
      setMessage(okMsg);
      toast.success(okMsg);
    } catch {
      const errMsg = `Dừng sau ${completed}/${parsedRows.length} bài. Kiểm tra kết nối và thử lại.`;
      setMessage(errMsg);
      toast.error(errMsg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface)] p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <FileSpreadsheet className="h-4 w-4 shrink-0 text-[var(--studio-accent)]" />
          <span className="truncate text-xs font-extrabold text-[var(--studio-text)]">
            Nhập nhanh nhiều bài theo UTM (CSV / Excel)
          </span>
        </div>
        <Button variant="outline" type="button" onClick={() => setExpanded((prev) => !prev)}>
          <span>{expanded ? "Thu gọn" : "Mở nhập CSV"}</span>
          {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </Button>
      </div>

      {expanded && (
        <div className="space-y-3 pt-1 border-t border-[var(--studio-border)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <code className="box-border inline-flex h-10 items-center rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] px-3 font-mono text-xs text-[var(--studio-accent)]">
              {CSV_HEADER_TEMPLATE}
            </code>
            <input
              ref={fileInputRef}
              aria-label="Chọn CSV"
              type="file"
              accept=".csv,.tsv"
              disabled={busy}
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file) {
                  setMessage("");
                  setText(await file.text());
                }
                e.target.value = "";
              }}
            />
            <Button variant="outline" type="button" disabled={busy} onClick={() => fileInputRef.current?.click()}>
              <Upload className="h-3.5 w-3.5 text-[var(--studio-accent)]" />
              <span>Chọn tệp CSV / TSV</span>
            </Button>
          </div>

          <StudioTextarea
            aria-label="Dữ liệu CSV"
            rows={4}
            disabled={busy}
            value={text}
            placeholder={`${CSV_HEADER_TEMPLATE}\nfb_12,180,4200,155,290,1.85`}
            className="w-full font-mono text-xs"
            onChange={(e) => {
              setText(e.target.value);
              setMessage("");
            }}
          />

          {(message || parseError) && (
            <p
              role="status"
              className={cn(
                "rounded-xl border px-3 py-2 text-xs font-semibold",
                parseError
                  ? "border-rose-500/40 bg-rose-500/10 text-rose-300"
                  : "border-emerald-500/35 bg-emerald-500/10 text-emerald-300",
              )}>
              {parseError || message}
            </p>
          )}

          {parsedRows.length > 0 && (
            <div className="space-y-2">
              <div className="max-h-36 overflow-y-auto rounded-xl border border-[var(--studio-border)] bg-[var(--studio-surface-raised)] p-2.5 space-y-1">
                {parsedRows.map(({ post, changes }) => (
                  <p key={post.id} className="font-mono text-xs text-[var(--studio-text-secondary)]">
                    <span className="font-bold text-[var(--studio-text)]">{`#${String(post.order).padStart(3, "0")}`}</span>
                    {` · ${changes.join(" · ")}`}
                  </p>
                ))}
              </div>
              <div className="flex justify-end">
                <Button variant="primary" type="button" isLoading={busy} disabled={busy} onClick={() => void handleApplyImport()}>
                  <Check className="h-3.5 w-3.5" />
                  <span>{`Cập nhật ${parsedRows.length} bài`}</span>
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
