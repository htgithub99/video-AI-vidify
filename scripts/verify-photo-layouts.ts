import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { LayoutPreview } from "../src/features/facebook-pages/components/PhotoLayouts.js";
import { attachLayoutSuggestions, eventPairs, actualLayout, groupLayouts, layoutStyles, layoutBrief, layoutHistory, layoutIds, layoutPreviewPath, treatments, variants, variantFor, linkLayouts, recommendLayouts } from "../src/features/facebook-pages/lib/photoLayouts.js";
import { normalizeAiMarketingSlots } from "../src/features/facebook-pages/server/services/facebookAiMarketingService.js";
import { analyzeFacebookPageStrategy } from "../src/features/facebook-pages/lib/facebookPageStrategyEngine.js";
import { emptyFacebookPostMetrics } from "../src/constants/facebookVia.js";
import type { FacebookPage, FacebookPost } from "../src/types/facebookVia.js";
const now = Date.now(),
  day = 86400000;
const page = { name: "Test", folderName: "Demo", followersCount: 12000 } as FacebookPage;
const data = Array.from(
  { length: 15 },
  (_, i) =>
    ({
      notes: "",
      status: "posted",
      layoutId: i < 5 ? "L14" : i < 10 ? "L05" : "L02",
      contentKind: "photo",
      folderName: String(i),
      order: i + 1,
      postedAt: new Date(now - day).toISOString(),
      caption: "Test " + i,
      comment: i < 10 ? "https://example.org" : "",
      blogAssets: [],
      assets: [],
      blogTitle: "",
      blogSlug: "",
      blogUrl: "",
      blogBody: "",
      postUrl: "",
      metrics: { ...emptyFacebookPostMetrics(), fetchedAt: new Date(now).toISOString(), reach: 100, reactions: 10, web: i < 10 ? { clicks: i < 5 ? 12 : 0, impressions: 100 } : undefined },
    }) as FacebookPost,
);
assert.equal(layoutIds.length, 23);
// Group layouts: 6 and 8 labeled real photos, INFO only, one post file, never picked by blind rotation.
assert.equal(layoutBrief("L17", 3, "en").sources, 6);
assert.equal(layoutBrief("L18", 3, "en").sources, 8);
assert.deepEqual(["L19", "L20", "L21", "L22", "L23"].map(id => layoutBrief(id as "L19", 3, "en").sources), [5, 9, 4, 12, 4]);
assert.deepEqual(layoutStyles("L01", false), ["CLEAN", "HEADLINE", "QUESTION", "BIRTHDAY", "HEAVENLY", "MEMORIAL", "WEDDING", "ANNIVERSARY"]);
assert.deepEqual(layoutStyles("L01", true), ["CLEAN", "HEADLINE", "QUESTION", "MEMORIAL"]);
assert.deepEqual(eventPairs({ kind: "birthday", gone: false, years: 72 }, false), ["L01:BIRTHDAY", "L02:BIRTHDAY", "L13:BIRTHDAY", "L23:INFO"]);
assert.equal(eventPairs({ kind: "birthday", gone: true, years: 90 }, false)[0], "L23:INFO");
assert.ok(eventPairs({ kind: "birthday", gone: true, years: 91 }, false).every(p => !p.endsWith("BIRTHDAY")));
assert.ok(!eventPairs({ kind: "birthday", gone: false, years: 80, belated: true }, false).includes("L23:INFO"));
assert.equal(eventPairs({ kind: "death", gone: false, years: 9 }, false)[0], "L01:MEMORIAL");
assert.ok(Object.hasOwn(treatments, "HEADLINE"));
assert.equal(layoutBrief("L17").files, 1);
assert.deepEqual(layoutStyles("L17", false), ["INFO"]);
assert.deepEqual(layoutStyles("L18", true), ["INFO"]);
assert.ok(linkLayouts.includes("L18") && groupLayouts.every(id => layoutIds.includes(id)));
for (let off = 0; off < 40; off++) for (const link of [true, false])
  assert.ok(!recommendLayouts([], link, off, new Set()).choices.some(id => groupLayouts.includes(id)), "rotation never offers group layouts " + off);
const converted = { ...data[10], layoutId: "L16", imageStyle: "OVERLAY", isAiImage: true, publishedWithoutImage: true, assets: [{ mediaType: "image" }] } as FacebookPost;
const overlay = { ...converted, folderName: "fresh", publishedWithoutImage: undefined };
const comparison = analyzeFacebookPageStrategy(page, [converted, overlay], now);
assert.equal(comparison.weaponRows.find(row => row.code === "W4_PHOTO_OVERLAY")?.totalPosts, 1);
assert.equal(layoutHistory([converted, overlay], now).find(row => row.id === "L16")?.n, 1);
assert.equal(comparison.postWeaponsByFolder[converted.folderName].shortTag, "Bài chữ");
assert.equal(actualLayout({ ...data[0], layoutId: "L16", imageStyle: "OVERLAY" }), "L16");
assert.equal(Object.keys(treatments).length, 14);
const assets = new Set([...layoutIds, ...Object.values(variants), ...Object.values(treatments).map(t => t[2])]);
assert.equal(assets.size, 35);
for (const asset of assets) {
  const png = readFileSync(new URL("../public" + layoutPreviewPath(asset), import.meta.url));
  assert.equal(png.toString("ascii", 1, 4), "PNG");
  assert.equal(png.readUInt32BE(16) * 5, png.readUInt32BE(20) * 4);
}
assert.equal(variantFor("L05", "RIGHT"), "RIGHT");
assert.equal(variantFor("L06", "BOTTOM"), "BOTTOM");
assert.equal(variantFor("L01", "RIGHT"), undefined);
const history = layoutHistory(data, now);
assert.equal(history.find((h) => h.id === "L05")?.ctr, 0);
assert.equal(recommendLayouts(history, true, 0, new Set()).choices[0], "L14");
assert.equal(recommendLayouts(history, false, 0, new Set()).choices[0], "L02");
assert.equal(layoutHistory(data.slice(0, 4), now).find((h) => h.id === "L14")?.ctrN, 4);
assert.equal(
  layoutHistory(
    [
      { ...data[0], status: "draft" },
      { ...data[0], postedAt: new Date(now - 3600000).toISOString() },
    ],
    now,
  ).find((h) => h.id === "L14")?.n,
  0,
);
assert.equal(actualLayout({ ...data[0], layoutId: undefined }), undefined);
const multi = { ...data[0], layoutId: undefined, metrics: { ...data[0].metrics, insights: { fbAttachmentType: "multi_photo" } }, assets: Array(3).fill({ mediaType: "image" }) } as FacebookPost;
assert.equal(actualLayout(multi), "L10");
assert.equal(actualLayout({ ...multi, layoutId: null }), undefined);
const report = analyzeFacebookPageStrategy(page, data, now);
const spec = report.nextDaySlots[0];
assert.ok(report.nextDaySlots.some((s) => s.isLinkSlot && s.layoutChoices?.[0] === "L14"));
assert.ok(report.nextDaySlots.some((s) => !s.isLinkSlot && s.layoutChoices?.[0] === "L02"));
for (const [i, id] of layoutIds.entries()) {
  const brief = layoutBrief(id, 5);
  assert.equal(brief.sources, [1, 1, 2, 2, 3, 3, 4, 5, 9, 5, 1, 1, 2, 2, 1, 1, 6, 8, 5, 9, 4, 12, 4][i]);
  assert.equal(brief.files, id === "L10" ? 5 : 1);
  assert.ok(renderToStaticMarkup(createElement(LayoutPreview, { id })).includes(brief.name));
  const [slot] = normalizeAiMarketingSlots([{ slotNumber: 1, layoutId: "bad", photoCountSuggestion: 5 }], [{ ...spec, slotNumber: 1, isLinkSlot: false, layoutChoices: [id] }]);
  assert.equal(slot.layoutId, id);
  assert.equal(slot.photoCountSuggestion, brief.files);
  assert.ok(slot.visualDirection.includes(brief.text));
}
for (let i = 0; i < 30; i++) {
  const slots = analyzeFacebookPageStrategy(page, [], now + i * day).nextDaySlots;
  const plan = normalizeAiMarketingSlots(
    slots.map((s) => ({ slotNumber: s.slotNumber, layoutId: "L10", photoCountSuggestion: 4 })),
    slots,
  );
  assert.equal(new Set(plan.map((s) => s.layoutId)).size, plan.length);
  assert.ok(plan.filter((s) => s.layoutId === "L10").length <= 1);
  assert.ok(plan.every((s) => !s.isLinkSlot || linkLayouts.includes(s.layoutId!)));
}
const nonlink = { ...spec, isLinkSlot: false };
const modes = normalizeAiMarketingSlots(
  [1, 2, 3, 4].map((slotNumber) => ({ slotNumber, imageSourceMode: slotNumber === 3 ? "FB_NATIVE_COLOR" : "AI_GENERATED" })),
  [
    { ...nonlink, slotNumber: 1, layoutChoices: ["L16"] },
    { ...nonlink, slotNumber: 2 },
    { ...nonlink, slotNumber: 3 },
    { ...spec, isLinkSlot: true, slotNumber: 4, layoutChoices: ["L03"] },
  ],
);
assert.deepEqual(
  modes.map((s) => s.imageSourceMode),
  ["AI_GENERATED", "REAL_HD", "REAL_HD", "REAL_HD"],
);
assert.equal(modes[0].layoutId, "L16");
assert.equal(modes[0].weaponCode, "W4_PHOTO_OVERLAY");
assert.equal(modes[0].photoCountSuggestion, 1);
assert.equal(modes[3].layoutId, "L03");
console.log("18 layouts, previews, attribution, ranking, rotation and AI constraints passed");

const photo = { ...data[0], layoutId: undefined, caption: "Test  caption" } as FacebookPost;
const proposal = { sampleEnglishCaption: "Test caption", layoutId: "L06" } as const;
attachLayoutSuggestions([photo], [proposal]);
assert.equal(photo.aiLayoutSuggestion, "L06");
assert.equal(actualLayout(photo), undefined);
const ambiguous = { ...photo, aiLayoutSuggestion: undefined };
attachLayoutSuggestions([ambiguous], [proposal,proposal]);
assert.equal(ambiguous.aiLayoutSuggestion, undefined);
attachLayoutSuggestions([ambiguous,{...ambiguous}], [proposal]);
assert.equal(ambiguous.aiLayoutSuggestion, undefined);
const video = { ...ambiguous, contentKind: "video" } as FacebookPost;
attachLayoutSuggestions([video], [proposal]);
assert.equal(video.aiLayoutSuggestion, undefined);
console.log("Read-only AI suggestion matching passed");
