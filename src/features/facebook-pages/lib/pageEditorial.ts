import { engagementBait, forcedChoice, normalizeCaption } from "./engagementRules.mjs";
import { readerConcerns, storySignals, storyMatch } from "./captionReview.mjs";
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
  link_push: "Nêu giá trị chính ngay trên Page. Chỉ dẫn sang web ở các vị trí có link trong lịch. Mỗi bài có lý do đọc riêng, chỉ hỏi khi phù hợp.",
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
// Detect the same body behind a reworded opening without blocking a new story about the same person.
function storyKey(caption: string) {
  const tail = key(sentences(caption).slice(1).join(" "));
  return tail.split(" ").length >= 12 ? tail : undefined;
}
// Match distinctive questions and payoffs even when the lead and body both change.
function repeatKeys(caption: string) {
  const lines = sentences(caption);
  const endings = lines.filter((s, i) => s.includes("?") || i === lines.length - 1)
    .filter(s => words(s).length >= (s.includes("?") ? 6 : 9)).map(key);
  return [...new Set([storyKey(caption), ...endings].filter((s): s is string => !!s))];
}
const specificClaim = /\b(?:19|20)\d{2}\b|\b(?:yesterday|today|breaking|record-breaking|won|awards?)\b|\b\d+[-–:]\d+\b/i;
const command = /^(?:tell us|let us know|share your|drop your|comment below)\b/i;

// A source-less link slot may be an evergreen story. Historical details and
// event wording are accepted there only after Chrome Chat returns an empty
// factCheck. The explicit factCheck field remains the blocking safety gate.
const unsourcedClaim = (value: string, spec: CopyRules, sourced: boolean) =>
  !sourced && !spec.isLinkSlot && specificClaim.test(value);

function copyOptions(row: Row, spec: CopyRules, sourced: boolean) {
  const engagement = spec.strategy === "Engagement";
  const raw = body(text(row.sampleEnglishCaption));
  if (text(row.factCheck) || unsourcedClaim(raw, spec, sourced)) return [];
  // Keep a complete candidate. Never lift a question out of a comment or splice out the payoff.
  if (forcedChoice.test(normalizeCaption(raw)) || forcedChoice.test(normalizeCaption(text(row.sampleFirstComment)))) return [];
  if (!key(raw) || engagementBait(raw) || engagementBait(text(row.sampleFirstComment)) || /\[LINK_BLOG\]|@followers/i.test(raw)) return [];
  if (/\b(\p{L}+)\b(?:\s+\1\b){3,}/iu.test(raw)) return [];
  if (/^(?:too|so|very|really)\s+(?:short|long|good|bad|nice|great|interesting|amazing|beautiful|sad|happy|exciting|cool)[?!.]*$/i.test(raw)) return [];
  const concerns = readerConcerns(raw, text(row.imageText), spec.isLinkSlot);
  if (concerns.includes("empty-observation")) return [];
  const lines = sentences(raw).map(key).filter(s => s.split(" ").length >= 3);
  if (lines.length >= 3 && lines.some((s,i) => s === lines[i+1] && s === lines[i+2])) return [];
  const captionKey = key(raw);
  // Legacy plans may have a seed reply, not a description of the article.
  const originalComment = text(row.sampleFirstComment);
  const linkDraft = !spec.isLinkSlot || /\[LINK_BLOG\]/i.test(originalComment);
  const comment = sentences(pageCaption(linkDraft ? originalComment.replace(/\[LINK_BLOG\]/gi, "") : ""))
    .filter((s) => {
      const k = key(s);
      if (!k || captionKey.includes(k) || k.includes(captionKey)) return false;
      if (engagement && (s.includes("?") || command.test(s))) return false;
      return !/@followers/i.test(s) && !unsourcedClaim(s, spec, sourced);
    })
    .join(" ");
  if (engagement && !comment) return [];
  const hashtags = [...captionTags(text(row.sampleEnglishCaption)), ...(Array.isArray(row.hashtags) ? row.hashtags : [])];
  return [{ row, caption: raw, hashtags, comment, opening: opening(raw), concerns }];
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
            imageText: row.alternateImageText,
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
      return copyOptions(variant.row, variant.spec, id > 0).map(option => ({
        ...option,
        protectedEvent: !fallback && variant.row.assignedEvent === true,
        preferred: !!text(row.copyReason) && row.preferredCopy === (fallback ? "alternate" : "primary"),
      }));
    });
    if (!options.length) throw new Error("Bài " + spec.slotNumber + " chưa đạt yêu cầu. Đã giữ kế hoạch cũ.");
    // Keep event coverage first. Compare whole candidates without rewarding length,
    // punctuation or a particular tone. A tie keeps the original order.
    return options.sort((a,b) =>
      Number(b.protectedEvent) - Number(a.protectedEvent) ||
      Number(a.concerns.some(c=>c!=="question-only")) - Number(b.concerns.some(c=>c!=="question-only")) ||
      Number(b.preferred) - Number(a.preferred) ||
      Number(a.concerns.includes("question-only")) - Number(b.concerns.includes("question-only")));

  });
  const result: Row[] = [];
  const used = new Set(recentCaptions.map(c=>opening(body(c))).filter(Boolean));
  const stories = new Set(recentCaptions.flatMap(c => repeatKeys(body(c))));
  const prior = recentCaptions.map(storySignals);
  const sources = new Set<number>();
  function pick(i: number): boolean {
    if (i === choices.length) return true;
    for (const option of choices[i]) {
      const row = option.row;
      const id = Number(row.sourceId ?? 0);
      if (id && sources.has(id)) continue;
      const keys = repeatKeys(option.caption);
      if (used.has(option.opening) || keys.some(k => stories.has(k))) continue;
      const signals = storySignals(option.caption);
      if (prior.some(other => storyMatch(signals, other) === "strong")) continue;
      prior.push(signals);
      for (const k of keys) stories.add(k);
      used.add(option.opening);
      if (id) sources.add(id);
      result[i] = { ...row, hashtags: option.hashtags, sampleEnglishCaption: option.caption, sampleFirstComment: option.comment };
      if (pick(i + 1)) return true;
      prior.pop();
      used.delete(option.opening);
      for (const k of keys) stories.delete(k);
      sources.delete(id);
    }
    return false;
  }
  if (!pick(0)) throw new Error("Trùng mở bài, nội dung, câu hỏi, kết bài hoặc nguồn tin. Đã giữ kế hoạch cũ.");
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
      !p.publishedWithoutImage && p.layoutId && "layout=" + p.layoutId,
      !p.publishedWithoutImage && p.isAiImage != null && "AI=" + p.isAiImage,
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
