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
import { generateAndSaveFacebookAiMarketingPlan, hasVietnamesePlanText } from "../src/features/facebook-pages/server/services/facebookAiMarketingService";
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
    [2, 2],
    [5, 3],
    [11, 4],
    [16, 5],
  ]) {
    const posts = all.slice(0, n);
    const d = decision(posts, now);
    assert.equal(d.stage, stage);
    const report = analyzeFacebookPageStrategy(page, posts, now);
    assert.equal(report.nextDaySlots.length, d.count);
    assert.equal(report.nextDaySlots.filter((x) => x.isLinkSlot).length, d.quota);
  }
  const html = renderToStaticMarkup(createElement(MarketingDashboard, { page, posts: all, plan: null, onUpdate: () => {} }));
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
    page,
    posts: all,
    aiDeps: {
      maxRetries: 0,
      runChromeChat: async (req) => {
        assert.match(req.prompt, /Golden Storytelling/);
        return {
          provider: req.provider,
          text: JSON.stringify({
            weekly: "7 ngày",
            monthly: "30 ngày",
            slots: [1, 2, 3, 4].map((slotNumber) => ({
              slotNumber,
              topicAndHookAngle: "Story " + slotNumber,
              sampleEnglishCaption: "This is a story. ".repeat(60) + "Further context follows below.",
              blogTopicAndAngle: "Article",
              visualDirection: "Photo",
            })),
          }),
        };
      },
      closeChromeRoom: async () => {},
      runApiFallback: async () => {
        throw Error("Unexpected fallback");
      },
    },
  });
  assert.equal(plan.slots.length, 4);
  assert.ok(plan.productionBriefMarkdown.includes("follows below"));
  assert.ok(!plan.productionBriefMarkdown.includes("@followers"));
  assert.equal(JSON.parse(await readFile(join(dir, "_ai_marketing_plan.json"), "utf8")).slots.length, 4);
  const priorPlan = await readFile(join(dir, "_ai_marketing_plan.json"), "utf8");
  const priorBrief = await readFile(join(dir, "_strategy_snapshot.md"), "utf8");
  for (const phase of ["chrome","delay","api"]) {
    const controller = new AbortController();
    let chrome = 0, fallback = 0, closed = 0;
    const reason = new Error("FB_MARKETING_CANCELLED");
    const task = generateAndSaveFacebookAiMarketingPlan({
      pageFolderPath:dir, page, posts:all, signal:controller.signal, runId:"test-"+phase,
      aiDeps:{
        maxRetries:phase==="api"?0:2, retryDelayMs:60000,
        runChromeChat:async req=>{
          chrome++;
          assert.equal(req.signal,controller.signal);
          if(phase==="chrome"){
            queueMicrotask(()=>controller.abort(reason));
            return new Promise<never>(()=>{});
          }
          if(phase==="delay")setTimeout(()=>controller.abort(reason),10);
          throw new Error("test interruption");
        },
        closeChromeRoom:async req=>{assert.ok(req.projectId?.endsWith("test-"+phase));closed++},
        runApiFallback:async params=>{
          fallback++;
          assert.equal(params.config.abortSignal,controller.signal);
          queueMicrotask(()=>controller.abort(reason));
          return new Promise<never>(()=>{});
        }
      }
    });
    await assert.rejects(task,err=>err===reason);
    assert.equal(chrome,1);
    assert.equal(closed,1);
    assert.equal(fallback,phase==="api"?1:0);
    assert.equal(await readFile(join(dir,"_ai_marketing_plan.json"),"utf8"),priorPlan);
    assert.equal(await readFile(join(dir,"_strategy_snapshot.md"),"utf8"),priorBrief);
  }
  console.log("PASS · cancel Chrome, backoff, fallback API and preserve saved files");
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


