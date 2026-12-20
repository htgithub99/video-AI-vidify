import assert from "node:assert/strict";
import { formats, webStyle, slotWebBrief, eligibleBlog } from "../src/features/facebook-pages/lib/webEditorial.js";
import { buildLinkDraft } from "../src/features/facebook-pages/lib/linkDraft.js";
import { generatePostLinkHijackAiPlan, normalizeAiMarketingSlots } from "../src/features/facebook-pages/server/services/facebookAiMarketingService.js";
import { FB_DEFAULT_WEB_WRITING_RULES } from "../src/constants/facebookVia.js";
import { AiPlanningFallbackProvider } from "../src/types.js";
import type { FacebookPage, FacebookPost, FacebookPageStrategyReport } from "../src/types/facebookVia.js";

const post = { order: 1, folderName:"post-1", pageFolder: "test", viaId: "local", caption: "Watch the full video of the 2026 live performance", comment: "", metrics: {reactions:0, comments:0, shares:0} } as FacebookPost;
const article = {...post, order: 2, blogUrl:"https://example.org/show", blogStatus:"uploaded", blogTitle:"2026 live performance", blogBody:"https://youtu.be/example", blogMeta:"", blogSlug:"show"} as FacebookPost;
assert(eligibleBlog(post,article));
for (const changes of [{blogTitle:"2025 live performance"},{blogBody:"No clip"},{blogStatus:"draft"},{pageFolder:"other"},{blogBody:"fictionalized https://youtu.be/example"}]) {
  assert(!eligibleBlog(post,{...article,...changes} as FacebookPost));
}
assert.equal(formats.length,12);
const verify = (value:string) => {
  for (const rule of FB_DEFAULT_WEB_WRITING_RULES.RULES_TEXT.split("\n")) assert(value.includes(rule));
  assert(value.includes("CUSTOM_RULE"));
};
for(const [id,label] of formats) {
  assert(webStyle(id,"").startsWith(label));
  const [slot] = normalizeAiMarketingSlots([{slotNumber:1,webFormat:id}], [{slotNumber:1,isLinkSlot:true}] as FacebookPageStrategyReport["nextDaySlots"], "CUSTOM_RULE");
  verify(slotWebBrief(slot));
  assert(slotWebBrief(slot).includes(label));
  assert.equal(slotWebBrief({...slot,isLinkSlot:false}),"");
}
verify(buildLinkDraft(post,[article],"CUSTOM_RULE").proposedNewBlog.productionPromptMarkdown);
let calls=0;
const plan=await generatePostLinkHijackAiPlan({
  targetPost: post, page: {name:"Golden Hits Rewind",folderName:"test"} as FacebookPage, allPagePosts:[article], rescannedBeforeAi:false,showChrome:true,
  webWritingRules:{title:"Web",intro:"",rulesText:"CUSTOM_RULE",updatedAt:""},
  aiDeps:{runChromeChat: async req=>{
    calls++;
    assert.equal(req.allowFallback,false);
    assert.equal(req.chromeHeadless,false);
    verify(req.prompt);
    return {provider:AiPlanningFallbackProvider.GeminiChat,text:JSON.stringify({webFormat:"golden",matchedOrder:2,matchScorePct:93,proposedTitleEn:"Live performance",matchedCommentTemplateEn:"Watch https://wrong.example/test"})};
  }},
});
assert.equal(calls,1);
assert(plan.matchedCommentTemplateEn.endsWith(article.blogUrl));
assert(!plan.matchedCommentTemplateEn.includes("wrong.example"));
assert(plan.proposedNewBlog.productionPromptMarkdown.includes("Golden Hits Rewind"));
verify(plan.proposedNewBlog.productionPromptMarkdown);
console.log("PASS · 12 formats, 6 rules, saved rules, link filters and one simulated Chrome Chat call");
