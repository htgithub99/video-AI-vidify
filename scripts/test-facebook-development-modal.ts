import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { build } from "esbuild";
import { chromium } from "playwright";
import { compile } from "tailwindcss";
import { growthModes, vnPlanDate } from "../src/features/facebook-pages/lib/pageAnalysisOptions.js";
import { buildAllGrowthModeBriefs, strategyBrief } from "../src/features/facebook-pages/lib/strategyBrief.js";
import type { FacebookPage, PageGrowthMode } from "../src/types/facebookVia.js";
const bundle = await build({stdin:{resolveDir:process.cwd(),loader:"tsx",contents:`
import React, { useState } from "react";
import {createRoot} from "react-dom/client";
import {FacebookAnalysisOptionsModal} from "./src/features/facebook-pages/components/FacebookAnalysisOptionsModal";
import {Button} from "./src/components/ui/Button";
import {useHorizontalScrollEnhancer} from "./src/hooks/useHorizontalScrollEnhancer";
import {FB_PAGE_TAB_STYLES as TS, FB_POST_STYLES as PS} from "./src/constants/facebookVia";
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

const TabScrollHarness = () => {
  useHorizontalScrollEnhancer();
  const [active, setActive] = useState("posts");
  const tabs = [
    ["posts", "Bài viết (25)"],
    ["blogs", "Bài viết Web (0)"],
    ["strategy", "Phân tích & Chiến lược"],
    ["rules", "Quy cách Web"],
    ["branding", "Nhận diện Page"],
    ["ads", "Quảng cáo (7)"],
  ] as const;
  return (
    <div>
      <div id="narrow-host" style={{ width: "480px", display: "flex", overflow: "hidden" }}>
        <div id="overflow-strip" className={TS.TAB_GROUP} style={{ display: "inline-flex", minWidth: 0, maxWidth: "100%", flexShrink: 1 }}>
          {tabs.map(([key, label]) => (
            <Button
              key={key}
              variant="unstyled"
              type="button"
              aria-pressed={active === key}
              onClick={() => setActive(key)}
              style={{ flexShrink: 0, whiteSpace: "nowrap", padding: "0 14px", height: "38px" }}
              className={active === key ? "fb-action-btn-active" : ""}>
              <span>{label}</span>
            </Button>
          ))}
        </div>
      </div>
      <div id="wide-toolbar" style={{ width: "900px", display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "8px" }}>
        <div id="compact-filter" className={PS.FILTER_GROUP} style={{ display: "inline-flex" }}>
          <Button variant="unstyled" type="button" aria-pressed={false} style={{ padding: "0 10px" }}><span>Đã đăng (23)</span></Button>
          <Button variant="unstyled" type="button" aria-pressed={false} style={{ padding: "0 10px" }}><span>Chưa đo (1)</span></Button>
          <Button variant="unstyled" type="button" aria-pressed={true} style={{ padding: "0 10px" }}><span>Tất cả (25)</span></Button>
        </div>
      </div>
    </div>
  );
};

createRoot(document.querySelector("main")).render(
  scenario === "tab-scroll" ? (
    <TabScrollHarness />
  ) : (
    <FacebookAnalysisOptionsModal
      scope={location.pathname} pageName="Test" posts={posts} en={false}
      previous={{mode:"launch",phase:2,summary:"",history:[],checkpoints:[],startDate:vnPlanDate(now,-4)}}
      onClose={()=>{}}
      onStart={async opts=>{document.querySelector("output").textContent=JSON.stringify(opts);}}
      onCopyAll={async opts=>{document.querySelector("output").textContent=JSON.stringify({all:true,...opts});}}/>
  )
);
`},bundle:true,write:false,platform:"browser",jsx:"automatic",define:{"import.meta":"{}"}});
const browser=await chromium.launch({channel:"chrome",headless:true});
try {
  const studioCss = await readFile("src/styles/studioTheme.css", "utf8");
  const page=await browser.newPage();
  await page.route("**/*",route=>route.fulfill({contentType:"text/html",body:'<html class="dark"><body><main></main><output></output></body></html>'}));
  const mount=async (id:string)=>{
    await page.goto("http://fb-test.local/"+id);
    await page.addStyleTag({content:studioCss});
    await page.addScriptTag({content:bundle.outputFiles[0].text});
    if (!id.includes("scenario=tab-scroll")) {
      await page.getByRole("dialog").waitFor({timeout:5000});
    }
  };
  const group=page.getByRole("group",{name:"Chế độ phát triển Page"});
  const button=(name:string)=>page.getByRole("button",{name,exact:true});
  const selected=()=>group.locator('[aria-pressed="true"]').innerText();
  await mount("a");
  // Include Tailwind's actual display precedence. Role counts alone miss clipped days.
  const utilities = await compile("@tailwind utilities;");
  await page.addStyleTag({ content: utilities.build(["grid", "inline-flex", "grid-cols-3", "w-full", "w-1/3", "shrink-0", "min-w-0", "box-border"]) });
  const dates = page.getByRole("group", { name: "Ngày đăng bài" });
  for (const width of [636, 320]) {
    const layout = await dates.evaluate((bar, width) => {
      bar.style.width = width + "px";
      const buttons = Array.from(bar.querySelectorAll("button"), b => b.getBoundingClientRect());
      return { count: buttons.length, overflow: bar.scrollWidth - bar.clientWidth,
        sameRow: buttons.every(b => b.width > 0 && b.top === buttons[0].top) };
    }, width);
    assert.deepEqual(layout, {count: 3, overflow: 0, sameRow: true}, "All posting dates must fit at " + width);
  }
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
  await button("Chép toàn bộ kế hoạch").click();
  const allOptions=JSON.parse(await page.locator("output").innerText());
  assert.equal(allOptions.all,true);
  assert.equal(allOptions.targetDate,vnPlanDate(Date.now(),2));
  assert.equal(allOptions.restartLaunch,true);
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
  assert.equal(await button("Chép toàn bộ kế hoạch").isDisabled(), true);

  // Verify pure internal horizontal scroll inside .fb-segmented-bar without changing compact toolbar widths
  await mount("e?scenario=tab-scroll");
  const strip = page.locator("#overflow-strip");
  await strip.waitFor({ timeout: 5000 });
  const initialScroll = await strip.evaluate((el) => ({
    scrollLeft: el.scrollLeft,
    clientWidth: el.clientWidth,
    scrollWidth: el.scrollWidth,
    overflowX: getComputedStyle(el).overflowX,
  }));
  assert.equal(initialScroll.overflowX, "auto");
  assert(initialScroll.scrollWidth > initialScroll.clientWidth + 50, "6-tab bar must overflow 480px container without squishing");

  const compactWidth = await page.locator("#compact-filter").evaluate((el) => el.getBoundingClientRect().width);
  assert(compactWidth < 400, `Compact 3-button filter group must hug content and never stretch to full 900px width (got ${compactWidth})`);

  // Vertical mouse wheel over the bar scrolls horizontally inside the box
  const box = await strip.boundingBox();
  assert(box, "strip boundingBox");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 140);
  await page.waitForTimeout(80);
  const afterWheel = await strip.evaluate((el) => el.scrollLeft);
  assert(afterWheel > 0, `Vertical mouse wheel must scroll horizontally inside box (got ${afterWheel})`);

  // Clicking the clipped last tab smoothly scrolls it completely into view inside the box
  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll("#overflow-strip button")).at(-1) as HTMLButtonElement;
    btn?.click();
  });
  await page.waitForTimeout(350);
  const atEnd = await strip.evaluate((el) => ({
    scrollLeft: el.scrollLeft,
    maxScroll: el.scrollWidth - el.clientWidth,
  }));
  assert(atEnd.maxScroll - atEnd.scrollLeft <= 3, `Last tab must scroll completely into view (${JSON.stringify(atEnd)})`);

  // Verify buildAllGrowthModeBriefs contains all 7 separated modes matching individual strategyBrief verbatim
  const fixedNow = Date.now();
  const targetDate = vnPlanDate(fixedNow, 1);
  const mockPage = {
    name: "Silver Screen Keepsakes",
    folderName: "SilverScreenKeepsakes",
    folderPath: "D:/mock/SilverScreenKeepsakes",
    niche: "Classic Hollywood cinema",
    bio: "Golden age film memories",
    followersCount: 500,
    postCount: 0,
    blogCount: 0,
    adsCount: 0,
    hasAvatar: false,
    hasCover: false,
    facebookPageUrl: "",
    hasGraphToken: false,
  } as unknown as FacebookPage;
  const batchResult = buildAllGrowthModeBriefs({
    page: mockPage,
    posts: [],
    blogs: [],
    rules: "",
    targetDate,
    now: fixedNow,
    en: false,
  });
  const modeKeys = Object.keys(growthModes) as PageGrowthMode[];
  assert.equal(batchResult.count, 7);
  assert.deepEqual(batchResult.modes, modeKeys);
  modeKeys.forEach((mode, index) => {
    const single = strategyBrief({
      page: mockPage,
      posts: [],
      blogs: [],
      rules: "",
      options: { targetDate, mode },
      now: fixedNow,
    });
    assert(
      batchResult.text.includes(`KẾ HOẠCH ${index + 1}/7 · CHẾ ĐỘ PHÁT TRIỂN PAGE: ${growthModes[mode][0].toUpperCase()}`),
      `Missing section header for mode ${mode}`,
    );
    assert(batchResult.text.includes(single.text), `Batch output must contain exact single-mode brief for ${mode}`);
  });

  console.log("PASS: Planning prompt modal, copy-all 7 growth modes, disabled booked dates, mode and date persistence, independent Pages, reset and one-shot restart");
} finally {await browser.close();}
