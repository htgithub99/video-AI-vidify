// How a post should read, per topic group: Page voice, hook formula, answerable questions,
// cliché ban and a cold-Page playbook. Guidance only; the receiving AI adapts it to the subject.
import { topicGroup, type TopicGroup } from "./topicProfiles.js";

const voice: Record<TopicGroup, string> = {
  sports: "a lifelong fan in the stands: energetic, short sentences, team pride, respectful of rivals",
  music: "a warm storyteller who loves the songs: open with a sound, a stage or a radio moment; nostalgic, never syrupy",
  entertainment: "a friend who knows the backstage stories: warm, a little witty, conversational",
  news: "a calm local editor: plain, factual, useful, no opinion on parties or candidates",
  general: "a helpful neighbour: practical, friendly and specific",
};
const hooks: Record<TopicGroup, readonly string[]> = {
  sports: ["Fourth and one. Ten seconds left. He waved off the punt team.", "Nobody wanted him in the draft. Now his jersey hangs in the rafters."],
  music: ["The band wanted to cut the song. She sang it anyway.", "One take, one microphone, and the studio went silent."],
  entertainment: ["He had the role in his hands. Then a TV contract took it away.", "He was 29 when he heard the word Parkinson's. She stayed."],
  news: ["Your water bill changes on Monday. Here is what that means.", "The council voted 5–2 last night. Three things change for you."],
  general: ["One cup of coffee grounds can save your tomato plants.", "Grandma's trick for frost still works, and here is why."],
};
const questions: Record<TopicGroup, string> = {
  sports: "\"Which season made you a fan?\", \"Trade him or keep him?\", \"Where did you watch that game?\"",
  music: "\"Radio or vinyl, how did you first hear it?\", \"Which song plays at your wedding?\", \"Live or studio version?\"",
  entertainment: "\"Mrs. Doubtfire or Dead Poets Society?\", \"Who did you watch it with?\", \"How many years have you been married?\"",
  news: "\"Does this change your commute?\", \"Have you used the new service yet?\"",
  general: "\"Have you tried this?\", \"What did your family do instead?\"",
};
// Pages about couples, families or friendships read better in a relationship voice than a backstage one.
export const bond = /\b(marriage|married|couple|love stor|friendship|friends|family ties|husband|wife|romance)|vợ chồng|cặp đôi|hôn nhân|tình bạn|tình yêu|gia đình/i;
const bondVoice = "a friend who loves real love and friendship stories: warm, tender, a little playful, never syrupy";
const bondHooks = ["They met on a movie set. They never married. They never left.", "He was 29 when he heard the word Parkinson's. She stayed."];
const bondQuestions = "\"How did you two meet?\", \"How many years have you been married?\", \"Who is your oldest friend?\"";
const clean = (s: string) => s.replace(/\s+/g, " ").trim().replace(/[.!\s]+$/, "");

export const cliches = ["still shine", "quiet loyalty", "grace under pressure", "radiate", "stood the test of time", "never wavered",
  "Hollywood's warmest", "one of the most enduring", "a true legend", "forever in our hearts", "what inspires you most", "favorite moment",
  "still resonates", "still warms", "to this day", "forever etched", "a reminder that", "proof that"];

// Reference Pages win by putting one loved person on screen and asking about the reader's own bond with them.
const star: Record<TopicGroup, string> = {
  sports: "one named player or team", music: "one named artist or band", entertainment: "one named star (or one couple)",
  news: "", general: "one named subject",
};

export function craftBrief(opts: { topic?: string; bio?: string; niche?: string; cold: boolean }) {
  const g = topicGroup(opts.topic);
  const rel = g !== "news" && g !== "sports" && bond.test((opts.bio || "") + " " + (opts.niche || ""));
  const bio = opts.bio ? clean(opts.bio).slice(0, 200) : "";
  return [
    "WRITING STANDARD (every slot, every mode). Page voice: " + (rel ? bondVoice : voice[g]) + (bio ? ". Stay consistent with the theme of the Public bio in PAGE PROFILE (theme only; do not copy its wording)" : "")
      + ". Never invent personal memories, family anecdotes or feelings for the Page or for real people. Every slot, news or not: check each name, year, title, role and event against a reliable source (an official bio, a major outlet or Wikipedia backed by one) before writing, and drop what you cannot confirm; put words in quotation marks only when a source gives them verbatim, otherwise paraphrase without quotes.",
    "REASON TODAY AND TENSION (every slot): note privately why this story is worth posting today (a news item, a round-number anniversary, a birthday, the season or a holiday, a Core-subject event from the timely check, or a subject fans are discussing now) and use that reason in the caption; only when the timely check found nothing for the slot may it be an undated story, and the notes say so. Each post turns on one tension (a loss, a secret now public, a rejection, a risk, an unlikely resemblance, someone underestimated) and the closing question is about that tension.",
    "Line 1 (under 12 words) is a moment, a conflict or an image that makes a scroller stop; never open with a date, \"In 19xx\", \"On <date>\", a list of names or credits. Examples of the shape: "
      + (rel ? bondHooks : hooks[g]).map(h => "\"" + h + "\"").join(" / ") + ". Then 2–4 short sentences: what happened, the turning point, one true detail most fans do not know. Short paragraphs, one idea each. At most one exact date (month and day) per caption, years are fine; at most one other figure; no list of credits.",
    "End with a question a reader can answer in 1–5 words that touches their own life, e.g. " + (rel ? bondQuestions : questions[g])
      + ". For Q, C and V slots that question is the first line of the caption (and on the image when the layout carries text); never leave the caption as a statement. For E slots the question is optional: end on the moment when a question would feel forced, and never ask for reactions.",
    "Skip trivia that has already gone viral many times unless you add a detail most fans have not seen; never repeat a story or event this Page used in the last 14 days, but do return to the stars readers love most with a new story: fans follow a person, not a topic. Never feature the same person or couple in two posts on the same day for this Page, not even as one choice in a V or grid; check the day's existing drafts. Banned filler, even where the Page bio uses it: "
      + cliches.map(c => "\"" + c + "\"").join(", ") + ".",
    star[g] ? "Q and C center " + (rel ? "one named couple or pair of friends" : star[g]) + " with a big, clear photo of them; ask about the reader's own bond with them (first role or song they remember, since when they have been a fan, who they shared it with). Several names belong only in V slots." : "",
    "First comment: one more small true story that continues the post and leaves room for readers to add theirs; never praise only, never a promise to feature replies unless a recap post is actually scheduled. When the image labels choices (A–I, numbers or names), start the comment with the key, one choice per line (\"A: name\"), then the new detail as its own sentence.",
    opts.cold ? "COLD PAGE (recent posts median under 5 reactions and comments at 24h): favour posts that are easy to answer, put the question in line 1, and in the Vietnamese summary remind the user to reply to every comment within the first hour with a sentence that adds something, to check real reach in Meta Business Suite, and to share the strongest post to their profile or a relevant group only where its rules allow." : "",
  ].filter(Boolean).join("\n");
}
