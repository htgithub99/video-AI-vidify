// Reference-Page tactics translated into versions Facebook allows. Same motive, compliant ask.
import { normalizeCaption } from "./engagementBait.js";
import { topicGroup, type TopicGroup } from "./topicProfiles.js";
import type { Role } from "./pagePlanRules.js";

export type BaitMotive = "affirmation" | "collective_goal" | "tagging" | "styled_text" | "sensational" | "withheld" | "mass_mention";

const motives: [BaitMotive, RegExp][] = [
  ["mass_mention", /@(?:followers|everyone|highlight)\b/i],
  ["collective_goal", /\bcan\s+we\s+(?:get|reach|hit)\b|\blet'?s\s+(?:make\s+it\s+happen|see\s+how\s+many)\b|\b\d[\d,.]*k?\s+(?:comments|likes|shares)\b/i],
  ["tagging", /\btag\s+(?:a|your|someone|3|three|\w+\s+who)\b|\bshare\s+if\b/i],
  ["affirmation", /\b(?:type|say|saying|comments?|drop|hit|smash|give)\b[^.!?]{0,20}\b(?:yes|amen|like|heart|❤️)\b|\bbig\s+yes\b/i],
  ["withheld", /\bread\s+more\b|\bfull\s+story\s+(?:below|in\s+(?:the\s+)?comments?)\b|\bcheck\s+(?:the\s+)?comments?\b/i],
  ["sensational", /\b(?:shocking|breaking|you\s+won'?t\s+believe|broke\s+the\s+internet|speechless|heartbreaking\s+news)\b/i],
];
const styled = /[\u{1D400}-\u{1D7FF}]/u;

/** Why a bait post worked, so the brief can keep the motive and change the ask. */
export function baitMotives(caption: string): BaitMotive[] {
  const text = normalizeCaption(caption);
  const found = motives.filter(([, re]) => re.test(text)).map(([m]) => m);
  if (styled.test(caption || "")) found.push("styled_text");
  return found;
}

export const motiveRewrite: Record<BaitMotive, string> = {
  affirmation: "one-second answer that confirms identity → a concrete either-or choice or a personal memory with a year",
  collective_goal: "shared goal → invite readers to tell a memory; the Page features some in a later post",
  tagging: "spread to friends → content worth sending on its own: a list, an anniversary, a little-known detail",
  styled_text: "stands out in the feed → headline on the image and a clear first line in normal letters",
  sensational: "curiosity and strong emotion → a specific, true headline with a name, number or year",
  withheld: "cliffhanger → tell the core in the caption, promise a concrete extra in the comment",
  mass_mention: "reach followers → none; write a first comment that adds a real detail",
};

type Recipe = { tactic: string; examples: Partial<Record<TopicGroup, string>> };
const recipes: Record<Role, Recipe> = {
  Q: { tactic: "Replaces YES/AMEN: one easy, genuine question with a concrete answer space (either-or, a year, a place). No asks to type a word.",
    examples: { sports: "Kickoff or halftime show: which do you watch first?", music: "Jolene or 9 to 5: which did you hear first?", entertainment: "Which role made you a fan of him?", news: "Which change affects your week most?", general: "What did your family cook on Sundays?" } },
  C: { tactic: "Replaces \"can we get 1,000 comments\": invite one relevant experience grounded in the subject; no comment targets and no promise to feature replies.",
    examples: { sports: "Fan of the week: tell us the first game you saw live and who took you.", music: "Fan stories: the song tied to one moment in your life, and the year.", entertainment: "The first time you saw this film: where were you?", general: "A small family tradition you still keep." } },
  V: { tactic: "Two to nine real options on the image; make one meaningful trade-off clear. Never vote by reaction.",
    examples: { sports: "Pick one quarterback for one drive, and why.", music: "Which live performance wins: 1974 or 1999?", entertainment: "Nine roles, one pick.", news: "Which of these three proposals should come first?" } },
  E: { tactic: "One true human moment with a specific action and its effect. Let the photo contribute. Avoid a forced question.",
    examples: { sports: "The moment after the final whistle, before anyone said a word.", music: "Backstage, minutes before her first Opry show." } },
  S: { tactic: "Replaces tag bait and fake drama: a verified turning point, anniversary or loss told as a scene, worth sending to a friend on its own.",
    examples: { sports: "Twenty years ago today he played his last home game.", music: "She wrote both songs on the same day in 1972.", entertainment: "The scene was improvised; the director kept it.", news: "Explained in 3 facts.", general: "Small detail, big story." } },
  N: { tactic: "Verified development stated plainly with the source type (official statement, league, label). BREAKING only for real breaking news.", examples: {} },
  G: { tactic: "Explain one verified detail with a number or date; good base for a later link.", examples: {} },
  I: { tactic: "Use a specific comparison or primary record to explain what the decision changed.", examples: {} },
  J: { tactic: "Use a verified sequence or a second account to put the turning point in context.", examples: {} },
};

export function slotPlaybook(role: Role, topic?: string, event = false, pair?: string) {
  if (event && role === "V") return "Use the event design on the image. Line 2 of the caption asks readers to choose between real options tied to this event. Never vote by reaction.";
  if (event && (role === "Q" || role === "C")) return "Use the event design on the image. Ask one specific question about the occasion in line 2 of the caption.";
  if (role === "V" && pair) {
    const choice = pair === "L04:MATCHUP" ? "Show exactly two named choices, one per side."
      : pair === "L09:INFO" ? "Choose comparable moments using one clear criterion."
      : pair === "L20:INFO" ? "Invite one pick based on a visible difference between performances."
      : "Show two short options in the overlay.";
    return choice;
  }
  const r = recipes[role], g = topicGroup(topic);
  if (g === "news" && ["E", "S", "N", "G"].includes(role))
    return "Name the verified action and source. Explain one consequence for the affected group and what is still uncertain. Keep the tone neutral.";
  if (g === "general" && ["E", "S", "N", "G"].includes(role))
    return "Use a concrete observation from this Page's subject. Give the conditions, a useful comparison and the limits of the evidence.";
  const example = ["Q", "C", "V", "I", "J"].includes(role) ? undefined : r.examples[g];
  return r.tactic + (example ? " Example: " + example : "");
}

export const playbookRule = "Use the reference technique that fits this audience. Each slot's playbook has the compliant version of their other tactics. Never invent news (especially illness or death of real people), never shorten or redirect links, never generate images of real identifiable people.";

const commentRule = 'First comment in 1–2 sentences: one new sourced detail and one concrete reading benefit, then "Full story: <URL>" using only the direct URL returned by the existing blog workflow. Give its VN time and pin it as soon as it is posted.';
export const existingPostLinkRule = "Keep the published caption unchanged. " + commentRule;
export const productionLinkRule = "For every link post use a specific, true headline. Avoid SHOCKING, invented urgency, BREAKING for non-breaking news and bare pointers such as read more below, check the comments or link below. Give the key fact on Facebook and end the caption with one honest pointer that names that specific extra in the article. For a delayed comment describe what will follow without claiming it is already available. " + commentRule;
