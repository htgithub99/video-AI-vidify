import { saveScannedMetrics } from "../src/features/facebook-pages/server/services/facebookViaService.js";
import { analyzeFacebookPageStrategy } from "../src/features/facebook-pages/lib/facebookPageStrategyEngine.js";
import type { FacebookPage } from "../src/types/facebookVia.js";
import assert from "node:assert/strict";
import { mkdtemp, readdir, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { build } from "esbuild";
import { chromium } from "playwright";
import { createServer } from "node:http";
import { once } from "node:events";
import type { FacebookPost as Post, PageGrowthMode } from "../src/types/facebookVia.js";
import {
  quality,
  scanGroups,
  checkpoint,
  hour,
  movement,
  linkTiming,
  evidence,
  uniqueTargets,
  features,
} from "../src/features/facebook-pages/lib/smartScan.js";
import { developmentSchedule, developmentCheckpoints } from "../src/features/facebook-pages/lib/pageDevelopment.js";
import { growthModes } from "../src/features/facebook-pages/lib/pageAnalysisOptions.js";
import {
  defaultPageScheduleConfig,
  normalizePostMetrics,
  scanPosts,
  scanPost,
  writePostJsonFile,
} from "../src/features/facebook-pages/server/services/facebookScanService.js";
import { parseFacebookEngagementPayload } from "../src/features/facebook-pages/server/services/facebookPostMetricsFetcher.js";
import { commentSignals } from "../src/features/facebook-pages/lib/commentSignals.js";
import { period } from "../src/features/facebook-pages/lib/marketingAnalytics.js";

const now = Date.now(),
  at = (h: number) => new Date(now + h * hour).toISOString();
const sample = (h: number, n: number) => ({ at: at(h), reactions: n, comments: 0, shares: 0 });
const base = {
  postUrl: "https://www.facebook.com/share/p/123/",
  status: "posted",
  postedAt: at(-24),
  blogAssets: [],
  caption: "Remember this?",
  comment: "",
  metrics: normalizePostMetrics(),
} as unknown as Post;
assert.equal(scanGroups([base], now).smart.length, 1);
assert.equal(scanGroups([{ ...base, postUrl: "https://blog.example/article" }], now).unscanned.length, 0);
assert.equal(uniqueTargets([base, { ...base, postUrl: base.postUrl + "?fbclid=abc" }]).length, 1);
for (const h of [1, 6, 24, 72, 168]) {
  const p = { ...base, postedAt: at(-h) };
  assert.equal(scanGroups([p], now).due.length, 1);
  p.metrics = normalizePostMetrics({ fetchedAt: at(0) });
  assert.equal(scanGroups([p], now).smart.length, 0);
  assert.equal(checkpoint(p, h, now)?.reactions, 0);
}
assert.equal(scanGroups([{ ...base, postedAt: at(-40) }], now).due.length, 0);
const measured = {
  ...base,
  metrics: normalizePostMetrics({
    history: [sample(-8, 1), sample(-7, 2), sample(-6, 8)],
    fetchedAt: at(-6),
    reactions: 8,
    web: { linkedAt: at(-7), clicks: 0 },
  }),
};
assert.equal(movement(measured, now).trend, "accelerating");
assert.equal(linkTiming(measured, now)?.after[0].delta, 6);
assert.equal(linkTiming(measured, now)?.after[1].delta, null);
assert.equal(quality([measured], now).clicks, 1);
assert.equal(quality([measured], now).reach, 0);
assert.equal(
  parseFacebookEngagementPayload('{"reaction_count":{"count":100}}', "100 reactions", "https://www.facebook.com/login/")
    .matchedAny,
  false,
);
const partial = parseFacebookEngagementPayload('{"reaction_count":{"count":0}}');
assert.deepEqual(partial.missing, ["comments", "shares"]);
assert.equal(checkpoint({ ...base, metrics: normalizePostMetrics({ ...partial, fetchedAt: at(0) }) }, 24, now), undefined);
assert.deepEqual(
  commentSignals(["John Doe: https://example.org email@example.org", "More please!", "where can I read this?"]),
  ["Muốn xem thêm", "Hỏi nguồn hoặc link"],
);
console.log("PASS checkpoints, deduplication, missing data, velocity, link timing, feedback, login");
const root = process.argv[2];
if (root) {
  const temp = await mkdtemp(path.join(tmpdir(), "fb-scan-"));
  let browserPosts: Post[] = [];
  for (const folder of await readdir(root)) {
    const rows = (await scanPosts(path.join(root, folder))).filter((x) => x.diskMeta && !x.postDeleted);
    const posts = rows.map(
      (x) =>
        ({
          ...x,
          ...x.diskMeta,
          id: x.folderName,
          pageFolder: folder,
          metrics: normalizePostMetrics(x.diskMeta!.metrics),
        }) as unknown as Post,
    );
    const q = quality(posts, now);
    console.log(folder, q);
    assert.equal(q.total, period(posts, 30, now).length);
    assert.equal(q.h24, developmentCheckpoints(posts, now)[0].count);
    assert.equal(q.h72, developmentCheckpoints(posts, now)[1].count);
    assert(q.paired <= Math.min(q.h24, q.h72));
    for (const mode of Object.keys(growthModes) as PageGrowthMode[]) {
      const result = analyzeFacebookPageStrategy(
        { name: folder, viaId: "local", folderName: folder, niche: "", followersCount: 0 } as FacebookPage,
        posts,
        now,
        "vi",
        { mode },
      );
      assert.equal(result.development.mode, mode);
      assert(result.nextDaySlots.length > 0);
      assert.equal(developmentSchedule(posts, { mode }, undefined, now).mode, mode);
    }
    assert.equal(evidence(posts, now).coverage.measured, q.measured);
    for (const p of posts) assert(features(p, now, null).words >= 0);
    const row = rows.find((x) => x.diskMeta?.metrics?.fetchedAt);
    if (!row) continue;
    const dest = path.join(temp, folder);
    await mkdir(dest);
    const original = normalizePostMetrics(row.diskMeta!.metrics);
    const metrics = { ...original, web: { ...original.web, linkedAt: at(-1) } };
    await writePostJsonFile(dest, { ...row.diskMeta!, metrics });
    const saved = normalizePostMetrics((await scanPost(temp, folder, 1)).diskMeta!.metrics);
    assert.deepEqual(saved.history, original.history);
    assert.equal(saved.web?.linkedAt, at(-1));
    const entry = await scanPost(temp, folder, 1);
    const fetched = {
      normalizedUrl: row.diskMeta!.postUrl,
      metrics: { ...original, history: undefined, web: undefined, fetchedAt: at(0) },
      source: "public" as const,
    };
    await writePostJsonFile(dest, { ...entry.diskMeta!, notes: "edit during fetch" });
    await saveScannedMetrics(temp, entry, defaultPageScheduleConfig(), 0, fetched);
    const after = (await scanPost(temp, folder, 1)).diskMeta!;
    assert.equal(after.notes, "edit during fetch");
    assert.equal(after.metrics?.web?.linkedAt, at(-1));
    assert.equal(after.metrics?.history?.length, Math.min(200, original.history!.length + 1));
    await assert.rejects(saveScannedMetrics(temp, entry, defaultPageScheduleConfig(), 0, { ...fetched, metrics: original }));
    if (!browserPosts.length)
      browserPosts = posts.map(
        ({ caption, order, postedAt, postUrl, scheduledAt, metrics, id, folderName, status, comment }) =>
          ({
            caption,
            order,
            postedAt,
            postUrl,
            scheduledAt,
            metrics,
            id,
            folderName,
            status,
            comment,
            blogAssets: [],
          }) as unknown as Post,
      );
  }
  assert(browserPosts.length);
  console.log("PASS real scanPosts, 6 modes per Page, disk roundtrip in", temp);
  const bundle = await build({
    stdin: {
      resolveDir: process.cwd(),
      loader: "tsx",
      contents: [
        'import React from "react";import {createRoot} from "react-dom/client";',
        'import {FacebookBatchMetricsScanModal} from "./src/features/facebook-pages/components/FacebookStrategyTab";',
        'import {ScanQuality} from "./src/features/facebook-pages/components/ScanEvidence";',
        'import {FB_VIA_TEXTS} from "./src/constants/facebookVia";',
        "const posts=" + JSON.stringify(browserPosts) + ";",
        'function App(){const [filter,set]=React.useState("");return <><ScanQuality posts={posts} en={false} open={set}/><FacebookBatchMetricsScanModal scope="test" isOpen={!!filter} shortcut={filter} now={' +
          now +
          '} posts={posts} postWeaponsByFolder={{}} t={FB_VIA_TEXTS.vi} onClose={()=>set("")} onConfirmScan={data=>document.querySelector("output").textContent=JSON.stringify(data.postFolders)}/></>}',
        'createRoot(document.querySelector("main")).render(<App/>);',
      ].join("\n"),
    },
    bundle: true,
    write: false,
    platform: "browser",
    jsx: "automatic",
    define: { "import.meta": "{}" },
    loader: { ".css": "empty" },
  });
  const server = createServer((req, res) => {
    if (req.url === "/app.js") {
      res.setHeader("Content-Type", "application/javascript");
      res.end(bundle.outputFiles[0].contents);
    } else {
      res.setHeader("Content-Type", "text/html;charset=utf-8");
      res.end('<main></main><output></output><script src="/app.js"></script>');
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    page.on("pageerror", (e) => console.error(e.message));
    await page.goto("http://127.0.0.1:" + (server.address() as { port: number }).port);
    await page.getByRole("button", { name: /Quét thông minh/ }).click();
    const dialog = page.getByRole("dialog");
    await dialog.waitFor();
    const selected = dialog.locator('button[aria-pressed="true"]');
    assert((await selected.allInnerTexts()).join(" ").includes("Quét thông minh"));
    for (const name of ["Đến mốc", "Đang tăng", "Có link", "Tất cả", "Chưa đo", "Quét thông minh"]) {
      await dialog
        .getByRole("button", { name: new RegExp(name) })
        .first()
        .click();
      assert((await selected.allInnerTexts()).join(" ").includes(name));
    }
    const expected = scanGroups(period(browserPosts, 30, now), now)
      .smart.map((p) => p.folderName)
      .sort();
    if (expected.length) {
      await dialog.locator("button").last().click();
      assert.deepEqual(JSON.parse((await page.locator("output").textContent()) || "[]").sort(), expected);
    }
    console.log("PASS Chrome smart scan filters and selected folders", expected.length);
  } finally {
    await browser.close();
    server.close();
  }
}
