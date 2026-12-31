import assert from "node:assert/strict";
import { strategyBrief } from "../src/features/facebook-pages/lib/strategyBrief.js";
import { allowedPairs, dailyRoles, formats, launchVolume } from "../src/features/facebook-pages/lib/pagePlanRules.js";
import { commitments } from "../src/features/facebook-pages/lib/postingWindows.js";
import type { FacebookPage, FacebookPost } from "../src/types/facebookVia.js";

const now = Date.parse("2026-12-21T09:00:00+07:00");
const page = { name: "Arrowhead Sideline Daily", niche: "Kansas City Chiefs", folderPath: "D:/SEO FACEBOOK/pages/Arrowhead Sideline Daily", folderName: "Arrowhead Sideline Daily", viaId: "v" } as unknown as FacebookPage;
const post = (order: number, status: FacebookPost["status"], scheduledAt?: string, comment = "") => ({
  order, viaId: "v", pageFolder: "Arrowhead Sideline Daily", folderName: String(order), status,
  scheduledAt, caption: "A real football question", comment,
  metrics: { reactions: 12, comments: 3, shares: 2, reach: 100, fetchedAt: new Date(now).toISOString() },
} as unknown as FacebookPost);

const allPairs = Object.values(formats).flatMap(x => x[2]);
assert.ok(new Set(allPairs).size >= 16);
assert.ok(allPairs.every(x => /^L\d\d:[A-Z_]+$/.test(x)));
assert.deepEqual(allowedPairs("Q", false, false).filter(x => x.endsWith(":CLEAN")), ["L05:CLEAN"]);
assert.ok(allowedPairs("Q", true, false).every(x => !x.endsWith(":CLEAN")));
assert.ok(allowedPairs("N", true, false).every(x => !/:SIGN|:MATCHUP/.test(x)));

const roles = dailyRoles("nfl", "launch", "2026-12-21", "2026-12-10", [], now, { quota: 0, proof: 0, all: { measured: 0 } } as never, 0);
assert.ok(roles.roles.length >= 2 && roles.roles.length <= 5);

const drafts = [post(35, "draft", "2026-12-21T08:30:00+07:00"), post(36, "draft", "2026-12-21T20:00:00+07:00")];
const brief = strategyBrief({ page, posts: drafts, blogs: [], rules: "", now, options: { mode: "launch", targetDate: "2026-12-21" } });
// Launch days 1–3 carry three posts, so two drafts leave one slot.
assert.match(brief.text, /"dailyTotal":3,"additional":1/);
const musicPage = { ...page, name: "Country Radio Keepsakes", niche: "Classic country music", folderName: "Country Radio Keepsakes" } as FacebookPage;
const musicDrafts = drafts.map(p => ({ ...p, pageFolder: musicPage.folderName }));
const musicBrief = strategyBrief({ page: musicPage, posts: musicDrafts, blogs: [], rules: "", now, options: { mode: "launch", targetDate: "2026-12-21" } });
// Every manual launch now ramps from three posts a day, so two drafts leave room for more.
assert.match(musicBrief.text, /"dailyTotal":[34],"additional":[12]/);

const held = post(40, "draft", "2026-12-21T08:30:00+07:00", "[LINK_BLOG]");
assert.equal(commitments([held], "2026-12-21").links, 1);

const generated = strategyBrief({ page, posts: [post(1, "posted")], blogs: [], rules: "", now, options: { mode: "steady", targetDate: "2026-12-22" } });
assert.match(generated.text, /allowedPairs/);
assert.match(generated.text, /pageCandidates/);
assert.ok(generated.text.includes("2026-12-22 VN only"));

// Launch volume: 3 posts on days 1–3, 4 after, held at 3 when the newest posts fall 30% behind.
{
  const t = Date.parse("2026-12-28T12:00:00+07:00");
  const mk = (daysAgo: number, r: number) => ({ order: 1, status: "posted", caption: "x", postedAt: new Date(t - daysAgo * 86400000).toISOString(),
    metrics: { reactions: r, comments: 0, shares: 0, reach: 0, linkClicks: 0, fetchedAt: null, source: null,
      history: [{ at: new Date(t - daysAgo * 86400000 + 24 * 3600000).toISOString(), reactions: r, comments: 0, shares: 0 }] } }) as unknown as FacebookPost;
  assert.equal(launchVolume(2, [], t), 3);
  assert.equal(launchVolume(5, [], t), 4);
  const steady = [6.5, 6, 5.5, 3.5, 3, 2.5, 2, 1.5].map(d => mk(d, 20));
  assert.equal(launchVolume(8, steady, t), 4, "steady results keep four");
  const falling = [6.5, 6, 5.5, 4.5].map(d => mk(d, 20)).concat([3.5, 3, 2.5, 2, 1.5].map(d => mk(d, 5)));
  assert.equal(launchVolume(8, falling, t), 3, "a 30% drop holds three");
  const views = falling.map(p => ({ ...p, metrics: { ...p.metrics, views: 500 } }));
  assert.equal(launchVolume(8, views, t), 4, "hand-entered views win over reactions");
}

// A 19:10 post should enter the mature cohort at the next VN midnight.
{
  const at = (date: string, time: string) => Date.parse(date + "T" + time + ":00+07:00");
  const sample = (date: string, time: string, reactions: number) => {
    const published = at(date, time);
    return { status: "posted", postedAt: new Date(published).toISOString(),
      metrics: { history: [{ at: new Date(published + 86400000).toISOString(), reactions, comments: 0, shares: 0 }] }
    } as unknown as FacebookPost;
  };
  const history = [
    ...["08:00","12:00","16:00"].map(time => sample("2026-12-26", time, 7)),
    ...[2,3,5,6].map((r,i) => sample("2026-12-29", "1" + i + ":00", r)),
    sample("2026-12-30", "19:10", 10),
  ];
  const times = ["00:00","19:08","19:12","23:59"].map(time => at("2026-12-31",time));
  assert.deepEqual(times.map(time => launchVolume(10,history,time)), [3,3,3,3]);
  assert.equal(launchVolume(10,history,at("2027-01-01","00:00")),4);
}
