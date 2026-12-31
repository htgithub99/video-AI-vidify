import assert from "node:assert/strict";
import type { FacebookPage, PageGrowthMode } from "../src/types/facebookVia.js";
import { pageAudience } from "../src/features/facebook-pages/lib/pageAudience.js";
import { resolveEditorialProfile, captionIntent } from "../src/features/facebook-pages/lib/editorialProfile.js";
import { focusSubject } from "../src/features/facebook-pages/lib/pageProfile.js";
import { selectPlanCopy } from "../src/features/facebook-pages/lib/pageEditorial.js";
import { strategyBrief } from "../src/features/facebook-pages/lib/strategyBrief.js";
import { resolveLinkSlotCommentPair } from "../src/features/facebook-pages/lib/facebookPageStrategyEngine.js";
import { growthModes } from "../src/features/facebook-pages/lib/pageAnalysisOptions.js";
import { captionExcerpt, craftSummary } from "../src/features/facebook-pages/lib/postCraft.js";
import { assignFormats, dailyFormats, formatLabel, formatOptions, isContentFormat, type ContentFormat } from "../src/features/facebook-pages/lib/contentFormats.js";

const film = resolveEditorialProfile({ name: "Reels", niche: "Classic Hollywood movies", bio: "", category: "" }, "film");
const friends = resolveEditorialProfile({ name: "Duos", niche: "Hollywood friendships and marriages", bio: "", category: "" }, "film");
assert.match(craftSummary(film, "growth"), /screen lives crossed/);
assert.match(craftSummary(friends, "growth"), /what one did for the other/);
assert.equal(assignFormats(["S"], "entertainment", [], [], film.lens)[0], "backstage");
assert.equal(assignFormats(["S"], "entertainment", [], [], friends.lens)[0], "friendship");
for (const role of ["S", "I", "J"]) {
  const angles = formatOptions(role, "entertainment", "film");
  for (const desired of ["family", "friendship", "kindness", "milestone"] as const) {
    assert.ok(angles.includes(desired) && isContentFormat(desired));
    const used: ContentFormat[] = angles.filter(f => f !== desired);
    assert.equal(assignFormats([role], "entertainment", used, [], "film")[0], desired);
  }
  for (const group of ["news", "general"] as const) {
    assert.ok(!formatOptions(role, group, group).includes("family"));
    assert.ok(formatOptions(role, group, group).includes("impact"));
  }
  assert.ok(formatOptions(role, "sports", "nfl").includes("family"));
  assert.ok(formatOptions(role, "music", "metal").includes("family"));
}
for (const strategy of ["Storytelling", "Hybrid", "Golden Storytelling"]) {
  assert.match(captionIntent(film, strategy), /friendship/);
  assert.match(captionIntent(film, strategy), /family/);
}

const page = (niche: string, bio = "", name = "Studio X") =>
  ({ niche, bio, name, folderName: name, viaId: "test", folderPath: "D:/SEO FACEBOOK/pages/" + name } as FacebookPage);
const profile = (p: FacebookPage) => resolveEditorialProfile(p, pageAudience(p, []).topic);
const cases = [
  ["Hollywood celebrity friendships and marriages", "relationships"],
  ["Classic Hollywood film production and casting", "film"],
  ["Country music at the Super Bowl", "country"],
  ["Classic country music, family ties and studio sessions", "country"],
  ["Blues guitar riffs and live jams", "blues"],
  ["College football and SEC recruiting", "college"],
  ["Thrash metal concerts and family ties", "metal"],
  ["Gardening tips", "gardening"], ["Wildlife photography", "wildlife"],
  ["Home cooking", "cooking"], ["Vintage American cars", "cars"],
  ["American military history", "history"], ["", "general"],
] as const;
assert.equal(profile(page("Hollywood", "Celebrity marriages and friendships")).lens, "relationships");
assert.ok(profile(page("Film news and public policy in Hollywood")).sensitive);
assert.equal(focusSubject("Classic Rock"), undefined);
assert.equal(focusSubject("College Football"), undefined);
assert.equal(focusSubject("Dolly Parton"), "Dolly Parton");
const now = Date.parse("2026-12-29T10:00:00+07:00");
for (const [niche, expected] of cases) {
  const p = page(niche);
  const a = profile(p);
  assert.equal(a.lens, expected, niche);
  assert.equal(profile(page(niche, "", "Studio Y")).lens, expected);
  assert.notEqual(captionIntent(a, "I"), captionIntent(a, "J"));
  for (const mode of Object.keys(growthModes) as PageGrowthMode[]) {
    const brief = strategyBrief({ page:p, posts:[], blogs:[], rules:"", now, options:{ mode, targetDate:"2026-12-30" } }).text;
    const marker = "EDITORIAL LENS [" + expected + "]";
    assert.ok(brief.includes(marker) && craftSummary(a, mode).includes(marker), mode + " " + niche);
    assert.doesNotMatch(brief, /60-year-old|cut a fifth|Who did you watch it with/);
    assert.match(brief, /"writingGoal":/);
  }
}
// A new Page can rotate even with no history. A retry must reproduce its brief.
for (const [lens, roles] of [["film", ["S","Q","J"]], ["relationships", ["E","Q","I"]]] as const) {
  const variants = new Set<string>();
  const seen = new Set<ContentFormat>();
  for (const mode of Object.keys(growthModes) as PageGrowthMode[]) {
    const pick = (date: string) => dailyFormats(roles,"entertainment",[],date,"brand-new-page",lens,[],mode);
    const first = pick("2026-12-31");
    assert.deepEqual(pick("2026-12-31"), first);
    variants.add(first.join(","));
    for (let d=1;d<=28;d++) {
      const formats = pick("2027-01-" + String(d).padStart(2,"0"));
      assert.equal(new Set(formats).size, roles.length);
      for (const f of formats) {
        seen.add(f);
        assert.ok(!["secret","fan_whatif","quote","project_news"].includes(f));
        if (lens==="relationships") assert.ok(!["career_timeline","backstage"].includes(f));
      }
    }
    assert.ok(!dailyFormats(roles,"entertainment",[],"2026-12-31","brand-new-page",lens,[first[0]],mode).includes(first[0]));
  }
  assert.ok(variants.size >= 3, lens);
  for (const f of ["family","friendship","kindness","milestone","then_now"] as const) assert.ok(seen.has(f),lens+" "+f);
}
assert.notEqual(formatLabel("then_now","entertainment","film"),formatLabel("then_now","entertainment","relationships"));
assert.match(formatLabel("then_now","entertainment","relationships"), /marriage/);
const excerpt = captionExcerpt("The singer walked in. " + "A different sentence. ".repeat(15) + "Who played the last note? #music", 100);
assert.ok(excerpt.startsWith("The singer") && excerpt.endsWith("Who played the last note?") && excerpt.length <= 100);
const question = "What sound do you always notice when this record starts playing?";
const detail = "The engineer left the tape running while the train passed the studio and the band waited in silence.";
const row = { slotNumber: 1, sourceId: 1, sampleEnglishCaption: "They kept the original take. " + detail + " " + question,
  engagementQuestion: question, sampleFirstComment: "Listen for the whistle just before the chorus." };
const spec = { slotNumber: 1, strategy: "Engagement", isLinkSlot:false, wordRange:[10,30] as [number, number] };
assert.equal(selectPlanCopy([row], [spec], 1)[0].sampleEnglishCaption, row.sampleEnglishCaption);
assert.equal(selectPlanCopy([row], [{...spec,wordRange:[10,50]}], 1)[0].sampleEnglishCaption, row.sampleEnglishCaption);
assert.throws(() => selectPlanCopy([row], [{...spec,wordRange:[10,50]}], 1, undefined, ["A different lead. " + detail + " " + question]), /Trùng/);
assert.throws(() => selectPlanCopy([row], [{...spec,wordRange:[10,50]}], 1, undefined,
  ["Only the bass player stayed in the room. " + question]), /Trùng/);
assert.ok(!formatOptions("V","entertainment","relationships").includes("career_timeline"));
const pair = resolveLinkSlotCommentPair({sampleFirstComment:"Compare the two studio takes.\n[LINK_BLOG]", sampleSecondComment:""}, {fallbackDomainHint:"https://example.org/takes"});
assert.match(pair.delayedLinkComment,/Compare the two studio takes\.\s+https:\/\/example.org\/takes/);
assert.equal(pair.minuteZeroSeedComment, "");
assert.equal(resolveLinkSlotCommentPair({sampleFirstComment:"@followers What do you think?",sampleSecondComment:"[LINK_BLOG]"}).minuteZeroSeedComment, "");
const observation = "Listen for the bass just before the second chorus.";
assert.equal(resolveLinkSlotCommentPair({sampleFirstComment:observation,sampleSecondComment:"[LINK_BLOG]"}).minuteZeroSeedComment, observation);
process.stdout.write("PASS 13 new-page scenarios x 7 modes, full-copy integrity, duplicate body and delayed link benefit" + "\n");
