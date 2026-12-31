import type { AudienceSnapshot, FacebookPage, FacebookPost, PageGrowthMode } from "../../../types/facebookVia.js";

import { clicks, isLink, period } from "./marketingAnalytics.js";

export function audienceSnapshot(data: unknown, now = Date.now()): AudienceSnapshot | undefined {
  if (!data || typeof data !== "object") return;
  const raw = data as AudienceSnapshot;
  if (raw.source !== "Meta Insights" && raw.source !== "Page report") return;
  if (typeof raw.asOf !== "string" || !/^\d{4}-\d\d-\d\d$/.test(raw.asOf)) return;
  const at = Date.parse(raw.asOf);
  if (!Number.isFinite(at) || at > now || new Date(at).toISOString().slice(0,10) !== raw.asOf) return;
  const result: AudienceSnapshot = { source: raw.source, asOf: raw.asOf };
  const fields = {
    age: /^(?:13-17|18-24|25-34|35-44|45-54|55-64|65\+)$/,
    gender: /^(?:female|male|other|unknown|unspecified)$/i,
    country: /^[A-Z]{2}$/,
    language: /^[a-z]{2,3}(?:[-_][A-Z]{2})?$/,
  };
  for (const field of Object.keys(fields) as (keyof typeof fields)[]) {
    const values = raw[field];
    if (!values || typeof values !== "object" || Array.isArray(values)) continue;
    const entries = Object.entries(values);
    if (!entries.every(([k,v]) => fields[field].test(k) && Number.isFinite(v) && v >= 0 && v <= 100)) continue;
    const sum = entries.reduce((s,[,v]) => s+v,0);
    if (sum > 0 && sum <= 100.5) result[field] = Object.fromEntries(entries.sort((a,b)=>b[1]-a[1]).slice(0,6));
  }
  return Object.keys(result).length > 2 ? result : undefined;
}

const priorities: Record<PageGrowthMode, string> = {
  auto: "Compare a proven reader interest with the strongest fresh development or adjacent discovery. If history is sparse, start from the Page promise. Let evidence and relevance decide. Name the deciding signal or the uncertainty behind one test, even when the schedule repeats.",
  launch: "Help a first-time reader recognize what this Page will keep offering. Test distinct interests across days and watch which earn shares or follows when measured.",
  recovery: "Rebuild interest with a different incident on a previously reliable subject. Check whether reach and meaningful replies recover against comparable posts before expanding.",
  growth: "Give existing readers a discovery worth passing to someone outside the usual audience. Check shares per reach and non-follower reach when known.",
  steady: "Serve returning readers with a new installment of a familiar theme. Preserve its appeal and vary the episode. Compare consistency across installments before changing direction.",
  traffic: "Choose the strongest documented follow-up for the permitted article. Compare clicks per reach and measured sessions with similar link posts. Keep surrounding posts complete.",
  link_push: "Give each approved article a different reason to read. Compare each placement separately and check neighboring organic reach before recommending more links.",
};

export function marketingDirection(page: Pick<FacebookPage,"audienceSnapshot">, mode: PageGrowthMode, now: number, posts: readonly FacebookPost[] = []) {
  const linked = period(posts, 30, now).filter(isLink);
  const known = linked.filter(p => clicks(p) != null);
  const sessions = linked.filter(p => p.metrics.web?.sessions != null);
  const snapshot = audienceSnapshot(page.audienceSnapshot, now);
  const current = snapshot && now-Date.parse(snapshot.asOf) <= 90*86400000;
  return [
    "PAGE STRATEGY: " + priorities[mode],
    "Reading evidence (30d, confirmed link posts only): " + linked.length + " linked, " + known.length + " with measured clicks, " + sessions.length + " with measured sessions. "
      + (known.length < 5 ? "Treat reading demand as a hypothesis. Missing measurements are unknown. Never pick a subject just for youth, fame or reaction totals."
        : "Compare subjects only at similar exposure, age and placement with at least five comparable observations. Check sessions where available. Treat smaller groups as hypotheses."),
    "Choose between plausible subjects by asking what these readers already care about and what they would genuinely spend time understanding. Prefer a familiar connection with a fresh consequence over name recognition alone. For a link, specify what the article can actually show beyond the feed answer. If the extra is weak, replace the angle before drafting. Never add a link to a no-link slot.",
    current ? "Aggregate audience percentages (partial, unlisted segments unknown): " + JSON.stringify(snapshot)
      : "No current audience breakdown. Use the niche, bio, category and observed behavior. Treat inferred reader interests as hypotheses.",
    "Never infer individual traits or stereotype by age or gender. Test vocabulary, accessibility and cultural references against measured responses. Keep the configured language and market.",
    "Compare core stories, adjacent interests, current developments, community occasions and experiments across days, without quotas. For each candidate weigh evidence, reader benefit, freshness, fit to this Page, recent repetition and the mode's objective. In the existing rationale name the reader need and why this angle wins. On a new Page prefer a defensible hypothesis over borrowed performance.",
    "A wider occasion needs a concrete bridge to the niche. Skip unrelated viral topics. Keep assigned events, final slot roles, timing, link allowances and image rules. Compare like-for-like results at 24h and 72h before expanding.",
  ].join("\n");
}

export const discoveryRule = "During the existing news search, compare a niche update with a related public occasion or adjacent topic reported within the last 24 hours, widening to 72 hours where allowed. Respect shorter source windows for time-sensitive claims. Verify the original publication, event time and relevance to the audience date. Never treat a repost as fresh. If none qualifies, use verified evergreen material without claiming a trend.";

export const copyPolicy = [
  "Write to the material, without a caption word quota. A complete thought may be brief. Give a documented story room for its setting, decision and consequence, breaking paragraphs when the action changes. Remove repetition, tangents and keyword padding.",
  "If a portrait cannot tell the story, put the most revealing verified detail in the caption. When the image already asks the question, give readers a reason to answer without adding a second prompt. For a choice, invite a real preference, never a prescribed letter, emoji or reaction.",
  "Read the caption without the first comment. Keep the core answer on the feed. For permitted links verify the promised extra in the actual article and check the final destination. Reject misleading redirects and inflated headlines.",
  "Check real photo rights, attribution and edit terms before using any asset. Never infer permission from search results. Verify ages at the event date. Sensitive disclosures need care, not promotion.",
  "Use references by purpose and medium. A video opener or a poll graphic is not evidence for photo storytelling. Match the example to the slot objective and link status. Check the image context before saving.",
].join("\n");
