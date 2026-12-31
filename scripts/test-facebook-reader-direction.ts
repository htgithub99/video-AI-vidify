import assert from "node:assert/strict";
import { selectPlanCopy } from "../src/features/facebook-pages/lib/pageEditorial.js";
import { strategyBrief } from "../src/features/facebook-pages/lib/strategyBrief.js";
import { allowedPairs } from "../src/features/facebook-pages/lib/pagePlanRules.js";
import { pages,modes } from "./facebook-plan-fixtures.js";
import { marketingDirection } from "../src/features/facebook-pages/lib/marketingDirection.js";
import type { FacebookPage, FacebookPost } from "../src/types/facebookVia.js";

const question = "Which scene in Alien do you remember best?";
const scene = "Ripley refuses to open the hatch. The captain is on the other side, ordering her to let him in. Would you have opened it?";
const observation = "The captain gives the order. Ripley leaves the hatch shut.";
const detail = "The quarantine rule applies to the captain too.";
const spec = { slotNumber:1, strategy:"Engagement", isLinkSlot:false };
function pick(first:string, second:string, more:Record<string,unknown>={}) {
  return selectPlanCopy([{slotNumber:1,sampleEnglishCaption:first,sampleFirstComment:detail,
    alternateCaption:second,alternateComment:detail,...more}],[spec],1)[0].sampleEnglishCaption;
}
assert.equal(pick(question,scene),scene);
assert.equal(pick(scene,question),scene);
assert.equal(pick(observation,"",{imageText:question}),observation);
assert.equal(pick(observation,scene,{imageText:observation}),scene);
assert.equal(pick(scene,observation,{preferredCopy:"alternate",copyReason:"The unopened door makes the conflict visible."}),observation);
assert.equal(pick(scene,"What do you think?",{preferredCopy:"alternate",copyReason:"Short."}),scene);
assert.equal(pick(scene,"What happened in 2020?",{preferredCopy:"alternate",copyReason:"Specific."}),scene);
assert.equal(pick(observation,question,{factCheck:"Verify the scene."}),question);
assert.throws(()=>pick("Thoughts?",""));
assert.throws(()=>pick("Comment YES if you agree.",""));
const now = Date.parse("2026-12-31T10:00:00+07:00");
const fixture = (metrics: object, comment = "https://example.com/article") =>
  ({ status:"posted",postedAt:new Date(now-86400000).toISOString(),caption:"A scene",comment,metrics } as FacebookPost);
const sample = [fixture({linkClicks:0}), fixture({linkClicks:0, clicksKnown:true}),
  fixture({web:{clicks:5,sessions:0}}), fixture({linkClicks:88},""), fixture({linkClicks:25},"[LINK_BLOG]")];
assert.match(marketingDirection({}, "traffic", now, sample), /3 linked, 2 with measured clicks, 1 with measured sessions/);
assert.match(marketingDirection({}, "traffic", now, sample), /reading demand as a hypothesis/);
assert.match(marketingDirection({}, "traffic", now, Array(5).fill(sample[2])), /similar exposure/);
const priorities = new Set<string>();
let alternatives = 0, flexibleInvites = 0;
for (const [,name,niche] of pages) for (const mode of modes) {
  const page={name,niche,folderName:name,folderPath:"D:/pages/"+name,viaId:"reader"} as FacebookPage;
  const {text}=strategyBrief({page,posts:[],blogs:[],rules:"",now:Date.parse("2026-12-31T10:00:00+07:00"),options:{mode,targetDate:"2027-01-01"}});
  assert.equal(text.split("Choose a story before choosing a format.").length,2);
  const priority = text.split("\n").find(l=>l.startsWith("PAGE STRATEGY:"))!;
  assert.equal(priority,marketingDirection({},mode,now).split("\n")[0]);
  priorities.add(priority);
  assert.equal(text.split("Reading evidence (30d").length,2);
  const schedule=JSON.parse(text.split("\n").find(l=>l.startsWith('{"budget"'))!);
  for (const slot of schedule.choices[0].slots) {
    if (!slot.storyAlternative) continue;
    alternatives++;
    if (slot.optionalInvitation) flexibleInvites++;
    assert.equal(slot.storyAlternative.metric,"shares");
    assert(slot.storyAlternative.formats.length && slot.storyAlternative.playbook);
    assert(!slot.remake && !slot.commentThemes);
    assert(["Q","C","V"].includes(slot.role) && !slot.event && !slot.series);
    assert.equal(slot.storyAlternative.role,"S");
    for (const pair of slot.storyAlternative.allowedPairs) {
      assert(allowedPairs("S",false,false).some(p=>p===pair));
      assert(!pair.startsWith("L10:"));
    }
  }
}
assert(alternatives>0 && flexibleInvites>0);
assert.equal(priorities.size,7);
process.stdout.write("PASS 91 reader briefs, alternative selection and protected constraints\n");
