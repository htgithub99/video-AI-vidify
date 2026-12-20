import assert from "node:assert/strict";
import { build } from "esbuild";
import { chromium } from "playwright";
import { vnPlanDate } from "../src/features/facebook-pages/lib/pageAnalysisOptions.js";
const bundle = await build({stdin:{resolveDir:process.cwd(),loader:"tsx",contents:`
import React from "react";
import {createRoot} from "react-dom/client";
import {FacebookAnalysisOptionsModal} from "./src/features/facebook-pages/components/FacebookAnalysisOptionsModal";
import {vnPlanDate} from "./src/features/facebook-pages/lib/pageAnalysisOptions";
createRoot(document.querySelector("main")).render(<FacebookAnalysisOptionsModal
  scope={location.pathname} pageName="Test" posts={[]} en={false}
  previous={{mode:"launch",phase:2,summary:"",history:[],checkpoints:[],startDate:vnPlanDate(Date.now(),-4)}}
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
  assert.equal(await group.getByRole("button").count(),6);
  assert.doesNotMatch(await page.locator("body").innerText(),/Ưu tiên số bài tự chọn|Chỉ Page|1 lượt Chat/);
  await button("Xây Page mới 14 ngày").click();
  assert((await page.locator("body").innerText()).includes("Ngày 6/14"));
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
  console.log("PASS: Planning prompt modal, mode and date persistence, independent Pages, reset and one-shot restart");
} finally {await browser.close();}
