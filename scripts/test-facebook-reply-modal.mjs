import assert from "node:assert/strict";
import { build } from "esbuild";
import { chromium } from "playwright";
// Standalone component with an isolated browser and no network, clipboard or AI access.
const bundle = await build({stdin:{resolveDir:process.cwd(),loader:"tsx",contents:`
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { FacebookCommentReplyModal } from "./src/features/facebook-pages/components/FacebookCommentReplyModal";
import { FB_VIA_TEXTS } from "./src/constants/facebookVia";
const post={id:"test",viaId:"test",order:21,assets:[],caption:"When did you first hear about Robin Williams and Christopher Reeve?",comment:"",blogUrl:"https://example.org/draft",blogTitle:"Draft",metrics:{}};
createRoot(document.getElementById("root")).render(<QueryClientProvider client={new QueryClient()}><FacebookCommentReplyModal currentLang="vi" t={FB_VIA_TEXTS.vi} pageName="Timeless Starlight Stories" pageNiche="Hollywood friendships" topic="celebrity" post={post} onClose={()=>{}} /></QueryClientProvider>);
`},write:false,bundle:true,jsx:"automatic",define:{"process.env.NODE_ENV":'"production"',"import.meta.env":"{}"},logLevel:"silent"});
const browser=await chromium.launch({headless:true});
try {
  const p=await browser.newPage();
  p.setDefaultTimeout(4500);
  p.on("pageerror",e=>console.error(e.message));
  const requests=[];
  await p.addInitScript(()=>Object.defineProperty(navigator,"clipboard",{value:{writeText:async text=>{window.testCopy=text}}}));
  await p.route("**/*",async route=>{
    const req=route.request();
    if(req.url()==="http://localhost/")return route.fulfill({contentType:"text/html",body:'<div id="root"></div>'});
    if(!req.url().endsWith("/reply-comments"))return route.abort();
    const {commentsText,tone}=req.postDataJSON();
    requests.push(tone);
    const items=commentsText.split("\n---\n").map((fanComment,i)=>({fanComment,replies:[{replyEn:tone+" response "+i,meaningVi:"Bản dịch "+i}]}));
    return route.fulfill({json:{success:true,data:{items}}});
  });
  const open=async()=>{await p.goto("http://localhost/");await p.addScriptTag({content:bundle.outputFiles[0].text});await p.locator("textarea").waitFor()};
  await open();
  const box=p.locator("textarea");
  assert.ok(await p.getByRole("radio",{name:/Dẫn đọc Link/i}).isDisabled());
  await box.fill(Array.from({length:9},(_,i)=>String(i+1)).join("\n---\n"));
  await p.getByRole("alert").waitFor();
  await box.press("Control+Enter");
  await box.fill("2\n---\n1995");
  await box.press("Control+Enter");
  await p.getByText("auto response 1",{exact:true}).waitFor();
  await p.getByTitle("Sao chép câu trả lời tiếng Anh").nth(1).click();
  assert.equal(await p.evaluate(()=>window.testCopy),"auto response 1");
  await p.getByRole("radio",{name:/Ngắn gọn/i}).click();
  await p.getByText("concise response 0",{exact:true}).waitFor();
  await open();
  await p.getByText("concise response 1",{exact:true}).waitFor();
  await box.fill("Something else");
  await p.getByText("concise response 1",{exact:true}).waitFor({state:"detached"});
  await open();
  assert.equal(await box.inputValue(),"Something else");
  assert.equal(await p.getByTitle("Sao chép câu trả lời tiếng Anh").count(),0);
  assert.deepEqual(requests,["auto","concise"]);
  console.log("PASS reply modal: limits, link disabled, hotkey, copy, tone, reload and draft isolation");
} finally {await browser.close()}
