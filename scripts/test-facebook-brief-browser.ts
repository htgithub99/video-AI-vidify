import assert from "node:assert/strict";
import { build } from "esbuild";
import { chromium } from "playwright";
import { mkdtemp, mkdir, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { updatePostInFolder } from "../src/features/facebook-pages/server/services/facebookViaService.js";
import { vnPlanDate } from "../src/features/facebook-pages/lib/pageAnalysisOptions.js";
import { webTime, linkBudget } from "../src/features/facebook-pages/lib/linkAccounting.js";
import { stageLimit, isLink } from "../src/features/facebook-pages/lib/marketingAnalytics.js";
import type { FacebookPostPatch } from "../src/types/facebookVia.js";

const dir = await mkdtemp(join(tmpdir(), "fb-strategy-check-"));
const now = Date.now(),
  iso = (minutes: number) => new Date(now - minutes * 60000).toISOString();
const update = (postFolder: string, patch: FacebookPostPatch) => updatePostInFolder(dir, "test", { pageFolder: "chiefs", postFolder }, patch);
for (const id of ["001", "002", "003", "004"]) {
  const folder = join(dir, "posts", id);
  await mkdir(join(folder, "blog"), { recursive: true });
  await writeFile(join(folder, "content.txt"), "[CAPTION]\nChiefs football\n\n[COMMENT]\nWhich play?");
  await writeFile(join(folder, "blog", "article.md"), "# Chiefs football\n\n**Slug:** chiefs-football\n**Meta Description:** Game recap");
  await writeFile(join(folder, "post.json"), JSON.stringify({ order: Number(id), imageSourceMode: "REAL_HD", isAiImage: id === "003" ? undefined : id !== "004", blog: { status: "not_uploaded" }, status: "posted", postedAt: iso(120), postUrl: "https://www.facebook.com/chiefs/posts/" + id, metrics: { reactions: 12, comments: 3, shares: 4, fetchedAt: iso(10) } }));
}
assert.deepEqual([1, 2, 3, 4, 5].map(stageLimit), [0, 1, 2, 3, 3]);
const auto = await update("001", { blogStatus: "uploaded" });
assert.equal(webTime(auto)?.source, "marked");
assert.ok(!isLink(auto));
assert.equal(auto.imageSourceMode, "REAL_HD");
assert.equal(auto.isAiImage, true);
assert.equal((await update("003", {blogStatus:"uploaded"})).isAiImage, undefined);
assert.equal((await update("004", {blogStatus:"uploaded"})).isAiImage, false);
assert.equal(auto.caption, "Chiefs football");
assert.equal(auto.comment, "Which play?");
assert.equal(auto.blogSlug, "chiefs-football");
assert.equal(auto.blogMeta, "Game recap");
assert.equal(webTime({ ...auto, blogPublishedAt: iso(180) })?.usable, false);
await assert.rejects(update("002", { blogStatus: "uploaded", blogPublishedAt: iso(-60) }));
await assert.rejects(update("002", { blogStatus: "uploaded", blogUrl: "https://www.facebook.com/chiefs/posts/002" }), /URL bài web/);
assert.equal(JSON.parse(await readFile(join(dir, "posts", "002", "post.json"), "utf8")).blog.markedAt, undefined);
const publishedAt = iso(65);
let post = await update("002", { blogStatus: "uploaded", blogUrl: "https://example.org/chiefs", blogPublishedAt: publishedAt });
assert.equal(webTime(post)?.at, publishedAt);
assert.equal(linkBudget([post], vnPlanDate(now), now, "auto").used, 0);
assert.equal((await update("002", { blogStatus: "uploaded", blogUrl: "https://example.org/changed" })).blogPublishedAt, publishedAt);
await assert.rejects(update("002", { web: { linkedAt: iso(150) } }));
assert.equal(JSON.parse(await readFile(join(dir, "posts", "002", "post.json"), "utf8")).metrics.web.linkedAt, undefined);
const bundle = await build({
  stdin: {
    resolveDir: process.cwd(),
    loader: "tsx",
    contents: `
import {createRoot} from "react-dom/client";
import {FacebookStrategyTab} from "./src/features/facebook-pages/components/FacebookStrategyTab";
import {FB_VIA_TEXTS} from "./src/constants/facebookVia";
const page={name:"Arrowhead Sideline Daily",folderName:"chiefs",folderPath:${JSON.stringify(dir)},viaId:"test",niche:"NFL",bio:"",followersCount:2178};
createRoot(document.querySelector("main")).render(<FacebookStrategyTab viaId="test" page={page} currentLang="vi" t={FB_VIA_TEXTS.vi}/>);`,
  },
  bundle: true,
  platform: "browser",
  write: false,
  jsx: "automatic",
  define: { "import.meta": "{}" },
});
const browser = await chromium.launch({ headless: true, channel: "chrome" });
try {
  const page = await browser.newPage({ permissions: ["clipboard-read", "clipboard-write"] });
  page.setDefaultTimeout(6000);
  const errors: string[] = [];
  page.on("pageerror", (err) => {
    console.log(err.stack);
    errors.push(err.message);
  });
  await page.route("**/*", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (req.isNavigationRequest()) return route.fulfill({ contentType: "text/html", body: "<main></main>" });
    let data: unknown;
    if (url.pathname.endsWith("/posts")) data = [post];
    else if (url.searchParams.get("fields") === "development") data = null;
    else if (url.pathname.endsWith("/web-writing-rules")) {
      errors.push("Unexpected Web request");
      return route.abort();
    } else if (req.method() === "PUT") data = post = await update("002", req.postDataJSON());
    else if (url.pathname.endsWith("/fetch-metrics")) return route.fulfill({ status: 400, json: { success: false, error: "Lỗi quét thử" } });
    else {
      errors.push(req.url());
      return route.abort();
    }
    await route.fulfill({ json: { success: true, data } });
  });
  const mount = async () => {
    await page.goto("http://localhost:38179/");
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    await page.getByText("Chép kế hoạch AI", { exact: true }).waitFor();
  };
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const clip = () => page.evaluate(() => navigator.clipboard.readText());
  await page.clock.install({ time: new Date(now) });
  await mount();
  await btn("Chép kế hoạch AI").click();
  await btn("Xây Page mới 14 ngày").click();
  await page.getByRole("button", { name: /Ngày kia/ }).click();
  await btn("Chép kế hoạch").click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  const brief = await clip();
  for (const token of [vnPlanDate(Date.now(), 2), "1080×1350", "America/Chicago", dir.replaceAll("\\", "/"), "post.json", "content.txt", "MANDATORY PRODUCTION", "two independent major outlets", "Ảnh thật + AI phục dựng HD", "Chưa làm nét bằng AI", "003 for the next folder", "suggestedTimesVN", "without a caption word quota", "AI_RESTORED_REAL", "Only when REAL_HD is selected", "3–5 source photos · 3–5 separate files", "extend only the surrounding background", "Ngày 1/14"]) assert.ok(brief.includes(token), token);
  assert.ok(!brief.includes("TEST_RULES") && !brief.includes("blog/article.md"));
  await btn("Gắn link").click();
  assert.ok(!(await page.getByRole("dialog").innerText()).includes("Giờ gắn link"));
  await btn("Chép lệnh gắn link").click();
  await page.waitForFunction(async () => (await navigator.clipboard.readText()).includes("TASK: Decide"));
  const link = await clip();
  assert.ok(link.includes("two independent major outlets"));
  assert.ok(link.includes("No remaining link quota") && !link.includes("blog/article.md") && link.includes("SKIP") && link.includes("webTimeOnly"));
  await page.getByRole("switch").click();
  await btn("Quét và chép lệnh").click();
  await page.getByText("Lỗi quét thử").waitFor();
  assert.equal(await clip(), link);
  await btn("Đóng").click();
  await page.getByRole("button", { name: /Giờ gắn link/ }).click();
  await page.getByLabel("Giờ đã gắn link (VN)").fill(new Date(now + 7 * 3600000 - 30 * 60000).toISOString().slice(0, 16));
  await btn("Xác nhận giờ").click();
  await page.getByRole("button", { name: /Đã xác nhận/ }).waitFor();
  assert.ok(post.metrics.web?.linkedAt && isLink(post));
  const confirmed = post.metrics.web?.linkedAt;
  post = await update("002", { metrics: { reactions: 100 } });
  assert.equal(post.metrics.web?.linkedAt, confirmed);
  assert.equal(post.blogPublishedAt, publishedAt);
  await mount();
  await page.getByRole("button", { name: /Đã xác nhận/ }).waitFor();
  assert.equal(await btn("Gắn link").count(), 0);
  await btn("Chép kế hoạch AI").click();
  assert.equal(await btn("Xây Page mới 14 ngày").getAttribute("aria-pressed"), "true");
  await page.evaluate('Object.defineProperty(navigator.clipboard,"writeText",{value:async()=>{throw Error("denied")}});void 0');
  await btn("Chép kế hoạch").click();
  await page.waitForFunction(() => Array.from(document.querySelectorAll("button")).some((b) => b.textContent?.trim() === "Chép kế hoạch" && !b.disabled));
  assert.ok(await page.getByRole("dialog").isVisible());
  assert.equal(await clip(), link);
  await btn("Mặc định").click();
  await page.getByRole("button", { name: /Hôm nay/ }).click();
  await page.clock.fastForward(86400000);
  await page.getByText("Đã qua ngày. Chọn lại ngày đăng.").waitFor();
  assert.ok(await btn("Chép kế hoạch").isDisabled());
  await page.getByRole("button", { name: /Ngày mai/ }).click();
  assert.ok(await btn("Chép kế hoạch").isEnabled());
  assert.deepEqual(errors, []);
  console.log("PASS: isolated disk, real headless Chrome clipboard, both prompts, failed rescan, VN timestamp correction, reload and clipboard denial");
} finally {
  await browser.close();
}
