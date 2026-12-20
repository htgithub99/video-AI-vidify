import assert from "node:assert/strict";
import { cleanPlanCaptions, pageCaption, readyPageCaption } from "../src/features/facebook-pages/lib/pageCaption.js";
import { captionTags } from "../src/features/facebook-pages/lib/pageHashtags.js";
import { hashtagKeys, segment } from "../src/features/facebook-pages/lib/marketingAnalytics.js";
import type { FacebookPost } from "../src/types/facebookVia.js";

const original = "According to NFL.com on December 18, the Chiefs adjusted.\n\nWhat changed?\n#ChiefsKingdom #NFL";
const expected = original.replace("NFL.com", "the NFL");
for (const [input, output] of [
  [original, expected],
  ["According to the NFL.com, it worked.", "According to the NFL, it worked."],
  ["According to [ESPN](https://espn.com/nfl), it worked.", "According to ESPN, it worked."],
  ["Theo VnExpress.net, kết quả đã có.", "Theo VnExpress, kết quả đã có."],
  ["The play (https://example.org/a).", "The play."],
  ["What changed?\nhttps://news.example.co.uk/path?a=1&b=2\n\n#NFL", "What changed?\n\n#NFL"],
  ["Score: 21–17. www.example.com/path #NFL", "Score: 21–17. #NFL"],
  ["news.example.com.vn/a?x=2", ""],
  ["https://nfl.com/news", ""],
  ["Contact us@example.com", "Contact"],
  ["A.J. Brown, U.S. fans, 4.5M views, 3.14% #NFL", "A.J. Brown, U.S. fans, 4.5M views, 3.14% #NFL"],
]) {
  assert.equal(pageCaption(input), output);
  assert.equal(pageCaption(output), output);
}
const brief = "Reference\nhttps://nfl.com/story\n\n" + original + "\n\nComment\nhttps://blog.example.com/a";
const formatted = expected.replace("?\n#", "?\n\n#");
assert.equal(cleanPlanCaptions(brief, [{ sampleEnglishCaption: original }]), brief.replace(original, formatted));
assert.equal(readyPageCaption(formatted), formatted);
assert.equal(readyPageCaption("The #Chiefs won! #NFL #nfl #FYP"), "The Chiefs won!\n\n#Chiefs #NFL");
assert.equal(readyPageCaption("Who is #1? #viral #trending"), "Who is #1?");
assert.equal(readyPageCaption("According to NFL.com, they won.", {strategy:"Engagement"}, ["#NFL", "Kansas City", "#nfl", "FYP", "#KC"]), "According to the NFL, they won.");
const tags = ["NFL", "#Chiefs", "#Mahomes", "#KC", "#Football", "#SuperBowl"];
for (const [context, max] of [[undefined,5], [{strategy:"Hybrid"},2], [{strategy:"Storytelling"},2], [{newsSource:{}},2], [{imageSourceMode:"AI_GENERATED"},1], [{imageSourceMode:"FB_NATIVE_COLOR"},0], [{strategy:"Engagement",newsSource:{}},0]] as const) {
  assert.equal(captionTags(readyPageCaption("A win!", context, tags)).length, max);
}
assert.equal(readyPageCaption("a".repeat(114), {imageSourceMode:"FB_NATIVE_COLOR"}, tags), "a".repeat(114));
assert.equal(readyPageCaption("Your favorite song?\n\n#Country", {strategy:"Engagement"}, tags), "Your favorite song?");
assert.equal(readyPageCaption("A story.", {strategy:"Storytelling"}, []), "A story.");
assert.equal(readyPageCaption("Final story. #Music", {strategy:"Storytelling",omitHashtags:true}, tags), "Final story.");
const shared = {strategy:"Hybrid", usedHashtagSets:new Set<string>()};
assert.equal(readyPageCaption("One!",shared,tags), "One!\n\n#NFL #Chiefs");
assert.equal(readyPageCaption("Two!",shared,tags), "Two!\n\n#NFL #Mahomes");
assert.deepEqual(captionTags("#ThểThao #thểthao #U23 https://foo.com/#ignored"), ["#ThểThao", "#U23"]);
const posts = ["#NFL #nfl #KC", "#NFL", "No tags"].map((caption,i) => ({caption, metrics:{reactions:i+1,comments:i,shares:0}} as FacebookPost));
const rows = segment(posts, hashtagKeys);
assert.deepEqual(rows.map(row=>[row.name,row.measured,row.median]), [["#nfl",2,1.5],["#kc",1,1],["Không có hashtag",1,3]]);
console.log("Page caption tests passed");
