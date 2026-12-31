import type { FacebookPage, FacebookPost } from "../../../types/facebookVia.js";
import { day, published } from "./marketingAnalytics.js";
import { discussion, linkRole, type Role } from "./pagePlanRules.js";
import { avoidanceHint } from "./captionReference.js";
import { pageAudience } from "./pageAudience.js";
import { vnPlanDate } from "./pageAnalysisOptions.js";
import { topicGroup } from "./topicProfiles.js";

const timeOf = (p: FacebookPost) => p.status === "posted" ? published(p) : Date.parse(p.scheduledAt || "");
const startOf = (date: string) => Date.parse(date + "T00:00:00+07:00");

// Rotate within each group first. When a vote closed the last active day,
// prefer moving it to another discussion slot, then to an ordinary story slot.
function avoidRepeatedClosingVote(roles: Role[], history: readonly FacebookPost[]) {
  if (roles.at(-1) !== "V") return;
  const previous = history.reduce<FacebookPost | undefined>((last, post) =>
    !last || timeOf(post) > timeOf(last) ? post : last, undefined);
  if (!previous || !(previous.role === "V" || previous.contentFormat === "vote" || previous.contentFormat === "matchup")) return;
  let index = roles.findIndex(r => r === "C" || r === "Q");
  if (index < 0) index = roles.findIndex(r => r === "E" || r === "S" || r === "G");
  if (index >= 0) [roles[index], roles[roles.length - 1]] = ["V", roles[index]];
}
export function orderForPage(roles: Role[], times: string[], date: string, posts: readonly FacebookPost[], key: string) {
  if (roles.length !== times.length) return roles;
  const start = startOf(date);
  const history = posts.filter(p => ["posted", "scheduled", "draft"].includes(p.status) && timeOf(p) >= start - 14 * day && timeOf(p) < start);
  const result = [...roles];
  const lane = (r: Role) => linkRole(r) ? "link" : discussion(r) ? "discussion" : "story";
  for (const group of ["discussion", "story", "link"]) {
    const indices = roles.flatMap((r,i) => r !== "N" && lane(r) === group ? [i] : []);
    if (indices.length < 2) continue;
    const seed = Array.from(group + "/" + key + date).reduce((n,c) => (31*n + c.charCodeAt(0)) >>> 0, 0);
    const rotations = indices.map((_,k) => indices.map((_,j) => roles[indices[(j+k)%indices.length]]));
    const cost = (order: Role[]) => order.reduce((total,r,j) => {
      const hour = Number(times[indices[j]].slice(0,2));
      return total + history.reduce((score,p) => {
        const at = timeOf(p);
        const delta = Math.abs(new Date(at + 7*3600000).getUTCHours() - hour);
        return score + (p.role === r && delta <= 1 ? 1/(1+(start-at)/day) : 0);
      },0);
    },0);
    const scores = rotations.map(cost);
    const best = rotations.filter((_,i) => scores[i] === Math.min(...scores));
    indices.forEach((i,j) => { result[i] = best[seed % best.length][j]; });
  }
  avoidRepeatedClosingVote(result, history);
  return result;
}

type StoryHint = ReturnType<typeof avoidanceHint> & { date: string | null };
export type PeerHistory = { excerpts: StoryHint[]; incomplete: boolean };

// A separate exclusion list, never fed to analytics, reference selection or link budgets.
export async function relatedHistory(page: FacebookPage, own: FacebookPost[], date: string,
  list: () => Promise<FacebookPage[]>, read: (folder: string) => Promise<FacebookPost[]>): Promise<PeerHistory> {
  const start = startOf(date);
  const group = topicGroup(pageAudience(page,own).topic);
  const result: PeerHistory = { excerpts: [], incomplete: false };
  const peers = (await list().catch(() => { result.incomplete = true; return []; })).filter(p =>
    p.viaId === page.viaId && p.folderName !== page.folderName && topicGroup(pageAudience(p,[]).topic) === group);
  // Keep requests bounded even for large accounts.
  for (let i=0; i<peers.length; i+=3) {
    const batches = await Promise.all(peers.slice(i,i+3).map(async peer => {
      const posts = await read(peer.folderName).catch(() => { result.incomplete = true; return []; });
      const hints: StoryHint[] = [];
      for (const post of posts) {
        if (post.viaId !== page.viaId || post.pageFolder !== peer.folderName ||
            !["draft","scheduled","posted"].includes(post.status)) continue;
        const at = timeOf(post);
        const dated = Number.isFinite(at);
        if (dated && (at < start - 14 * day || at >= start + day)) continue;
        if (!dated && post.status !== "draft") result.incomplete = true;
        const copy = [post.caption, post.imageText].filter(Boolean).join(" ").trim();
        if (!copy) {
          result.incomplete = true;
          continue;
        }
        const hint = avoidanceHint(copy.replace(/https?:\/\/\S+|\S+@\S+/gi,""));
        hints.push({ date: dated ? vnPlanDate(at) : null, ...hint });
      }
      return hints;
    }));
    result.excerpts.push(...batches.flat());
  }
  const unique = [...new Map(result.excerpts.map(hint => [JSON.stringify(hint), hint])).values()];
  return { excerpts: unique.sort((a,b) => (b.date ?? "").localeCompare(a.date ?? "")), incomplete: result.incomplete };
}
