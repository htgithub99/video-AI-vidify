import type { EditorialProfile } from "./editorialProfile.js";
import type { FacebookPost } from "../../../types/facebookVia.js";
import { isLink, linkType, median, published } from "./marketingAnalytics.js";
import { checkpoint, hour, scanKey } from "./smartScan.js";
import { referenceUse } from "./captionReference.js";
import { captionExcerpt } from "./postCraft.js";

type Lens = EditorialProfile["lens"];
type Goal = "comments" | "shares" | "reactions" | "clicks";
type Reference = {
  source: string; observed: string | null; lens: Lens; scope: string; goal: Goal;
  link: "confirmed" | "unseen" | "unknown"; coverage: "opening" | "excerpt";
  technique: string; risk: string; example: string; counter?: boolean;
};
// Dates describe the archived capture, never the publication date. Unobserved fields stay unknown.
const captures = "Anh_Lightbox_17_Page/";
// Feed excerpts catalogued in DE_XUAT_CAPTION_13_CHU_DE.md. The capture date and link status were not recorded.
const feed: [Lens,string,string,Goal,string,string,string][] = [
  ["nfl","NFLonFOX","game situation","shares","Use a down and distance to explain a decision.","Avoid treating predictions as results.","Show what a short gain made possible."],
  ["soccer","ESPNFC","substitution","shares","Explain the space a substitution changed.","Verify the substitution and score.","Compare the right wing before and after the change."],
  ["basketball","NBAonESPN","possession","comments","Isolate one matchup.","Keep a quoted answer with its question.","Ask which defender should switch on a specific screen."],
  ["baseball","MLBNetwork","at-bat","shares","Reconstruct the count and the decision.","Verify the pitch sequence.","Show why a batter let a particular pitch go."],
  ["sports","TennisTV","tennis technique","comments","Focus on a visible movement.","Do not transfer tennis terminology to another sport.","Compare two return positions."],
  ["country","thetasteofcountry","songwriting","shares","Connect a writing choice to what listeners hear.","Check who wrote the song.","Identify the instrument that changes the second verse."],
  ["music","LoudWire","live performance","comments","Distinguish the live take from the recording.","Verify the version.","Ask where listeners first notice the arrangement change."],
  ["film","ClassicHollywoodHQ","screen performance","shares","Connect a visible scene detail with a verified production decision.","Separate actor and character.","Identify a gesture that survived the final edit."],
  ["relationships","ClassicHollywoodCouples","public relationship","reactions","Start with an action between two people.","Avoid inferred private motives.","Show how a couple shared a public occasion."],
  ["celebrity","ClassicHollywoodCouples","public appearance","reactions","Describe a documented exchange.","Avoid relationship speculation.","Use one attributed recollection from an appearance."],
  ["entertainment","EntertainmentTonight","show","shares","Describe what happened on stage and who responded.","Check the full exchange.","Place a response in its original sequence."],
  ["politics","cnnpolitics","policy stage","shares","Separate proposal, vote and implementation.","Avoid partisan framing.","Explain which provision has actually taken effect."],
  ["news","Reuters","verified change","shares","Give time, place and the authority behind the change.","State remaining uncertainty.","Identify the next confirmed milestone."],
  ["general","smithsonianmagazine","discovery","shares","Begin with an observable detail.","Do not generalize beyond the evidence.","Explain a clue and what it establishes."],
];
export const captionLibrary: Reference[] = [
  ...feed.map(([lens,slug,scope,goal,technique,risk,example]): Reference => ({
    lens,source:"https://www.facebook.com/"+slug,scope,goal,technique,risk,example,
    observed:null,link:"unknown",coverage:"opening",
  })),
  {source:captures+"Top04_p03_ActivaJoker_Music/p03_post01.png", observed:"2026-12-12", lens:"music", scope:"artist and family", goal:"clicks", link:"confirmed", coverage:"opening",
    technique:"Connect a familiar performer to a less familiar family detail.", risk:"The ending was collapsed. No click data.", example:"Open with a relative’s documented contribution to the musician’s work."},
  {source:captures+"Top02_p01_OrangeHorizon_NFL/deep_p01_04.png", observed:"2026-12-12", lens:"nfl", scope:"match prediction", goal:"comments", link:"unknown", coverage:"excerpt",
    technique:"Attribute the forecast and identify the disputed matchup.", risk:"Avoid publicity language.", example:"Ask which defensive assignment could overturn the forecast."},
  {source:captures+"Top03_p10_OrangeBlueTerritory_CFB/deep_p10_05.png", observed:"2026-12-12", lens:"college", scope:"public statement", goal:"comments", link:"unknown", coverage:"excerpt",
    technique:"Find the original statement and the decision it affects.", risk:"The headline withholds the remark.", example:"Drop the controversy if the record is missing.", counter:true},
  {source:captures+"Top09_p07_GreenGoldTerritory_NFL/p07_post05.png", observed:"2026-12-12", lens:"nfl", scope:"fan response", goal:"comments", link:"unknown", coverage:"excerpt",
    technique:"State the incident in plain language.", risk:"Do not dictate a reader’s feelings.", example:"Replace a promise of tears with an observable action.", counter:true},
  {source:"Golden Hits Rewind/122259429488041029", observed:"2026-12-17", lens:"country", scope:"artist and family", goal:"clicks", link:"confirmed", coverage:"opening",
    technique:"Start with an action involving two family members.", risk:"The visible URL does not establish clicks.", example:"Describe who accompanied whom at a public ceremony."},
  {source:"Golden Hits Rewind/122257852490041029", observed:"2026-12-17", lens:"country", scope:"artist returning to work", goal:"clicks", link:"confirmed", coverage:"opening",
    technique:"Lead with a documented obstacle and its concrete consequence.", risk:"Avoid speculative medical details.", example:"Locate the first verified step back onto a stage."},
  {source:"Golden Hits Rewind/122258888720041029", observed:"2026-12-17", lens:"country", scope:"career change", goal:"reactions", link:"unseen", coverage:"opening",
    technique:"Connect two documented changes in the same period.", risk:"No visible URL does not establish absence of a link.", example:"Show how a change in circumstances affected the next performance."},
];

// An editorial analogy is not an observation of a particular Facebook post.
export function referenceFor(p: EditorialProfile, goal: Goal, angle = "") {
  const matches = captionLibrary.filter(x => x.lens === p.lens && x.goal === goal &&
    (goal === "clicks" ? x.link === "confirmed" : x.link !== "confirmed"));
  const examples = matches.filter(x => !x.counter && !(p.lens==="sports" && !/tennis/i.test(p.scope)));
  const subject = angle==="comeback" ? "returning" : angle;
  const sample = examples.find(x => subject && x.scope.includes(subject)) ?? examples[0];
  const avoid = matches.find(x => x.counter)?.risk;
  if (!sample) return {basis:"analogy", source:p.source, technique:goal==="clicks" ? p.extra : p.angle, avoid,
    scope:p.lens, link:"unknown", observed:null, example:goal==="comments" ? "Ask about one concrete choice in context." :
      goal==="clicks" ? "Name the extra evidence after giving the answer." : "Show the action and its specific result."};
  return {basis:sample.coverage, source:sample.source.split("/").at(-1), observed:sample.observed, scope:sample.scope,
    link:sample.link, technique:sample.technique, example:sample.example, avoid:avoid || sample.risk};
}

function goalFor(role: string): Goal {
  if (role==="I" || role==="J") return "clicks";
  if (["Q","C","V"].includes(role)) return "comments";
  return role==="E" ? "reactions" : "shares";
}

export function captionEvidence(profile: EditorialProfile, posts: readonly FacebookPost[], now: number, angles: readonly string[] = []) {
  const cohorts = new Map<string, {post:FacebookPost; value:number}[]>();
  const seen = new Set<string>();
  for (const post of posts) {
    const at = published(post);
    if (post.status !== "posted" || !(now-at >= 24*hour && now-at <= 30*24*hour) ||
      referenceUse(post,now)==="avoid only" || linkType(post)==="Chưa rõ") continue;
    const id = scanKey(post.postUrl) || post.folderName || String(post.order);
    if (seen.has(id)) continue;
    seen.add(id);
    const linked = isLink(post);
    for (const h of [24,72]) {
      if (now-at < h*hour) continue;
      const s = checkpoint(post,h,now);
      if (!s) continue;
      if (linked) {
        const w = post.metrics.web;
        const placed = w?.linkedAt ? Date.parse(w.linkedAt) : at + (w?.delay ?? NaN)*60000;
        if (!(placed>=at && placed<=Date.parse(s.at))) continue;
      }
      const goals: Goal[] = linked ? ["clicks"] : !post.role ? [] :
        ["Q","C","V"].includes(post.role) ? ["comments"] : post.role==="E" ? ["reactions"] :
        ["S","G","N"].includes(post.role) ? ["shares"] : [];
      for (const goal of goals) {
        const value = goal==="clicks" ? s.linkClicks : s[goal];
        if (value == null || !Number.isFinite(value) || value<0) continue;
        const key = goal+"/"+h;
        const group = cohorts.get(key) ?? [];
        group.push({post,value});
        cohorts.set(key,group);
      }
    }
  }
  return (roles: readonly string[]) => {
    const goals = new Set(roles.map(goalFor));
    return [...goals].map(goal => {
      const checkpoints = [24,72].map(hours => {
        const rows = cohorts.get(goal+"/"+hours) ?? [];
        const n = rows.length;
        if (n<5) return {hours,n};
        const baseline = median(rows.map(r=>r.value))!;
        // Compare only measured posts matching the same goal, age and media type.
        const groups = new Map<string,number[]>();
        for (const {post,value} of rows) {
          const lane = /(?:^|[·\n])\s*Coverage:\s*(core|adjacent|current|community|experiment)\b/i.exec(post.notes || "")?.[1].toLowerCase();
          if (!lane || referenceUse(post,now) !== "writing") continue;
          const key = (post.contentKind || "unknown") + "/" + lane;
          const values = groups.get(key) ?? [];
          values.push(value);
          groups.set(key,values);
        }
        const coverage = [...groups].filter(([,values])=>values.length>=5)
          .map(([group,values])=>({group,n:values.length,median:median(values)}));
        const evidence = {hours,n,baseline,...(coverage.length ? {coverage} : {})};
        const best = rows.reduce((a,b)=>a.value>=b.value?a:b);
        if (best.value<=baseline) return evidence;
        const typical = rows.filter(r=>r!==best).sort((a,b)=>Math.abs(a.value-baseline)-Math.abs(b.value-baseline))[0];
        const describe = (r:typeof best) => {
          const unsuitable = referenceUse(r.post,now) !== "writing";
          return {id:r.post.order,value:r.value,copy:unsuitable ? undefined : captionExcerpt(r.post.caption,105),
            ...(unsuitable ? {use:"counts only"} : {})};
        };
        return {...evidence,high:describe(best),typical:describe(typical)};
      });
      const comparable = checkpoints.some(c=>"high" in c && c.high?.copy && c.typical?.copy);
      return {goal,linked:goal==="clicks",checkpoints,...(!comparable ? {trial:referenceFor(profile,goal, angles[roles.findIndex(role=>goalFor(role)===goal)])} : {})};
    });
  };
}

export function coachingBrief(profile: EditorialProfile, posts: readonly FacebookPost[], now:number, roles:readonly string[], angles:readonly string[] = []) {
  const rows = captionEvidence(profile,posts,now,angles)(roles);
  for (const row of rows) {
    if (row.trial?.basis === "analogy" && row.trial.technique === profile.angle)
      row.trial.technique = "Use the editorial lens above for " + row.goal + ".";
  }
  return "Caption evidence, own Page only. Compare high and typical at the same hour and goal. Compare coverage lanes only within one media type. Do not optimize a mix from a single winner. Baseline is the median count, not a rate or proof of cause. Below five usable posts report insufficient evidence. Trials are techniques only, never facts or performance claims. Opening samples inform only the opening. Keep IDs and sources private. " + JSON.stringify(rows);
}
