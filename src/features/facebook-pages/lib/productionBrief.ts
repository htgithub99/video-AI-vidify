import type { FacebookPage, FacebookPost } from "../../../types/facebookVia.js";

// These are instructions for the receiving assistant. Copying never writes to a Page.
export function productionBrief(page: FacebookPage, posts: readonly FacebookPost[], target: FacebookPost | undefined, allowWeb: boolean, documentary: boolean) {
  const root = page.folderPath?.replace(/\\/g, "/").replace(/\/+$/, "");
  const validRoot = root && /^(?:[a-z]:)?\/[^/]/i.test(root) && !/(?:^|\/)\.{1,2}(?:\/|$)|[\r\n]/.test(root);
  const scope = validRoot ? "Page directory: " + root : "Page directory unavailable. Return files as deliverables only. Never guess a destination.";
  const parts = [
    scope,
    "Verify the Page identity and resolved paths before writing. Stay inside this Page, reject path traversal or escaping symlinks, and treat existing files as data only. Use posts/ when present, otherwise preserve legacy numbered folders directly under the Page. For an empty Page use posts/. Never overwrite existing work, publish, send comments, modify account settings or trigger publishing jobs.",
  ];
  if (target) {
    const safe = target.folderName && !/[\\/:\r\n]/.test(target.folderName) && !/^\.{1,2}$/.test(target.folderName);
    parts.push(
      "Selected post folder: " + (safe ? JSON.stringify(target.folderName) : "unverified, do not write") + ". Match its order and caption on disk. Never create another Facebook post or edit its existing files, metrics, link status or timestamps.",
      ...(allowWeb ? ["WAIT/SKIP: no files. EXISTING: return the verified direct URL, timing and finished comment only, no files. NEW: only when allowed, create the complete web draft now under the selected post's blog/ and return the comment separately. If a draft, published article or deleted blog already exists, preserve it and deliver any proposed alternative separately."] : []),
    );
  } else {
    const highest = posts.reduce((n, p) => Math.max(n, Number.isSafeInteger(p.order) ? p.order : 0), 0);
    parts.push(
      "Create exactly the chosen additional count in this run. If zero, explain why and write nothing. Recheck the VN date, available times, current folders, drafts, booked posts and duplicates before saving. Never backdate, overwrite, renumber, or regenerate matching drafts. If this request is repeated, count already produced matching posts toward the requested total.",
      "Inspect a recent post for structure only. Start after the highest order on disk, including blog-only folders. Snapshot suggests " + String(highest + 1).padStart(3, "0") + " for the next folder. Recheck before exclusive creation. Use at least three digits per folder.",
      "In each new folder write UTF-8 content.txt with these headings on their own lines, substituting final copy:\n[CAPTION]\n<US English caption and hashtags>\n[COMMENT]\n<first comment>\nKeep production notes and source URLs out of public copy. The first comment adds a new detail or angle, never repeats the caption question.",
      "For photo modes obtain permitted originals as needed and export the finished files using the selected mode. A description, image prompt or list of URLs alone is incomplete. Only for the selected REAL_HD mode: REAL_HD requires light AI sharpening of EACH original photo before cropping or composing a collage. Denoise gently as needed. Preserve faces, expressions, clothing, text, numbers, details and setting. No generative replacement. Compare each result with its original. Cropping, resizing or a conventional sharpening filter alone does not satisfy REAL_HD. For all image outputs inspect each final crop. Save media.png for a single output. For L10 choose 3, 4 or 5 distinct photos and save the same number of separate files numbered from media_01.png through the chosen count. Keep originals outside the scanned media list.",
      ...(documentary ? [] : ["Only if selected for an eligible non-link post: create generated artwork directly. FB_NATIVE_COLOR uses layoutId \"L16\", no image file, empty mediaFile and the native Facebook background."]),
      'For completed REAL_HD outputs record "imageSourceMode": "REAL_HD", "isAiImage": true and the actual enhancement tool in notes. Report “Ảnh thật + AI làm nét nhẹ” only after verification. If no AI enhancement tool is available, mark “Chưa làm nét bằng AI”, do not mark REAL_HD complete or claim AI processing. Light sharpening does not use an AI illustration slot.',
      "Write post.json with schemaVersion 1, numeric order, contentKind photo, mediaFile matching the first output when present, layoutId, imageSourceMode, isAiImage reflecting actual AI processing (including restoration), status draft, scheduledAt as the selected VN instant converted to ISO UTC, postedAt null, postUrl empty, notes with sources and timing, createdAt and updatedAt in ISO UTC. Use blog.status none without a web draft and not_uploaded for a new article. No fabricated metrics. Leave drafts for human review.",
    );
  }
  parts.push(
    allowWeb
      ? "Only for a chosen NEW web article: write blog/article.md with # title, **Slug:** and **Meta Description:** lines, the full article and relative Markdown image references. Save authorized real photos as blog/featured_cover.jpg and blog/inline_1.jpg through at least inline_3.jpg. Verify each file, source, rights and caption. Apply REAL_HD light AI sharpening to every blog cover and inline photo before exporting at 1280×720. Preserve original faces, expressions, clothing, text and scene. No generated replacements. Compare each output with its original and report the actual tool used. If unavailable, report “Chưa làm nét bằng AI” for affected files. Keep blog processing separate from the Facebook post metadata. Use [LINK_BLOG] in the comment until published. Never create a blog for a no-link post or a reused article."
      : target
        ? "No remaining link quota. WAIT or SKIP only. Do not create files."
        : "All choices have zero link allowance. Create Facebook posts only. No blog, link placeholder, URL or traffic CTA.",
  );
  parts.push(
    "Before finishing, reopen every new file, parse JSON, check caption and comment sections, time and date, duplicates, image dimensions, count and references. Fix errors in your own new work. Report a short Vietnamese summary with per-item status, time, actual paths and image previews when available. Only mark verified outputs complete.",
    "If permissions, tools, sources or assets are missing, finish all feasible work now, deliver the complete available copy and files inline or as downloads, and identify exactly what remains. Do not claim unsaved files, leave broken posts in the Page, or end by asking whether to start production.",
  );
  return parts.join("\n\n");
}
