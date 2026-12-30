import assert from "node:assert/strict";
import { pages } from "./facebook-plan-fixtures.js";
import { analyzeFacebookPageStrategy } from "../src/features/facebook-pages/lib/facebookPageStrategyEngine.js";
import { strategyBrief } from "../src/features/facebook-pages/lib/strategyBrief.js";
import { resolveEditorialPlan } from "../src/features/facebook-pages/lib/editorialPlan.js";
import { commitments, linksSeparated } from "../src/features/facebook-pages/lib/postingWindows.js";
import { normalizeAiMarketingSlots } from "../src/features/facebook-pages/server/services/facebookAiMarketingService.js";
import type { FacebookPage, FacebookPost, PageDevelopment } from "../src/types/facebookVia.js";

const day = 86400000, now = Date.parse("2026-12-30T00:00:00Z"), targetDate = "2026-12-31";
const date = (offset: number) => new Date(now + offset * day).toISOString();
for (const [topic, name, niche, subject] of pages) {
  const page = {name, niche, viaId:"v", folderName:name, folderPath:"D:/SEO FACEBOOK/pages/"+name} as FacebookPage;
  const posts = Array.from({length:10}, (_,i) => ({
    viaId:"v", pageFolder:name, order:i+1, folderName:String(i+1), status:"posted", postedAt:date(-i-2),
    caption:subject+" "+i, comment:"", notes:"", assets:[], blogAssets:[], blogTitle:"", blogBody:"", blogUrl:"", postUrl:"",
    metrics:{reactions:50, comments:10, shares:5, reach:700, missing:[], fetchedAt:date(-i-1),
      history:[{at:date(-i-1), reactions:50, comments:10, shares:5, reach:700}]}
  } as unknown as FacebookPost));
  const expected = ["nfl","soccer","basketball","baseball","sports"].includes(topic) ? [6,8]
    : ["country","music","general"].includes(topic) ? [10,12] : [];
  for (const n of [6,8,10,12]) {
    const previous = {mode:"launch",startDate:date(2-n).slice(0,10)} as PageDevelopment;
    const options = {mode:"launch" as const,targetDate};
    const {text} = strategyBrief({page,posts,blogs:[],rules:"",previous,now,options});
    const copy = JSON.parse(text.split("\n").find(l=>l.startsWith('{"budget"'))!).choices[0];
    const report = analyzeFacebookPageStrategy(page,posts,now,"vi",options,previous,3);
    assert.equal(report.audience.topic, topic);
    assert.equal(copy.maxNewLinks, Number(expected.includes(n)), topic+" copy "+n);
    assert.equal(report.nextDaySlots.filter(s=>s.isLinkSlot).length, copy.maxNewLinks, topic+" JSON "+n);
  }
  const delayed = {...posts[0], comment:"https://example.org/story",
    metrics:{...posts[0].metrics,web:{linkedAt:date(0)}}} as FacebookPost;
  const today = {targetDate:date(0).slice(0,10), mode:"traffic" as const};
  assert.ok(!analyzeFacebookPageStrategy(page,[delayed],now,"vi",today,undefined,2).nextDaySlots.some(s=>s.isLinkSlot));
}

const page = {name:"Country Radio Keepsakes",niche:"Classic country",folderName:"demo"} as FacebookPage;
const options = {mode:"link_push" as const,targetDate};
const report = analyzeFacebookPageStrategy(page,[],now,"vi",options,undefined,4);
const captions = [
  "Listen for the fiddle behind the guitar and how the harmony changes as the song moves into its last chorus.",
  "Which country duet makes you turn up the radio on a long drive home?",
  "A single guitar opens the second verse before the drums come back in and change the pace of the recording.",
  "What live performance do you remember for the sound of the crowd?",
];
const rows = report.nextDaySlots.map((slot,i)=>({
  slotNumber:i+1, position:[1,3,2,4][i], sourceId:0, topicAndHookAngle:"Góc nghe "+i,
  sampleEnglishCaption:captions[i], sampleFirstComment:slot.isLinkSlot?"More details here. [LINK_BLOG]":"A closer listen.",
  blogTopicAndAngle:"Chi tiết bản thu "+i, captionForm:slot.isLinkSlot?"hybrid":"quick"
}));
const result = resolveEditorialPlan(rows,report,[],targetDate,now);
assert.deepEqual(result.specs.map(s=>s.isLinkSlot),[true,false,true,false]);
assert.deepEqual(result.selected.map(s=>s.sampleEnglishCaption),captions);
const fixed = [{minute:510,link:true},{minute:620,link:true}];
assert.ok(linksSeparated(fixed,[{timeVn:"13:00",isLinkSlot:false}]));
assert.ok(!linksSeparated(fixed,[{timeVn:"13:00",isLinkSlot:true}]));
const album = {status:"draft",scheduledAt:targetDate+"T19:00:00+07:00",metrics:{insights:{fbAttachmentType:"multi_photo"}},
  assets:Array.from({length:3},()=>({mediaType:"image"})),comment:"",caption:"",blogAssets:[]} as unknown as FacebookPost;
assert.ok(commitments([album],targetDate).booked[0].album);
const specs = result.specs.filter(s=>!s.isLinkSlot).map(s=>({...s,layoutChoices:["L10","L01"] as ("L10"|"L01")[]}));
const requests = rows.map(r=>({...r,layoutId:"L10"}));
for (const taken of [false,true]) {
  const slots = normalizeAiMarketingSlots(requests,specs,undefined,"",report.audience,false,taken);
  assert.equal(slots.filter(s=>s.layoutId==="L10").length, taken?0:1);
}
console.log("PASS 52 launch comparisons, 13 delayed links, AI reordering and album limits");
