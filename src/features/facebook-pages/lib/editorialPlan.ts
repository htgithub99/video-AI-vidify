import type { FacebookNextDaySlotPlan as Slot, FacebookPageStrategyReport as Report } from "./facebookPageStrategyEngine.js";
import type { PageNewsSource } from "../../../types/facebookVia.js";
import { captionRange, captionWordCount, editorialGoals, selectPlanCopy } from "./pageEditorial.js";
import { fitsWindow, planTimes, spacing } from "./postingWindows.js";

type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const forms = { quick: ["Engagement", "Hỏi nhanh ngay dòng đầu."], context: ["Engagement", "Dẫn một ý ngắn rồi hỏi."], story: ["Storytelling", "Kể một cảnh cụ thể, liên hệ trải nghiệm độc giả."], hybrid: ["Hybrid", "Đưa giá trị chính lên đầu, link trong bình luận."], golden: ["Golden Storytelling", "Kể chuyện bản thu hoặc sân khấu trong 5–7 đoạn, kết bằng lý do đọc tiếp."] } as const;
type Form = keyof typeof forms;
function choices(slot: Slot, report: Report): Form[] {
  if (slot.isLinkSlot) return report.audience.golden ? ["hybrid", "golden"] : ["hybrid"];
  if (slot.strategy !== "Engagement") return ["story"];
  return ["news", "politics"].includes(report.audience.topic) ? ["context"] : ["quick", "context"];
}
function limits(form: Form, report: Report) {
  const d = report.development;
  return captionRange(forms[form][0], d.mode === "launch" && d.phase < 5, form === "context");
}
export function editorialSchedule(report: Report) {
  return report.nextDaySlots.map((slot) => ({ slotNumber: slot.slotNumber, timeVn: slot.timeVn, isLinkSlot: slot.isLinkSlot, suggested: slot.strategy === "Engagement" ? (slot.wordRange?.[1] === 30 ? "quick" : "context") : slot.isLinkSlot ? slot.strategy==="Golden Storytelling"?"golden":"hybrid":"story", forms: choices(slot, report).map((f) => [f, forms[f][0], limits(f, report), forms[f][1]]), layoutChoices: slot.layoutChoices }));
}

// A permutation changes only the order. Each item keeps its role and allowed layouts.
function arrange(rows: Row[], slots: Slot[], date: string, now: number,busy:readonly number[]) {
  const items = slots.map((slot) => ({ slot, row: rows.find((r) => Number(r.slotNumber) === slot.slotNumber) ?? {} }));
  const positions = items.map((x) => Number(x.row.position));
  if (new Set(positions).size === slots.length && positions.every((n) => Number.isInteger(n) && n >= 1 && n <= slots.length)) items.sort((a, b) => Number(a.row.position) - Number(b.row.position));
  const start = Date.parse(date + "T00:00:00+07:00");
  const minute = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const base = slots.map((s) => minute(s.timeVn));
  const expired = base.some((m,i)=>!fitsWindow(m,date,now,busy)||(i>0&&m-base[i-1]<spacing));
  const defaults = expired ? planTimes(slots.length, date, now,busy,base).map(minute) : base;
  const proposed = items.map(({ row }, i) => {
    const offset = Number(row.offsetMinutes);
    return defaults[i] + (!expired && Number.isInteger(offset) && Math.abs(offset) <= 45 ? offset : 0);
  });
  const valid = proposed.every((m, i) => fitsWindow(m,date,now,busy) && (!i || m - proposed[i - 1] >= spacing));
  return items.map(({ slot, row }, i) => {
    const m = (valid ? proposed : defaults)[i];
    const timeVn = String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
    const timeUtc = new Date(start + m * 60000).toISOString().slice(11, 16) + "Z";
    const slotNumber = (i + 1) as Slot["slotNumber"];
    return { slot: { ...slot, slotNumber, timeVn, timeUtc }, row: { ...row, slotNumber, ...(expired || !valid ? { whyOrderAndTiming: slot.rationale } : {}) } };
  });
}

export function resolveEditorialPlan(rows: Row[], report: Report, sources: PageNewsSource[], date: string, now: number,busy:readonly number[]=[],recentCaptions:readonly string[]=[]) {
  const items = arrange(rows, report.nextDaySlots, date, now,busy);
  const d = report.development;
  const goal = editorialGoals[d.mode === "launch" && d.phase >= 5 ? "auto" : d.mode];
  const selected = selectPlanCopy(
    items.map((x) => x.row),
    items.map((x) => x.slot),
    sources.length,
    (row, slot, fallback) => {
      const available = choices(slot, report);
      const n = captionWordCount(str(row.sampleEnglishCaption));
      const requested = str(row.captionForm);
      const form =
        available.find((f) => f === requested) ??
        available.find((f) => {
          const [a, b] = limits(f, report);
          return n >= a && n <= b;
        }) ??
        available[0];
      const [strategy, instruction] = forms[form];
      const wordRange = limits(form, report);
      const at = Date.parse(date + "T" + slot.timeVn + ":00+07:00");
      const source = sources[Number(row.sourceId) - 1];
      const copy = [row.sampleEnglishCaption, row.sampleFirstComment, row.blogTopicAndAngle].map(str).join(" ");
      if (source) {
        const event = Date.parse(source.eventAt);
        if (event > now && (event <= at || /\b(won|lost|final score|defeated|scored)\b/i.test(copy))) return;
        if (at - event > report.audience.hours * 3600000 && /\b(today|yesterday|just in|breaking|tonight|just announced)\b/i.test(copy)) return;
      }
      // A source-less link is allowed to describe an evergreen story's own
      // timeline. Unsourced time-relative wording remains blocked for normal
      // posts, while factCheck still blocks any explicitly unverified row.
      if (!source && !slot.isLinkSlot && /\b(tonight|tomorrow|just announced|just in|last night)\b/i.test(copy)) return;
      if (form==="quick" && !str(row.sampleEnglishCaption).split(/\r?\n/)[0].includes("?") && str(row.sampleEnglishCaption).includes("?")) return;
      const question = report.audience.questions[Number(row.questionType) - 1];
      const engagementFormat = strategy === "Engagement" ? report.audience.focus + " · " + (question || (form === "quick" ? "Câu hỏi nhanh" : "Câu hỏi có bối cảnh")) : undefined;
      const spec = { ...slot, strategy, wordRange, engagementFormat, weaponTitle: strategy, postSequenceRole: strategy, captionSpec: wordRange.join("–") + " từ. " + instruction + " " + goal + " " + report.audience.angle };
      const angle = str(row.topicAndHookAngle);
      if (!angle || (fallback && !str(row.visualDirection)) || (slot.isLinkSlot && !str(row.blogTopicAndAngle))) return;
      return { spec, row: { ...row, chosenSpec: spec, ...(fallback ? { whyOrderAndTiming: goal } : {}) } };
    },recentCaptions,
  );
  return { selected, specs: selected.map((row) => row.chosenSpec as Slot) };
}
