import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { FacebookPage, FacebookPost, PageDevelopment } from "../src/types/facebookVia.js";
import { modes, pages } from "./facebook-plan-fixtures.js";
import { layoutBrief, layoutIds, layoutStyles, eventStyles } from "../src/features/facebook-pages/lib/photoLayouts.js";
import { validatePairs } from "../src/features/facebook-pages/lib/editorialVisual.js";
import { strategyBrief } from "../src/features/facebook-pages/lib/strategyBrief.js";
import { analyzeFacebookPageStrategy } from "../src/features/facebook-pages/lib/facebookPageStrategyEngine.js";
import { buildAiMarketingDirectorPrompt } from "../src/features/facebook-pages/server/services/facebookAiMarketingService.js";

const ps = readFileSync(new URL("./render-facebook-post-layout.ps1", import.meta.url), "utf8");
const counts = new Map([...ps.matchAll(/(L\d\d) = (\d+)/g)].map(m => [m[1], Number(m[2])]));
const styles = new Map([...ps.matchAll(/(L\d\d) = @\(([^)]+)\)/g)].map(m => [m[1], m[2].replaceAll("'", "").split(",").sort()]));
assert.equal(layoutIds.length, 23);
for (const id of layoutIds) {
  assert.deepEqual(layoutStyles(id, false).sort(), styles.get(id), id);
  if (id === "L10") {
    assert.match(ps, /Photos.Count -lt 3 -or \$Photos.Count -gt 5/);
    for (const n of [3,4,5]) assert.equal(layoutBrief(id,n).files, n);
  } else assert.equal(layoutBrief(id).sources, counts.get(id), id);
}
assert.throws(() => validatePairs(["L05:QUESTION"], false));
assert.throws(() => validatePairs(["L04:MATCHUP"], false, { vote: "L09:INFO" }));
const D = 86400000, start = Date.parse("2026-12-24T00:00:00Z");
let cases = 0, events = 0, links = 0;
const profiles = ["new", "cold", "history"] as const;
for (const [topic, name, niche, subject] of pages) for (const mode of modes) for (const profile of profiles) {
  const page = { name, niche, viaId:"v", folderName:name, folderPath:"D:/SEO FACEBOOK/pages/" + name } as FacebookPage;
  const previous = { mode, startDate:"2026-12-24", recoveryStart:"2026-12-24" } as PageDevelopment;
  const posts = Array.from({length:profile==="new"?0:profile==="cold"?6:16}, (_,i) => ({
    order:i+1, status:"posted", viaId:"v", pageFolder:name, folderName:String(i+1), caption:subject+" and the story of an unexpected choice in "+(1980+i)+".",
    postedAt:new Date(start - (i+3)*D).toISOString(), notes:"", comment:"", blogTitle:"", blogSlug:"", blogBody:"", blogUrl:"", postUrl:"", assets:[], blogAssets:[],
    contentFormat:i%2?"memory_question":"milestone", imageStyle:"CLEAN", layoutId:"L01", role:"S",
    metrics:{reactions:profile==="cold"?1:80+i,comments:0,shares:0,reach:500,missing:[],fetchedAt:new Date(start-D).toISOString()},
  } as unknown as FacebookPost));
  for (let i=0;i<14;i++) {
    const now=start+(i-1)*D, targetDate=new Date(now+D).toISOString().slice(0,10), options={mode,targetDate};
    const where=[topic,mode,profile,targetDate].join("/");
    const {text}=strategyBrief({page,posts,blogs:[],rules:"",previous,now,options});
    const c=JSON.parse(text.split("\n").find(l=>l.startsWith('{"budget"'))!).choices[0];
    const times=new Set<string>();
    for (const s of c.slots) {
      assert.ok(!times.has(s.time),where); times.add(s.time);
      if (["I","J"].includes(s.role)) { links++; assert.ok(!s.event,where); }
      if (s.event) {
        events++; assert.ok(s.fallback?.allowedPairs.length,where);
        assert.ok(!s.fallback.allowedPairs.some((p:string)=>eventStyles.some(style=>p.endsWith(":"+style))),where);
        assert.ok(!/^(birthday|anniversary|tribute) /.test(s.fallback.contentFormat),where);
      }
      for (const b of [s,s.fallback].filter(Boolean)) {
        for (const pair of b.allowedPairs) {
          const [id,style]=pair.split(":");
          assert.ok(styles.get(id)?.includes(style),where+" "+pair);
          assert.ok(text.split("\n").some(l=>l.startsWith(id+" · ")&&l.includes(style)),where+" menu "+pair);
        }
        if (s.role==="V" && !b.event) assert.ok(b.allowedPairs.includes(b.requiredPairByFormat?.[b.contentFormat.split(" ")[0]]),where);
      }
    }
    assert.equal(c.maxNewLinks,c.linkPostTimesVN.length,where);
    const report=analyzeFacebookPageStrategy(page,posts,now,"vi",options,previous);
    const prompt=buildAiMarketingDirectorPrompt(page,posts,report,null,null,options);
    const line=prompt.split("\n").find(l=>l.startsWith("Lịch VN gợi ý."))!;
    const rows=JSON.parse(line.slice(line.indexOf("[")));
    assert.equal(rows.length,report.nextDaySlots.length,where);
    for (const row of rows) if(row.eventPairs) {
      assert.ok(!row.isLinkSlot && row.fallback.layoutChoices.length,where);
      assert.ok(row.eventPairs.every((p:string)=>row.layoutChoices.includes(p.split(":")[0])),where);
    }
    cases++;
  }
}
assert.ok(events && links);
console.log({casesPerFlow:cases,events,links,layouts:layoutIds.length,profiles});
