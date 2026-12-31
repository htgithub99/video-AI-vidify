import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MarketingDashboard } from "../src/features/facebook-pages/components/MarketingDashboard";
import { parseWebRows } from "../src/features/facebook-pages/components/MarketingImport";
import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { stats, decision, median, linkType, day, measured, samples } from "../src/features/facebook-pages/lib/marketingAnalytics";
import { analyzeFacebookPageStrategy, computeBlogFunnelKpis } from "../src/features/facebook-pages/lib/facebookPageStrategyEngine";
import { emptyFacebookPostMetrics } from "../src/constants/facebookVia";
import type { FacebookPost, FacebookPage } from "../src/types/facebookVia";
import { normalizePostMetrics } from "../src/features/facebook-pages/server/services/facebookScanService";
import { getLinkAnalysis, generateAndSaveFacebookAiMarketingPlan, generatePostLinkHijackAiPlan, type FacebookMarketingAiExecutionDeps, hasVietnamesePlanText } from "../src/features/facebook-pages/server/services/facebookAiMarketingService";
const now = Date.now(),
  at = new Date(now).toISOString();
const page = { name: "Fixture", niche: "Country", followersCount: 100, folderName: "demo", websiteUrl: "", bio: "" } as FacebookPage;
function fixture(i: number): FacebookPost {
  return {
    id: String(i),
    order: i,
    folderName: String(i),
    postedAt: new Date(now - (2 + i * 0.7) * day).toISOString(),
    postUrl: "",
    status: "posted",
    assets: [],
    blogAssets: [],
    comment: "https://example.org/article",
    blogTitle: "",
    blogSlug: "",
    blogUrl: "",
    blogBody: "",
    caption: "Test " + i,
    metrics: {
      ...emptyFacebookPostMetrics(),
      reach: 100,
      reactions: 600,
      fetchedAt: at,
      web: { clicks: 10, impressions: 200, sessions: 3, views: 5, revenue: 0.05 },
    },
  } as FacebookPost;
}
async function run() {
  assert.equal(hasVietnamesePlanText({slots:[{topicAndHookAngle:"Tranh luan am nhac ve buoc ngoat cua Dolly Parton"}]}),false);
  assert.equal(hasVietnamesePlanText({slots:[{topicAndHookAngle:"Ký ức về album của Dolly Parton".normalize("NFD"),sampleEnglishCaption:"This is a story about country music."}]}),true);
  assert.equal(hasVietnamesePlanText({slots:[{visualDirection:"Su dung mot anh tu lieu that"}],weekly:"Kế hoạch tuần"}),false);
  const all = Array.from({ length: 16 }, (_, i) => fixture(i));
  assert.equal(median([1123, 278, 840, 23, 6, 134]), 206);
  assert.equal(measured(emptyFacebookPostMetrics()), false);
  assert.equal(measured({ ...emptyFacebookPostMetrics(), fetchedAt: at }), true);
  assert.equal(stats(all).ctr, 5);
  assert.equal(computeBlogFunnelKpis(page, all).avgLinkCtrPct, 5);
  const item = fixture(1);
  item.metrics.web = { clicks: 0 };
  assert.equal(stats([item]).ctr, null);
  item.metrics.web.impressions = 100;
  assert.equal(stats([item]).ctr, 0);
  item.comment = "";
  item.blogTitle = "Draft";
  assert.equal(linkType(item), "Chưa rõ");
  const m = normalizePostMetrics(item.metrics);
  assert.equal(m.web?.clicks, 0);
  assert.equal(samples(m).length, 1);
  assert.equal(samples({ ...m, fetchedAt: new Date(now + 1000).toISOString() }).length, 2);
  for (const [n, stage] of [
    [0, 1],
    [2, 1],
    [5, 3],
    [11, 4],
    [16, 5],
  ]) {
    const posts = all.slice(0, n);
    const d = decision(posts, now);
    assert.equal(d.stage, stage);
    const report = analyzeFacebookPageStrategy(page, posts, now);
    assert.equal(report.nextDaySlots.length, d.count);
    const links = report.nextDaySlots.map(x => x.isLinkSlot);
    assert.equal(links.filter(Boolean).length, Math.min(d.quota, Math.ceil(d.count / 2)));
    assert.ok(links.every((linked,i) => !linked || !links[i-1]), "adjacent links");
  }
  const html = renderToStaticMarkup(createElement(MarketingDashboard, { page, posts: all, onUpdate: () => {} }));
  assert.match(html, /Trung vị cảm xúc/);
  assert.match(html, /100% bài đã đo/);
  all[0].metrics.web!.campaign = "fb_01";
  const imported = parseWebRows("utm_content,clicks,revenue\nfb_01,0,2.55", all);
  assert.equal(imported[0].web.clicks, 0);
  assert.equal(imported[0].web.sessions, 3);
  assert.throws(() => parseWebRows("utm_content,clicks\nunknown,3", all));
  assert.throws(() => parseWebRows("utm_content,clicks\nfb_01,1\nfb_01,2", all));
  const dir = await mkdtemp(join(tmpdir(), "fb-mkt-"));
  const plan = await generateAndSaveFacebookAiMarketingPlan({
    pageFolderPath: dir,
    page: { ...page, name: "Golden Hits Rewind" },
    posts: all,
    aiDeps: {
      runChromeChat: async (req) => {
        if(req.workerId.endsWith("-news")) return {provider:req.provider,text:JSON.stringify({dailyTotal:6,sources:[]})};
        assert.match(req.prompt, /Golden Hits Rewind/);
        assert.match(req.prompt, /WRITING STANDARD/);
        return {
          provider: req.provider,
          text: JSON.stringify({
            weekly: "7 ngày",
            monthly: "30 ngày",
            slots: [1, 2, 3, 4].map((slotNumber) => ({
              slotNumber,
              topicAndHookAngle: "Câu chuyện âm nhạc " + slotNumber,
              sampleFirstComment:"I would listen for the harmony behind the lead vocal.",
              sampleEnglishCaption: [
                "Dolly Parton let the arrangement fall away to a single guitar. Which instrument would you bring back first?",
                "Which country song takes you back to your very first concert?",
                "A fiddle answers the last line of each verse. Where would you leave a pause for the singer?",
                "The band saved its fastest tune for the encore. What would you pick to close the show?",
              ][slotNumber-1],
              alternateTopicAndHookAngle:"Câu chuyện âm nhạc khác", alternateVisualDirection:"Ảnh phòng thu", alternateBlogTopicAndAngle:"Bối cảnh bản thu", alternateForm:"hybrid",
              alternateCaption: "Track number " + slotNumber + " sounds different when you listen closely to the guitar and the harmony behind the lead singer. Further context follows below.",
              blogTopicAndAngle: "Article",
              visualDirection: "Photo",
            })),
          }),
        };
      },
      closeChromeRoom: async () => {},
    },
  });
  assert.equal(plan.slots.length, 4);
  assert.ok(plan.productionBriefMarkdown.includes("single guitar"));
  assert.ok(!plan.productionBriefMarkdown.includes("@followers"));
  assert.equal(JSON.parse(await readFile(join(dir, "_ai_marketing_plan.json"), "utf8")).slots.length, 4);
  const priorPlan = await readFile(join(dir, "_ai_marketing_plan.json"), "utf8");
  const priorBrief = await readFile(join(dir, "_strategy_snapshot.md"), "utf8");
  for (const action of ["plan", "link"]) {
    for (const phase of ["error", "quota", "malformed", "incomplete", ...(action === "plan" ? ["cancel"] : [])]) {
      const controller = new AbortController();
      const reason = new Error("FB_MARKETING_CANCELLED");
      let chrome = 0, closed = 0;
      const aiDeps: FacebookMarketingAiExecutionDeps = {
        runChromeChat: async req => {
          chrome++;
          assert.equal(req.allowFallback, false);
          assert.equal(req.chromeHeadless,true);
          assert.equal(req.waitOnExhausted, false);
          assert.equal(req.chromeOnlyFailFast, true);
          assert.match(req.workerId!, action === "plan" ? /^fb-ai-marketing-plan-news$/ : /^fb-post-link-hijack-/);
          if (phase === "cancel") {
            assert.equal(req.signal, controller.signal);
            queueMicrotask(()=>controller.abort(reason));
            return new Promise<never>(()=>{});
          }
          if (phase === "error") throw new Error("Chrome disconnected");
          if (phase === "quota") throw new Error("gemini_quota");
          return { provider:req.provider, text: phase === "malformed" ? "bad response" : "{}" };
        },
        closeChromeRoom: async () => { closed++; },
      };
      const task = action === "plan"
        ? generateAndSaveFacebookAiMarketingPlan({ pageFolderPath:dir, page, posts:all, signal:controller.signal, runId:"test-"+phase, aiDeps })
        : generatePostLinkHijackAiPlan({page, targetPost:all[0], allPagePosts:all, rescannedBeforeAi:false, aiDeps});
      if (phase === "cancel") await assert.rejects(task, err => err===reason);
      else await assert.rejects(task, phase === "error" ? /Chrome Chat.*Chrome disconnected/ : phase === "quota" ? /Chrome Chat.*gemini_quota/ : /Chrome Chat.*định dạng/);
      assert.equal(chrome,1);
      assert.equal(closed,1);
      assert.equal(await readFile(join(dir,"_ai_marketing_plan.json"),"utf8"),priorPlan);
      assert.equal(await readFile(join(dir,"_strategy_snapshot.md"),"utf8"),priorBrief);
    }
  }
  const targetPost = {...all[0],caption:"Dolly Parton and Porter Wagoner shared the stage.",pageFolder:"demo"};
  const web = {...all[1],pageFolder:"demo",blogTitle:"Dolly Parton and Porter Wagoner",blogStatus:"uploaded" as const,blogUrl:"https://example.org/duets"};
  for (const rescannedBeforeAi of [false,true]) {
    for (const failure of ["offline","bad JSON","{}"]) {
      let calls=0;
      await assert.rejects(getLinkAnalysis({page,targetPost,allPagePosts:[web],rescannedBeforeAi,aiDeps:{
        runChromeChat:async req=>{calls++; if(failure==="offline")throw new Error("offline");return {provider:req.provider,text:failure}},
        closeChromeRoom:async()=>{}
      }}),/Chrome Chat/);
      assert.equal(calls,1);
    }
  }
  await assert.rejects(getLinkAnalysis({page,targetPost,allPagePosts:[{...web,blogUrl:"https://example.org/<slug>"}],rescannedBeforeAi:false,
    aiDeps:{runChromeChat:async()=>{throw new Error("quota")},closeChromeRoom:async()=>{}}}),/quota/);
  const nested = await getLinkAnalysis({page,targetPost,allPagePosts:[],rescannedBeforeAi:false,
    aiDeps:{runChromeChat:async req=>({provider:req.provider,text:JSON.stringify({proposedNewBlog:{proposedTitleEn:"Dolly Parton on stage"}})})}});
  assert.equal(nested.draftOnly,false);
  assert.equal(nested.plan.proposedNewBlog.proposedTitleEn,"Dolly Parton on stage");
  console.log("PASS · link analysis failures, catalog match and nested Chrome response");
  const linkPlan = await generatePostLinkHijackAiPlan({
    page, targetPost:all[0], allPagePosts:all, rescannedBeforeAi:false,
    aiDeps:{runChromeChat: async req=>({provider:req.provider,text:JSON.stringify({recommendedMode:"propose_new",proposedTitleEn:"Test story"})})}
  });
  assert.match(linkPlan.providerModel,/Chrome Chat/);
  console.log("PASS · Chrome only, first failure, cancellation and saved files for analysis and link matching");
  all.slice(0, 8).forEach((p) => (p.metrics.reach = 10));
  assert.equal(decision(all, now).stage, 4);
  console.log("PASS · data, CTR, history, stages, cooldown, mocked AI and saved brief");
}
run()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });


