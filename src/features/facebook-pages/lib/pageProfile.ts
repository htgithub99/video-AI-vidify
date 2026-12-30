// The Page's own identity, stated once at the top of every brief so each post is written for this Page and no other.
import type { FacebookPage } from "../../../types/facebookVia.js";
import { resolveEditorialProfile, type EditorialProfile } from "./editorialProfile.js";
import { topicGroup } from "./topicProfiles.js";

const clean = (s?: string) => (s || "").replace(/\s+/g, " ").trim();

// Named subjects listed in the niche ("A, B & C, D and other …"); empty when the niche lists none.
const sentences = (niche?: string) => clean(niche).split(/(?<=[\p{Ll}\d]{2}\.)\s+/u);
const listSentence = (niche?: string) => sentences(niche).map((s, i) => ({ i, items: s.replace(/\.$/, "").split(/,\s*/) })).sort((a, b) => b.items.length - a.items.length)[0];
export function coreSubjects(niche?: string) {
  const best = listSentence(niche)?.items ?? [];
  const names = best.map(i => i.replace(/^and\s+/i, "").replace(/\s+and other\b.*$/i, "").trim())
    .filter(i => /^[A-Z][\p{L}.'’-]+(\s+(&|[A-Z][\p{L}.'’-]+|[a-z]{1,3}))+$|^[A-Z][\p{L}.'’-]+$/u.test(i) && i.split(/\s+/).length <= 8);
  if (names.length >= 3) return names;
  const only = focusSubject(niche);
  return only ? [only] : [];
}
const genre = /^(music|sports?|football|soccer|basketball|baseball|tennis|golf|hockey|politics|news|entertainment|movies?|films?|cinema|hollywood|country|garden(ing)?|health|general|NFL|NBA|MLB|NHL|MLS|UFC)$/i;
/** A Page about exactly one act, team or person ("Metallica", "Dolly Parton", "Kansas City Chiefs"). */
export function focusSubject(niche?: string) {
  const only = clean(niche).replace(/\.$/, "");
  if (/\b(?:rock|blues|jazz|metal|football|baseball|basketball|soccer|history|recipes|gardening|wildlife|cars|friendships|marriages|legends|hits|concerts|guitar|cinema|films|stories|memories)$/i.test(only)) return undefined;
  return only && only.split(" ").length <= 4 && !genre.test(only) && /^(The )?[A-Z][\p{L}.'’-]+( (&|of|and) [A-Z][\p{L}.'’-]+| [A-Z][\p{L}.'’-]+)*$/u.test(only)
    && !/\b(League|Movies?|Music|News|Politics|Actors?|Showbiz)$/i.test(only) ? only : undefined;
}
const era = (niche?: string) => clean(niche).match(/\b(1[89]\d0s|20\d0s)(?:\s*[–-]\s*(1[89]\d0s|20\d0s))?|(thập niên|những năm)\s+\d{2,4}(\s*[–-]\s*\d{2,4})?/i)?.[0];

export function pageProfileBrief(page: FacebookPage, topic: EditorialProfile["editorialTopic"], audience: string, postCount = 0) {
  const niche = clean(page.niche), bio = clean(page.bio).replace(/[.!\s]+$/, "");
  const subjects = coreSubjects(niche), focus = focusSubject(niche), period = era(niche), g = topicGroup(topic);
  const rel = resolveEditorialProfile(page, topic).lens === "relationships";
  const handle = clean(page.username) ? " (@" + clean(page.username) + ")" : "";
  return [
    "PAGE PROFILE (read before planning; every caption, comment and image must fit this Page and no other):",
    "- Page: " + page.name + handle + (page.facebookPageUrl ? " · " + page.facebookPageUrl : "") + (page.category ? " · " + page.category : "")
      + " · " + (page.followersCount ? page.followersCount + " followers" : "new Page, no followers yet") + (page.websiteUrl ? " · website " + page.websiteUrl : ""),
    // The named list is shown once, as Core subjects.
    niche ? "- What it covers: " + (subjects.length && !focus ? sentences(niche).filter((_, i) => i !== listSentence(niche)!.i).join(" ") || "the people listed under Core subjects." : niche)
      : "- What it covers: not written yet. Infer a narrow theme from the Page name" + (bio ? ", bio" : "") + (page.category ? ", category" : "") + (postCount ? " and its strongest posts" : "")
        + "; keep every post inside that theme, and in the Vietnamese summary propose a one-line niche (kind of subject, era, 5–10 named examples) for the user to save as \"Chủ thể\" in the Page info.",
    bio ? "- Public bio (the promise readers followed for): " + bio + "." : "",
    "- Topic: " + g + " (" + topic + "). Expected readers: " + audience + ".",
    niche && !subjects.length ? "- No named subjects in the description: choose verifiable subjects, people or works that match it, and list the ones you used in the Vietnamese summary so the user can add them to the niche." : "",
    focus ? "- Core subject: " + focus + ". Every post is about " + focus + " or a person, work or moment tied directly to it (members, teammates, coaches, family, duet partners, rivals). Return most often to the ones readers react to most, with a new story each time (never the same story within 14 days)."
      : subjects.length ? "- Core subjects: " + subjects.join("; ") + ". They are starting points, not a closed list. Return most often to the ones readers react to most, with a new story each time (never the same story within 14 days); feature any equally loved figure of the same kind" + (period ? " and roughly the same era (" + period + ")" : "") + " when they have the better story or an event today, and keep widening the circle of people this Page covers." : "",
    rel ? "- Focus: the relationship itself (how they met, how they stayed together, family or friendship moments). A solo career story fits only when it turns on that relationship. Birthdays, tributes and big news are exempt: lead with the person and the event, and bring in the partner or family only when it makes the story better." : "",
    period && !subjects.length ? "- Era: keep subjects within " + period + "." : "",
    "- Fit test for each slot, privately: name the subject and one sentence on why it matches \"What it covers\"; if it does not, choose another subject. Never drift into another Page's niche.",
  ].filter(Boolean).join("\n");
}
