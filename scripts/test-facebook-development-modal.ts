import assert from "node:assert/strict";
import { build } from "esbuild";
import { chromium } from "playwright";
import { vnPlanDate } from "../src/features/facebook-pages/lib/pageAnalysisOptions.js";
const bundle = await build({stdin:{resolveDir:process.cwd(),loader:"tsx",contents:`
import React from "react";
import {createRoot} from "react-dom/client";
import {FacebookAnalysisOptionsModal} from "./src/features/facebook-pages/components/FacebookAnalysisOptionsModal";
import {vnPlanDate} from "./src/features/facebook-pages/lib/pageAnalysisOptions";
import type {FacebookPost} from "./src/types/facebookVia";

const makeMockPost = (id: string, date: string): FacebookPost => ({
  id,
  order: 1,
  viaId: "via-test",
  pageFolder: "TestPage",
  folderName: id,
  folderPath: "D:/mock/" + id,
  caption: "Sample English mock caption",
  comment: "",
  blogTitle: "",
  blogSlug: "",
  blogMeta: "",
  blogBody: "",
  blogStatus: "not_uploaded",
  blogUrl: "",
  blogNote: "",
  blogAssets: [],
  contentKind: "photo",
  assets: [],
  status: "scheduled",
  scheduledAt: date + "T07:30:00+07:00",
  postedAt: null,
  postUrl: "",
  notes: "",
  metrics: { reach: 0, reactions: 0, comments: 0, shares: 0, linkClicks: 0, fetchedAt: null, source: null },
  createdAt: date + "T00:00:00Z",
  updatedAt: date + "T00:00:00Z",
});

const scenario = new URLSearchParams(location.search).get("scenario") ?? "empty";
const now = Date.now();
const posts: FacebookPost[] =
  scenario === "two-booked"
    ? [makeMockPost("post-001", vnPlanDate(now, 0)), makeMockPost("post-002", vnPlanDate(now, 1))]
    : scenario === "all-booked"
      ? [
          makeMockPost("post-001", vnPlanDate(now, 0)),
          makeMockPost("post-002", vnPlanDate(now, 1)),
          makeMockPost("post-003", vnPlanDate(now, 2)),
        ]
      : [];

createRoot(document.querySelector("main")).render(<FacebookAnalysisOptionsModal
  scope={location.pathname} pageName="Test" posts={posts} en={false}
  previous={{mode:"launch",phase:2,summary:"",history:[],checkpoints:[],startDate:vnPlanDate(now,-4)}}
  onClose={()=>{}} onStart={async opts=>{document.querySelector("output").textContent=JSON.stringify(opts);}}/>);
`},bundle:true,write:false,platform:"browser",jsx:"automatic",define:{"import.meta":"{}"}});
const browser=await chromium.launch({channel:"chrome",headless:true});
try {
  const page=await browser.newPage();
  await page.route("**/*",route=>route.fulfill({contentType:"text/html",body:"<main></main><output></output>"}));
  const mount=async (id:string)=>{
    await page.goto("http://fb-test.local/"+id);
    await page.addScriptTag({content:bundle.outputFiles[0].text});
    await page.getByRole("dialog").waitFor({timeout:5000});
  };
  const group=page.getByRole("group",{name:"Chế độ phát triển Page"});
  const button=(name:string)=>page.getByRole("button",{name,exact:true});
  const selected=()=>group.locator('[aria-pressed="true"]').innerText();
  await mount("a");
  await page.evaluate(()=>localStorage.setItem("/a:options", JSON.stringify({offset:1,mode:"auto",mix:{total:1,engagement:0,links:1},newsHours:6})));
  await mount("a");
  assert.equal(await group.getByRole("button").count(),7);
  assert.doesNotMatch(await page.locator("body").innerText(),/Ưu tiên số bài tự chọn|Chỉ Page|1 lượt Chat/);
  await button("Xây Page mới 14 ngày").click();
  assert((await page.locator("body").innerText()).includes("Ngày 6/14"));
  assert.doesNotMatch(await page.locator("body").innerText(),/Số ngày thực đăng/);
  await page.getByTestId("growth-mode-info-btn").click();
  assert.match(await page.getByTestId("growth-mode-info-popover").innerText(),/Số ngày thực đăng/);
  // Clicking outside the popover (even inside the same section card) closes the popover without needing X
  await page.getByText("Chế độ phát triển Page").click();
  assert.equal(await page.getByTestId("growth-mode-info-popover").count(),0);
  assert.equal(await page.getByRole("dialog").count(),1);
  assert.doesNotMatch(await page.locator("body").innerText(),/Lịch đăng trong ngày|Tự chọn|Theo chế độ$|Chỉ Page|24 giờ|Tìm tin mới qua Chrome Chat/i);
  await page.getByRole("button",{name:/Ngày kia/}).click();
  await mount("b");
  assert.equal(await selected(),"Tự động");
  await mount("a");
  assert.equal(await selected(),"Xây Page mới 14 ngày");
  await page.getByRole("checkbox").click();
  assert((await page.locator("body").innerText()).includes("Ngày 1/14"));
  await button("Chép kế hoạch").click();
  const options=JSON.parse(await page.locator("output").innerText());
  assert.equal(options.mode,"launch");
  assert.equal(options.newsHours,undefined);
  assert.equal(options.mix,undefined);
  assert.equal(options.targetDate,vnPlanDate(Date.now(),2));
  assert.equal(options.restartLaunch,true);
  await mount("a");
  assert.equal(await page.getByRole("checkbox").getAttribute("aria-checked"),"false");
  await button("Mặc định").click();
  assert.equal(await selected(),"Tự động");

  // Scenario: Today and Tomorrow already have posts -> disabled, In 2 days auto-selected
  await page.evaluate(()=>localStorage.setItem("/c:options", JSON.stringify({offset:1,targetDate:null,mode:"auto"})));
  await mount("c?scenario=two-booked");
  const todayBtn = page.getByRole("button", { name: /Hôm nay/ });
  const tomorrowBtn = page.getByRole("button", { name: /Ngày mai/ });
  const inTwoDaysBtn = page.getByRole("button", { name: /Ngày kia/ });
  assert.equal(await todayBtn.isDisabled(), true);
  assert.equal(await tomorrowBtn.isDisabled(), true);
  assert.equal(await inTwoDaysBtn.isDisabled(), false);
  assert.equal(await todayBtn.getAttribute("aria-pressed"), "false");
  assert.equal(await tomorrowBtn.getAttribute("aria-pressed"), "false");
  assert.equal(await inTwoDaysBtn.getAttribute("aria-pressed"), "true");
  await button("Chép kế hoạch").click();
  const autoFallbackOpts = JSON.parse(await page.locator("output").innerText());
  assert.equal(autoFallbackOpts.targetDate, vnPlanDate(Date.now(), 2));

  // Scenario: All 3 days already have posts -> all 3 date buttons and submit button disabled
  await mount("d?scenario=all-booked");
  assert.equal(await todayBtn.isDisabled(), true);
  assert.equal(await tomorrowBtn.isDisabled(), true);
  assert.equal(await inTwoDaysBtn.isDisabled(), true);
  assert.equal(await todayBtn.getAttribute("aria-pressed"), "false");
  assert.equal(await tomorrowBtn.getAttribute("aria-pressed"), "false");
  assert.equal(await inTwoDaysBtn.getAttribute("aria-pressed"), "false");
  assert((await page.locator("body").innerText()).includes("Cả 3 ngày đều đã có bài"));
  assert.equal(await button("Chép kế hoạch").isDisabled(), true);

  console.log("PASS: Planning prompt modal, disabled booked dates, mode and date persistence, independent Pages, reset and one-shot restart");
} finally {await browser.close();}
