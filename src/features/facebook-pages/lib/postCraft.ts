// How a post should be chosen and written, per topic group. The aim is a real editor's judgement:
// pick the story first, say what it is about at once, then stop. Guidance only, not a template.
import { topicGroup, type TopicGroup } from "./topicProfiles.js";

const voice: Record<TopicGroup, string> = {
  sports: "a lifelong fan talking to other fans in the stands: quick, proud, respectful of rivals",
  music: "someone who grew up with these songs on the radio and loves the people who sang them",
  entertainment: "a friend who loves these movies and always knows one more story about the people in them",
  news: "a calm local editor: plain, factual, useful, no opinion on parties or candidates",
  general: "a neighbour who has actually done it and tells you how",
};
// Pages about couples, families or friendships read better in a relationship voice than a backstage one.
export const bond = /\b(marriage|married|couple|love stor|friendship|friends|family ties|husband|wife|romance)|vợ chồng|cặp đôi|hôn nhân|tình bạn|tình yêu|gia đình/i;
const bondVoice = "a friend who loves real love and friendship stories, and tells them simply";

const wins: Record<TopicGroup, string> = {
  sports: "the deciding minute, a player who was written off, a comeback from injury, what a team meant to someone",
  music: "the life behind the song: family, loss, a comeback, a friendship between artists. A recording fact alone is weak",
  entertainment: "a role nearly lost, a real friendship, parents and children, a private struggle now public, a kindness someone witnessed",
  news: "what changes for the reader: money, travel, school, safety, dates",
  general: "one thing that works today, or a family habit everyone recognises",
};
// Rhythm samples written by hand. They show how directly a post can speak; the facts belong to other posts.
const samples: Record<TopicGroup, readonly string[]> = {
  sports: ["The Chiefs won two games the year before Andy Reid showed up.\n\nThen they started 9-0.", "Derrick Thomas or Tony Gonzalez? One snap, season on the line. Who's on the field?"],
  music: ["Dolly's dad never learned to read.\n\nSo she started mailing free books to kids. Millions of them.", "Radio or vinyl? How did you first hear Jolene?"],
  entertainment: ["Happy birthday, Sally Field!\n\nSpielberg wasn't sure about her for Lincoln. She asked for one more test, and she got the part.",
    "Michael J. Fox shot his sitcom all day and Back to the Future all night.\n\nFor months, he barely slept.", "Rocky or Rambo? Which Stallone is yours?"],
  news: ["Your water bill goes up Monday. For most homes it's about $6 a month.\n\nHere's who can apply to skip it."],
  general: ["Frost tonight? Throw an old bedsheet over the tomatoes before sundown.\n\nTake it off in the morning, or they'll cook."],
};
const bondSamples: readonly string[] = ["Carl Dean hardly ever watched Dolly Parton sing.\n\nIt made him nervous, she told Johnny Carson. They were married 58 years.",
  "Sonny or Cher? Who did you like first?"];
const questions: Record<TopicGroup, string> = {
  sports: "\"Trade him or keep him?\", \"Where did you watch that game?\"",
  music: "\"Live or studio version?\", \"Who did you first hear it with?\"",
  entertainment: "\"Which one made you a fan?\", \"Who did you watch it with?\"",
  news: "\"Does this change your commute?\", \"Have you used the new service yet?\"",
  general: "\"Have you tried this?\", \"What did your family do instead?\"",
};
const bondQuestions = "\"When did you first notice them together?\", \"Which of their movies did you see first?\", \"Who do you watch them with?\"";
const clean = (s: string) => s.replace(/\s+/g, " ").trim().replace(/[.!\s]+$/, "");

// Phrases that make a caption sound generated. scripts/check-facebook-post.mjs flags the same list.
export const cliches = ["still shine", "quiet loyalty", "grace under pressure", "radiate", "stood the test of time", "never wavered",
  "one of the most enduring", "a true legend", "forever in our hearts", "what inspires you most", "favorite moment",
  "still resonates", "still warms", "to this day", "a reminder that", "proof that", "it proves", "behind the scenes of", "little did", "changed everything"];

// Reference Pages win by putting one loved person on screen and asking about the reader's own bond with them.
const star: Record<TopicGroup, string> = {
  sports: "one named player or team", music: "one named artist or band", entertainment: "one named star (or one couple)",
  news: "", general: "one named subject",
};

const modeStory: Record<string, string> = {
  auto: "the strongest story wins, whatever its series",
  launch: "the biggest, most loved names; a stranger must get it in two seconds",
  recovery: "people and subjects this Page's readers already answered, with a new story",
  growth: "stories people send to someone: family, a comeback, a loss, a kindness",
  traffic: "for the link slot, a story with real extra material to read; elsewhere the strongest story",
  steady: "the Page's familiar series, changing one thing at a time",
  link_push: "the two stories with the most real extra material carry the links; the rest win replies",
};

/** The same editorial standard, condensed for the in-app planner that returns one JSON object. */
export function craftSummary(topic?: string) {
  const g = topicGroup(topic);
  return "EDITORIAL STANDARD for every English caption. Choose the story first: \"<who> <what happened>, and fans care today because <reason>\"; put that sentence in topicAndHookAngle in Vietnamese. Stories that win here: " + wins[g]
    + ". The first two lines already say who it is about and what happened; a birthday, a death, an anniversary or news is stated in line 1. Voice: " + voice[g]
    + ". Write what you would say aloud: contractions, short words, uneven sentence lengths, real details instead of qualities (grace, legacy, loyalty). No em dashes, no \"not X but Y\", no \"nearly four decades\", no trailing \"proving…\", no closing moral. Each post in the day has a different shape. Reread and cut a fifth. visualDirection shows the person named in line 1. Rhythm samples, never to be reused: "
    + samples[g].map(s => "• " + s.replace(/\n+/g, " / ")).join(" ");
}

export function craftBrief(opts: { topic?: string; bio?: string; niche?: string; cold: boolean; mode?: string; today?: readonly string[] }) {
  const g = topicGroup(opts.topic);
  const rel = g !== "news" && g !== "sports" && bond.test((opts.bio || "") + " " + (opts.niche || ""));
  const bio = opts.bio ? clean(opts.bio).slice(0, 200) : "";
  return [
    "STORY FIRST (before role wording, format or layout). For each slot find three candidates and finish the sentence \"<who> <what happened>, and fans care today because <reason>.\" No sentence, no story. Pick by: how loved the person is, what was really at stake, why today, whether a genuine photo of exactly this person and moment exists, not told here in 14 days. Save it in notes as \"Angle: …\". Stories that win for this topic: "
      + wins[g] + ". In this mode favour " + (modeStory[opts.mode ?? "auto"] ?? modeStory.auto) + ". Role, format and layout serve the story: within the slot's allowedPairs take the pair that shows it best.",
    "WRITING STANDARD (every slot, every mode). Page voice: " + (rel ? bondVoice : voice[g]) + (bio ? ". Stay consistent with the theme of the Public bio in PAGE PROFILE (theme only; do not copy its wording)" : "")
      + ". Never invent memories, anecdotes or feelings for the Page or for real people. Every slot, news or not: check each name, year, title, role and event against a reliable source before writing and drop what you cannot confirm; use quotation marks only when a source gives them verbatim.",
    "SAY IT EARLY: the first two lines and a glance at the image tell who this is about and what happened. For a birthday, a death, an anniversary or news, line 1 is the event itself (\"Happy 80th birthday, …!\", \"We lost … last week.\"). Otherwise line 1 is the most surprising true thing, with the person's name in it or right after it.",
    "SIX SHAPES, chosen by the story, never the same one twice in a day (notes: \"Shape: …\"): plain news or wish plus one detail · one scene in order · one blunt sentence and a photo · a choice between real options · a memory question · a longer story with one turn.",
    "SOUND LIKE A PERSON: write what you would say out loud to a fan. Contractions, short words, uneven sentence lengths. Real things (a phone call, a borrowed truck, a dad who couldn't read) instead of qualities (grace, warmth, legacy). No em dashes, no \"not X but Y\", no \"nearly four decades later\", no trailing \"proving…\" or \"turning…\", no last line that explains the feeling. At most one exact date (month and day) per caption, years only when they matter. Banned filler, even where the Page bio uses it: "
      + cliches.map(c => "\"" + c + "\"").join(", ") + ".",
    "Rhythm samples (learn how plainly they speak; do not reuse their words or subjects):\n" + (rel ? [samples[g][0], ...bondSamples] : samples[g]).filter(s => !opts.today?.some(name => s.includes(name))).map(s => "• " + s.replace(/\n+/g, " / ")).join("\n"),
    "Endings: For Q, C and V slots that question is the first line of the caption (and on the image when the layout carries text) and can be answered in 1–5 words (when the slot has an event, the event is line 1 and the question line 2), e.g. " + (rel ? bondQuestions : questions[g])
      + ". Every other slot stops where the story is best; at most half of the day's posts end on a question. For E slots the question is optional. Never ask for reactions.",
    "Skip trivia that has already gone viral many times; never repeat a story or event this Page used in the last 14 days, but do return to the stars readers love most with a new story: fans follow a person, not a topic. Never feature the same person or couple in two posts on the same day for this Page, not even as one choice in a V or grid.",
    star[g] ? "Q and C center " + (rel ? "one named couple or pair of friends" : star[g]) + " with a big, clear photo; ask about the reader's own bond with them (first role or song, since when a fan, who they shared it with). Several names belong only in V slots." : "",
    "First comment: one more small true thing in the same plain voice; no praise-only lines, no promise to feature replies. When the image labels choices (A–I, numbers or names), start the comment with the key, one choice per line (\"A: name\"), then the new detail.",
    "IMAGE TELLS THE SAME STORY: the person named in line 1 is the main face; never illustrate one person's story with photos of others. An event is written on the image whenever the slot offers a text treatment. CLEAN only when the photo alone already tells it.",
    "SECOND PASS: reread as a tired person scrolling at night. Cut a fifth, delete sentences that only explain, rewrite anything you would not say aloud.",
    opts.cold ? "COLD PAGE (recent posts median under 5 reactions and comments at 24h): favour posts that are easy to answer, and in the Vietnamese summary remind the user to reply to every comment within the first hour with a sentence that adds something, to check real reach in Meta Business Suite, and to share the strongest post to their profile or a relevant group only where its rules allow." : "",
  ].filter(Boolean).join("\n");
}
