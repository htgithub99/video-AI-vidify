import type { FacebookPost, PageGrowthMode } from "../../../types/facebookVia.js";
import { checkpoint, features } from "./smartScan.js";
import { isLink, linkType, median, period, published } from "./marketingAnalytics.js";
import { captionTags } from "./pageHashtags.js";
import { pageCaption } from "./pageCaption.js";
import { planTimes, minuteOf, spacing } from "./postingWindows.js";

export const editorialGoals: Record<PageGrowthMode, string> = {
  auto: "Chọn góc theo phản hồi cùng tuổi của chính Page. Thiếu mẫu thì thử một giả thuyết.",
  launch: "Giúp người mới nhận ra sở thích chung. Mỗi bài thử một động cơ khác nhau, không đòi hỏi biết lịch sử Page.",
  recovery: "Gợi lại một chủ đề từng có bình luận, đổi câu hỏi và chi tiết mở đầu.",
  growth: "Cho người mới đủ bối cảnh, ưu tiên chi tiết hữu ích hoặc cảm xúc đáng chia sẻ.",
  traffic: "Trả lời ý chính ngay trên Page. Blog bổ sung bằng chứng hoặc diễn biến, không giấu đáp án.",
  steady: "Giữ giọng quen thuộc và chủ đề ổn định, mỗi lần chỉ thử thay một yếu tố.",
  link_push: "Trả lời giá trị chính ngay trên Page rồi dùng hai bài web để mở rộng chủ đề và đo traffic. Mỗi bài link phải có một câu hỏi dễ trả lời để kéo bình luận và một lợi ích cụ thể khiến người đọc muốn mở bài blog.",
};

export function captionRange(strategy: string, launch: boolean, context: boolean): [number, number] {
  switch (strategy) {
    case "Engagement":
      return context ? [30, 50] : [10, 30];
    case "Hybrid":
      return [22, 50];
    case "Golden Storytelling":
      return [180, 320];
    default:
      return launch ? [50, 100] : [80, 180];
  }
}

// Only adjust established windows when both candidate hours have comparable measurements.
export function pageTimes(total: number, date: string, now: number, posts: readonly FacebookPost[],busy:readonly number[]=[],zone?:string,preferredGap=spacing) {
  const defaults = planTimes(total, date, now,busy,undefined,zone,preferredGap);
  const start = Date.parse(date + "T00:00:00+07:00");
  const bins = new Map<number, number[]>();
  for (const p of period(posts, 30, now)) {
    const a = checkpoint(p, 24, now);
    if (!a || linkType(p)!=="0-Link") continue;
    const h = new Date(published(p) + 25200000).getUTCHours();
    const scores = bins.get(h) ?? [];
    scores.push(a.comments + a.shares + a.reactions);
    bins.set(h, scores);
  }
  const score = (h: number) => ((bins.get(h)?.length ?? 0) >= 5 ? median(bins.get(h)!) : null);
  const preferred=defaults.map((t) => {
    const h = Number(t.slice(0, 2));
    const baseline = score(h);
    if (baseline == null) return t;
    let best = h;
    for (const k of [h - 1, h + 1]) {
      if (k < 7 || k > 23 || start + k * 3600000 <= now || (score(k) ?? -1) <= score(best)!) continue;
      best = k;
    }
    return String(best).padStart(2, "0") + t.slice(2);
  });
  if(preferred.every((time,i)=>time===defaults[i])) return defaults;
  return planTimes(total,date,now,busy,preferred.map(minuteOf),zone,preferredGap);
}

const words = (v: string) => v.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? [];
const key = (v: string) => words(v.toLowerCase()).join(" ");
const segmenter = new Intl.Segmenter("en", { granularity: "sentence" });
const sentences = (v: string) => Array.from(segmenter.segment(v), (s) => s.segment.trim()).filter(Boolean);
const body = (v: string) =>
  pageCaption(v)
    .replace(/(?:\s*#[\p{L}\p{M}\p{N}_]*\p{L}[\p{L}\p{M}\p{N}_]*)+\s*$/u, "")
    .trim();
// Compare question posts only, using the same posts at both checkpoints.
export function preferContext(posts: readonly FacebookPost[], now: number) {
  const groups: number[][] = [[], []];
  for (const p of period(posts, 30, now)) {
    if (!p.caption?.includes("?") || isLink(p)) continue;
    const n = words(body(p.caption)).length;
    if (n < 10 || n > 50) continue;
    const a = checkpoint(p, 24, now),
      b = checkpoint(p, 72, now);
    if (a && b) groups[Number(n > 30)].push((a.comments + b.comments) / 2);
  }
  if (groups.some((g) => g.length < 5)) return undefined;
  const quick = median(groups[0]),
    context = median(groups[1]);
  return context === quick ? undefined : context! > quick!;
}

type CopyRules = { wordRange?: [number, number]; slotNumber: number; strategy?: string; isLinkSlot: boolean };
type Row = Record<string, unknown>;
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const opening = (s: string) => words(s.toLowerCase()).slice(0, 5).join(" ");
const specificClaim = /\b(?:19|20)\d{2}\b|\b(?:yesterday|today|breaking|record-breaking|won|awards?)\b|\b\d+[-–:]\d+\b/i;
const command = /^(?:tell us|let us know|share your|drop your|comment below)\b/i;

// A source-less link slot may be an evergreen story. Historical details and
// event wording are accepted there only after Chrome Chat returns an empty
// factCheck. The explicit factCheck field remains the blocking safety gate.
const unsourcedClaim = (value: string, spec: CopyRules, sourced: boolean) =>
  !sourced && !spec.isLinkSlot && specificClaim.test(value);

function copyOptions(row: Row, spec: CopyRules, sourced: boolean, fallback = false) {
  const engagement = spec.strategy === "Engagement";
  const [min, max] = spec.wordRange ?? [1, 320];
  const color = row.imageSourceMode === "FB_NATIVE_COLOR" && engagement && max <= 30;
  const raw = body(text(row.sampleEnglishCaption));
  if (text(row.factCheck) || unsourcedClaim(raw, spec, sourced)) return [];
  const candidates = new Set([raw]);
  if (engagement && !fallback) {
    const lines = sentences(raw);
    const lead = lines.find((s) => !s.includes("?") && !command.test(s) && /[.!]$/.test(s));
    for (const q of [body(text(row.engagementQuestion)), ...lines, ...sentences(pageCaption(text(row.sampleFirstComment)))]) {
      if (!q.includes("?")) continue;
      if (lead) candidates.add(lead + "\n\n" + q);
      candidates.add(q);
    }
  }
  const options = [];
  for (const caption of candidates) {
    const n = words(caption).length;
    if (n < min || n > max || (color && caption.length > 115)) continue;
    if (unsourcedClaim(caption, spec, sourced)) continue;
    if (/\[LINK_BLOG\]|@followers/i.test(caption)) continue;
    if (engagement && ((caption.match(/\?/g)?.length ?? 0) !== 1 || caption.indexOf("?") >= 150)) continue;
    const captionKey = key(caption);
    const comment = sentences(pageCaption(text(row.sampleFirstComment)))
      .filter((s) => {
        const k = key(s);
        if (!k || captionKey.includes(k) || k.includes(captionKey)) return false;
        if (engagement && (s.includes("?") || command.test(s))) return false;
        if (/\[LINK_BLOG\]|@followers/i.test(s)) return false;
        return sourced || !unsourcedClaim(s, spec, sourced);
      })
      .join(" ");
    if (engagement && !comment) continue;
    const hashtags = [...captionTags(text(row.sampleEnglishCaption)), ...(Array.isArray(row.hashtags) ? row.hashtags : [])];
    options.push({ row, caption, hashtags, comment, opening: opening(caption), color });
  }
  return options;
}

// Try combinations in memory. A later post may need the first post to use its alternate.
export function selectPlanCopy<T extends CopyRules>(rows: Row[], specs: T[], sourceCount: number, prepare?: (row: Row, spec: T, fallback: boolean) => { row: Row; spec: T } | undefined, recentCaptions:readonly string[]=[]): Row[] {
  const choices = specs.map((spec) => {
    const row = rows.find((x) => Number(x?.slotNumber) === spec.slotNumber) ?? {};
    const options = [false, true].flatMap((fallback) => {
      if (fallback && (!text(row.alternateCaption) || key(body(text(row.alternateCaption))) === key(body(text(row.sampleEnglishCaption))))) return [];
      const candidate = fallback
        ? {
            slotNumber: row.slotNumber,
            sampleEnglishCaption: row.alternateCaption,
            sampleFirstComment: row.alternateComment,
            sourceId: 0,
            hashtags: row.alternateHashtags,
            visualDirection: row.alternateVisualDirection,
            imageSourceMode: "REAL_HD",
            layoutId: row.alternateLayoutId,
            topicAndHookAngle: row.alternateTopicAndHookAngle,
            blogTopicAndAngle: row.alternateBlogTopicAndAngle,
            webFormat: row.alternateWebFormat,
            captionForm: row.alternateForm,
            questionType: row.alternateQuestionType,
          }
        : row;
      const variant = prepare ? prepare(candidate, spec, fallback) : { row: candidate, spec };
      if (!variant) return [];
      const id = Number(variant.row.sourceId ?? 0);
      if (!Number.isInteger(id) || id < 0 || id > sourceCount) return [];
      return copyOptions(variant.row, variant.spec, id > 0, fallback);
    });
    options.sort((a, b) => Number(a.caption !== body(text(a.row.sampleEnglishCaption))) - Number(b.caption !== body(text(b.row.sampleEnglishCaption))));
    if (!options.length) throw new Error("Bài " + spec.slotNumber + " chưa đạt yêu cầu. Đã giữ kế hoạch cũ.");
    return options;
  });
  const result: Row[] = [];
  const used = new Set(recentCaptions.map(c=>opening(body(c))).filter(Boolean));
  const sources = new Set<number>();
  function pick(i: number): boolean {
    if (i === choices.length) return true;
    for (const option of choices[i]) {
      const row = option.row;
      const id = Number(row.sourceId ?? 0);
      if (id && sources.has(id)) continue;
      if (used.has(option.opening)) continue;
      used.add(option.opening);
      if (id) sources.add(id);
      result[i] = { ...row, hashtags: option.hashtags, sampleEnglishCaption: option.caption, sampleFirstComment: option.comment, imageSourceMode: row.imageSourceMode === "FB_NATIVE_COLOR" && !option.color ? "REAL_HD" : row.imageSourceMode };
      if (pick(i + 1)) return true;
      used.delete(option.opening);
      sources.delete(id);
    }
    return false;
  }
  if (!pick(0)) throw new Error("Trùng mở bài hoặc nguồn tin. Đã giữ kế hoạch cũ.");
  return result;
}

export const captionWordCount = (caption: string) => words(body(caption)).length;

// Cohorts use actual published content, not the previously suggested plan.
export function editorialEvidence(posts: readonly FacebookPost[], now: number) {
  const groups = new Map<string, { comments: number; shares: number; reactions: number; reach?: number }[]>();
  for (const p of period(posts, 30, now)) {
    const link = linkType(p);
    if (link === "Chưa rõ") continue;
    const caption = body(p.caption);
    const n = words(caption).length;
    const question = caption.includes("?") ? (/\bor\b/i.test(caption) ? "choice" : /\b(remember|memory|first heard)\b/i.test(caption) ? "memory" : /\b(will|predict)\b/i.test(caption) ? "prediction" : "open") : "";
    const hints=features(p,now,null);
    const dimensions = [
      hints.toneHint && "toneHint="+hints.toneHint,
      hints.possibleSubject && "subjectHint="+hints.possibleSubject.slice(0,45),
      hints.linkTiming && "linkTiming="+hints.linkTiming.group,
      n && "words=" + (n <= 30 ? "1-30" : n <= 50 ? "31-50" : n <= 100 ? "51-100" : n <= 180 ? "101-180" : "181+"),
      question && "question=" + question,
      "weekendVN=" + [0,6].includes(new Date(published(p)+7*3600000).getUTCDay()),
      "hourVN=" + new Date(published(p) + 7 * 3600000).getUTCHours(),
      p.layoutId && "layout=" + p.layoutId,
      p.isAiImage != null && "AI=" + p.isAiImage,
      p.metrics.web?.subject && "subject=" + p.metrics.web.subject.slice(0, 45),
      ...captionTags(p.caption)
        .slice(0, 3)
        .map((t) => t.toLowerCase()),
    ];
    for (const hours of [24, 72]) {
      const sample = checkpoint(p, hours, now);
      if (!sample || (hints.linkTiming && Date.parse(hints.linkTiming.at)>Date.parse(sample.at))) continue;
      for (const dim of dimensions) {
        if (!dim) continue;
        const k = [hours, link, dim].join("·");
        const group = groups.get(k) ?? [];
        group.push(sample);
        groups.set(k, group);
      }
    }
  }
  return [...groups]
    .filter(([, g]) => g.length >= 5)
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 32)
    .map(([group, g]) => {
      const rates = g.filter((s) => (s.reach ?? 0) > 0).map((s) => (100 * (s.comments + s.shares + s.reactions)) / s.reach!);
      return { group, n: g.length, comments: median(g.map((s) => s.comments)), shares: median(g.map((s) => s.shares)), reactions: median(g.map((s) => s.reactions)), reachN: rates.length, interactionPct: rates.length >= 5 ? Number(median(rates)!.toFixed(2)) : null };
    });
}
