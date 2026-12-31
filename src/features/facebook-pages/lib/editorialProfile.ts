import type { FacebookPage } from "../../../types/facebookVia.js";
import type { PageAudience } from "./pageAudience.js";
import { topicGroup } from "./topicProfiles.js";
import { formatOptions } from "./contentFormats.js";

// Writing only. The operational topic, posting calendar and link permissions stay independent.
type Topic = PageAudience["topic"];
type Lens = Topic | "relationships" | "metal" | "blues" | "college" | "gardening" | "wildlife" | "cars" | "history" | "cooking";
type Example = readonly [source: string, angle: string, extra: string];
// Distilled techniques, not quotes, facts to publish or evidence of conversion.
const examples: Record<Lens, Example> = {
  nfl: ["NFL on FOX / Chiefs", "Show a down, distance or defensive look that changes the call. Let fans weigh the trade-off", "compare the possible calls against that coverage"],
  college: ["Orange Blue Territory", "Tie recruiting, eligibility or a rivalry to this program. Replace dramatic adjectives with the actual decision", "trace the roster implications and official commitments"],
  soccer: ["ESPN FC", "Follow the space a substitution created or closed. Separate a transfer report from a signing", "show the shape before and after the change"],
  basketball: ["NBA on ESPN", "Pick one possession, matchup or exchange with a reporter. Keep the question that prompted a quote in context", "compare rotations or provide the complete exchange"],
  baseball: ["MLB Network", "Recreate the count, inning and decision from a documented at-bat", "walk through the pitch sequence or matchup data"],
  sports: ["Tennis TV", "Describe a decisive movement in the vocabulary of this sport. Give a viewer something specific to watch", "explain the technique, rule or scoring consequence"],
  country: ["Golden Hits Rewind / The Boot", "Start with a sound, an object or a choice behind one song. Connect the singer to the listener through the recording", "compare the songwriter's account with a recorded version"],
  metal: ["Loudwire / Metallica live archive", "Hear it like a fan of the band. Focus on a riff, tuning, arrangement or a specific live change", "compare the live and studio passages or the documented setlist"],
  blues: ["music analogy", "Listen for the turn in a phrase, the response or the change between takes. Use the player's own terms", "compare two performances or trace the recording credits"],
  music: ["Loudwire / Golden Hits Rewind", "Identify the genre and what a listener can actually hear in this performance or recording", "provide credits, versions or a concert timeline"],
  film: ["Classic Hollywood HQ / AFI", "Start from a memorable performance, an audience memory or a documented moment in the person’s life. Separate character from actor", "add the crew's account or a spoiler-safe comparison"],
  relationships: ["Classic Hollywood Couples / Activa Joker", "Follow a documented gesture between two people and what happened next. A film can set the scene. Keep the relationship central and never infer private feelings", "offer both people's published accounts or documented milestones"],
  celebrity: ["Parade", "Anchor the public figure in one observed action or attributed remark. Respect the boundary between public work and private life", "supply the original interview or verified career context"],
  entertainment: ["Entertainment Tonight", "Capture one specific moment from the show and the documented response", "give the full context or viewing details"],
  politics: ["CNN Politics", "Distinguish proposal, vote, passage and effective date. Name the decision maker and the affected group without advocacy", "link the text, timeline and unresolved provisions"],
  news: ["Reuters", "Lead with the confirmed change, place, source and remaining uncertainty. No speculation or forced conversation", "provide the original record and next confirmed milestone"],
  general: ["Smithsonian Magazine", "Identify the actual subject and reader need from this Page. Start from one observable detail, task or discovery", "show the evidence, process or limits"],
  gardening: ["practical analogy", "Start with a visible plant symptom, climate or season and a realistic next step", "explain conditions, exceptions and a worked example"],
  wildlife: ["nature analogy", "Describe observed behavior in its habitat. Do not attribute human motives", "give field observations and species context"],
  cars: ["collector analogy", "Identify one design or mechanical change owners can recognize", "compare model years or documented specifications"],
  history: ["historical analogy", "Begin with a dated artifact, map or eyewitness record. Distinguish evidence from interpretation", "trace the primary sources and chronology"],
  cooking: ["kitchen analogy", "Describe the texture, aroma or technique a cook can recognize. Never invent a family memory", "give quantities, timing and substitutions"],
};

export const bond = /\b(?:marriages?|couples?|friendships?|love stories|married|husband|wife|family ties|relationships?)\b|vợ chồng|cặp đôi|hôn nhân|tình bạn|tình yêu|gia đình/iu;
const specialist: readonly [Lens, RegExp][] = [
  ["country", /\bcountry (?:music|radio|singers?|songs?|legends?|hits|performers?)\b|nhạc đồng quê/i],
  ["metal", /\b(?:heavy metal|thrash|hard rock|metalcore|metallica|metal bands?|metal music)\b/i],
  ["blues", /\bblues (?:guitar|music|jams?|singers?)\b|nhạc blues/i],
  ["music", /\b(?:classic rock|classic blues|jazz|opera|pop music|indie rock|hip hop|rock bands?|guitar riffs?)\b|nhạc (?:pop|rock|jazz)/i],
  ["college", /\b(?:college football|ncaa football|cfb|sec recruiting)\b/i],
  ["gardening", /\b(?:gardening|vegetable garden|houseplants?)\b|làm vườn/i],
  ["wildlife", /\b(?:wildlife|animal behavior|birdwatching)\b|động vật hoang dã/i],
  ["cars", /\b(?:classic|vintage|collector|muscle) (?:american |european |japanese )?cars?\b|xe cổ/i],
  ["cooking", /\b(?:recipes?|home cooking|cooking|kitchen)\b|nấu ăn/i],
  ["history", /\b(?:military history|historical archives|world history)\b|lịch sử quân sự/i],
];
const subjects: Partial<Record<Lens, Topic>> = { relationships: "celebrity", college: "sports", blues: "music", metal: "music", music: "music" };
export function resolveEditorialProfile(page: Pick<FacebookPage, "name" | "niche" | "bio" | "category">, topic: Topic) {
  const niche = page.niche?.trim() || "";
  const bio = page.bio?.trim() || "";
  const description = [niche, bio].filter(Boolean).join(" ");
  const documentary = topic === "news" || topic === "politics";
  const primary = niche.split(/[.!?\n]/)[0];
  const broad = !primary || /^(?:digital creator|general|entertainment|music|sports?|giải trí|âm nhạc|thể thao)$/i.test(primary);
  const evidence = broad ? [bio, page.name, page.category].filter(Boolean).join(" ") : primary;
  const topicalBio = /^(?:hollywood|celebrity|celebrities|actors?|film|movies?|người nổi tiếng)$/i.test(primary)
    ? bio : "";
  const match = specialist.find(([, pattern]) => pattern.test(evidence));
  const relationship = ["film", "celebrity", "entertainment", "general"].includes(topic)
    && bond.test(evidence + " " + topicalBio) && !/\b(?:casting|film production|behind.the.scenes|film reviews?)\b/i.test(primary);
  const lens: Lens = documentary ? topic : relationship ? "relationships"
    : match?.[0] === "music" && topic === "country" ? topic : match?.[0] ?? topic;
  const editorialTopic = subjects[lens] ?? (lens === "country" ? "country" : topic);
  const [source, angle, extra] = examples[lens];
  const sensitive = documentary || /\b(?:public policy|legislation|elections?|medical|health advice)\b|chính sách|y tế/i.test(description);
  const scope = description.replace(/\s+/g, " ").slice(0, 480) || [page.name, page.category].filter(Boolean).join(" ");
  return { lens, editorialTopic, source, angle, extra, sensitive, scope };
}
export type EditorialProfile = ReturnType<typeof resolveEditorialProfile>;

// The same public event can serve different readers. Keep one coherent angle per post.
export function storyRange(p: EditorialProfile) {
  if (p.lens === "film") return "Follow the screen career or the audience's connection to the star. A friendship, family moment, romance, kindness, setback, award, reunion, old photo or new project can stand on its own. A casting or production detail is optional. For a friendship between actors, show how their screen lives crossed or how viewers remember them.";
  if (p.lens === "relationships") return "Follow how people supported each other, met, worked together or marked a change. For the same actors, lead with what one did for the other. A career, award or film can supply the setting. Keep personal claims on the public record.";
  switch (topicGroup(p.editorialTopic)) {
    case "sports": return "Consider competition, training, rivalries, mentors, community, family, recovery, records, fan rituals or current roster news. The connection to this sport or team must be clear.";
    case "music": return "Consider the recording, friendships, a creative disagreement, generosity, family, a return to the stage, fan memories, milestones or current news. Keep a connection to this artist, scene or sound.";
    case "entertainment": return "Consider the work, public relationships, career turns, community, a performance, an award, an audience memory or a confirmed update.";
    case "news": return "Consider a confirmed update, a timeline, a primary document, local impact, a sourced personal account or an explanation of what remains uncertain. Preserve neutrality and attribution.";
    case "general": return "Adapt to the declared subject. Consider a real example, change over time, comparison, practical question, people involved, discovery, history or current development. Do not force a celebrity narrative.";
  }
}

export function profileGuidance(p: EditorialProfile) {
  return [
    "EDITORIAL LENS [" + p.lens + "] One possible approach: " + p.angle + ".",
    "Other directions: " + storyRange(p),
    "Choose the strongest verified story for this Page, including a better angle outside these examples. Respect its stated scope, assigned role and event. Vary the subject matter across recent posts without forcing a quota. Do not append an unrelated niche fact just to make a story fit.",
    "Reference technique only (" + p.source + "). Use the Page's own subjects and language. Never copy names, wording or claims from an example.",
    p.lens === "general" ? "Infer the niche from the stated activity and audience. If unclear, use a neutral voice and a verifiable subject. Research a comparable specialist source when available. Never invent demographics or pretend to have read it." : "",
    p.sensitive ? "Check the primary record, dates, attribution and uncertainty. Avoid speculation, emotional pressure or calls for partisan support." : "",
    "Compare a mature example with an ordinary post from this Page for the same objective, age and link status when available. Treat analogies as experiments. Reactions alone cannot establish clicks.",
  ].filter(Boolean).join("\n");
}

// The JSON planner supplies strategy names, while production briefs have a precise role.
const strategyRoles: Partial<Record<string, string[]>> = {
  Engagement: ["Q", "C", "V"], Storytelling: ["S", "E", "G", "N"],
  Hybrid: ["I", "J"], "Golden Storytelling": ["I", "J"],
};

export function captionIntent(p: EditorialProfile, kind: string) {
  if (kind === "I") return "Explain what the decision changes for this audience and which evidence resolves the remaining question.";
  if (kind === "J") return "Show the turning point and why an earlier or later event changes how readers understand it.";
  const goal = writingGoal(p, kind);
  const roles = strategyRoles[kind];
  if (!roles) return goal;
  const angles = roles.flatMap(role => formatOptions(role, topicGroup(p.editorialTopic), p.lens));
  return goal + " Optional angles (choose a compatible captionForm): " + [...new Set(angles)].join(", ") + ". Choose one that fits the evidence and the assigned event.";
}

function writingGoal(p: EditorialProfile, kind: string) {
  const group = topicGroup(p.editorialTopic);
  if ((group === "news" || group === "general") && kind === "E")
    return "Describe an observable detail, the conditions and its practical effect. Avoid invented reactions.";
  switch (kind) {
    case "C": if (p.lens === "relationships") return "Invite a personal connection to the bond in this story, such as friendship, family or support.";
    return "Anchor a personal connection in a concrete detail. Let readers recognize or share an experience without asking them to recall an exact first time.";
    case "Q": return "One specific question that matters to these readers. If already on the image, add the reason to care in the caption.";
    case "V": return "Explain why readers might reasonably prefer different options.";
    case "E": return "Let a visible detail or documented action carry the feeling. Include its consequence when it matters.";
    case "N": return "Lead with the confirmed change, source and implications.";
    case "G": return "Explain one observation and how a reader can use it.";
    case "Hybrid": case "Golden Storytelling":
      return "Give the core finding on Facebook."
        + " Choose a reading benefit specific to this story. One possibility if relevant: " + p.extra + ". Verify the promised extra against the body before publishing. No forced question.";
    case "Engagement": return "Offer a detail a reader might recognize, debate or pass along. A direct question is optional.";
    default: return "Make the change clear through a specific decision, contrast or consequence.";
  }
}
