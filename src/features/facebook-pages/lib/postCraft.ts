import { profileGuidance, type EditorialProfile } from "./editorialProfile.js";

export { bond } from "./editorialProfile.js";

// Phrases that make a caption sound generated. scripts/check-facebook-post.mjs flags the same list.
export const cliches = ["still shine", "quiet loyalty", "grace under pressure", "radiate", "stood the test of time", "never wavered",
  "one of the most enduring", "a true legend", "forever in our hearts", "what inspires you most", "favorite moment",
  "still resonates", "still warms", "to this day", "a reminder that", "proof that", "it proves", "behind the scenes of", "little did", "changed everything"];

const modeStory: Record<string, string> = {
  auto: "choose the strongest sourced detail for this audience. Use the response to comparable posts to decide which part deserves the opening",
  launch: "choose a recognizable subject and make its relevance clear to a newcomer. Give enough context to follow the moment without knowing the Page",
  recovery: "return to a subject readers responded to, with a different incident and payoff. Use a familiar detail as the point of entry",
  growth: "lead with a useful discovery or a specific experience worth passing on. Show the detail a reader could retell to someone else",
  traffic: "give the answer on Facebook. For an assigned link, name the specific comparison, account or evidence the article adds. Let other posts stand alone",
  steady: "keep a familiar series and vary one element such as viewpoint, scene or ending. Avoid copying the last installment's opening rhythm",
  link_push: "give each permitted link a distinct, verifiable reading benefit. Compare the promises side by side and replace any that could lead to the same article",
};


// Preserve both the hook and the payoff under the existing history budget.
export function captionExcerpt(caption: string, limit: number) {
  const clean = caption.replace(/(?:\s+#[\p{L}\p{N}_]+)+\s*$/u, "").replace(/\s+/g, " ").trim();
  if (clean.length <= limit) return clean;
  const head = Math.floor(limit * 0.55);
  return clean.slice(0, head).replace(/\s+\S*$/, "") + " … " + clean.slice(head + 3 - limit).replace(/^\S*\s+/, "");
}

export function craftSummary(profile: EditorialProfile, mode: string) {
  return [
    profileGuidance(profile),
    "WRITING STANDARD (every slot, every mode). " + (modeStory[mode] ?? modeStory.auto) + ".",
    "STORY FIRST (before role wording, format or layout). Choose a verified subject, what changed and why this audience cares. Use the strongest specific detail, not a generic hook. Write for the activity and knowledge of this audience without guessing age or personal memories.",
    "When several stories fit, compare source quality and concrete detail first, then Page fit, results of comparable posts, the slot goal and freshness. If evidence is weak, change the angle. Treat historical winners as clues only. Never force a quote, speculation or a weak story to fill a rotation.",
    "Do not repeat a story or event this Page used in the last 14 days. Compare the subject, occasion on its audience date, action and outcome against drafts, bookings and published posts, including events found during research. A different headline or VN date does not reset coverage. For an already covered assignment use its fallback. A distinct verified development or a new episode about the same person is eligible.",
    "Every slot, news or not: check each name, year, title, role and event against a reliable source before writing and drop what you cannot confirm; use quotation marks only when a source gives them verbatim. Apply this to comments too.",
    "SAY IT EARLY: make the subject and stakes clear in the opening. Lead with the event for news, birthdays, anniversaries and tributes.",
    "MAKE THEM FEEL IT. Where appropriate let an observable detail carry the emotion. For factual updates give the consequence and uncertainty. No forced emotion or closing moral.",
    "SOUND LIKE A PERSON: read aloud. Cut only redundancy. Keep the telling detail and natural rhythm. If swapping in another name still works, find a more specific angle. Vary the underlying situation and ending, not just the first words.",
    "Banned filler, even where the Page bio uses it: " + cliches.join(", ") + ".",
    "Read the batch together. Each ordinary post needs its own reason to stop. If two drafts use the same setup and ending, rewrite the weaker one around a different verified detail. Keep assigned events and any required question or image wording.",
    "Choose the natural form for each story, from a brief observation to a reported scene, recollection, comparison or full account. Treat writingGoal as the reader benefit, not a sentence template. Never invent reader experiences or ask for reactions.",
  ].join("\n");
}

export function craftBrief(opts: { profile: EditorialProfile; cold: boolean; mode: string; single: boolean }) {
  return [
    craftSummary(opts.profile, opts.mode),
    "Stay consistent with the Public bio (theme only; do not copy its wording). Compare candidate stories against the actual evidence, photo and audience. Record Angle and Shape in notes.",
    "Q and V make the question or choice clear in the caption or image. C can open with a scene and invite a related experience later. Give context instead of repeating on-image wording. Avoid default first-time questions. For E slots the question is optional. Let stories end naturally.",
    "At most one exact date (month and day) per caption unless chronology requires it.",
    opts.single ? "Use different aspects of this Page's central subject through a different work, decision, performance or context." : "Avoid featuring the same lead twice in a day when equally relevant alternatives exist.",
    "For labelled choices start the comment with the key, one choice per line, using the names in the final image order.",
    "IMAGE TELLS THE SAME STORY: show the actual subject at the relevant time. Preserve event designs. CLEAN only when the photo can carry the story.",
    opts.cold ? "COLD PAGE: make participation accessible without forcing a question. Check reach and relevant replies before drawing conclusions." : "",
  ].filter(Boolean).join("\n");
}
