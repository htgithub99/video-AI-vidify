import assert from "node:assert/strict";
import type { FacebookPost, FacebookPage } from "../src/types/facebookVia.js";
import { relatedHistory, orderForPage } from "../src/features/facebook-pages/lib/pageStoryHistory.js";
import { placeEvents } from "../src/features/facebook-pages/lib/eventRadar.js";
import { strategyBrief } from "../src/features/facebook-pages/lib/strategyBrief.js";
import { modes, pages } from "./facebook-plan-fixtures.js";

import { webRules } from "../src/features/facebook-pages/lib/webEditorial.js";

const date = "2027-01-01";
const now = Date.parse("2026-12-31T12:20:00+07:00");
const page = (name: string, niche: string, viaId = "one") =>
  ({name, niche, viaId, folderName:name, folderPath:"D:/pages/"+name} as FacebookPage);
const post = (folder: string) => ({
  viaId:"one", pageFolder:folder, status:"draft", order:25, scheduledAt:"2026-12-31T15:15:00Z",
  caption:"Anthony Hopkins in a rehearsal room.", imageStyle:"BIRTHDAY", metrics:{},
} as FacebookPost);
const peer = page("Cinema", "Hollywood movies");
const own = page("Screen", "Hollywood actors");
const rows = [own,peer,page("Tennis","sports"),page("Wrong","Hollywood movies","two")];
const history = await relatedHistory(own,[],date,async()=>rows,async folder=>{
  assert.equal(folder,peer.name);
  return [post(folder),{...post(folder),caption:"Private",viaId:"two"},{...post(folder),caption:"Old",scheduledAt:"2026-12-01T15:15:00Z"}];
});
assert.equal(history.excerpts.length,1);
assert.match(JSON.stringify(history),/hopkins/i);
assert(!JSON.stringify(history).includes(post(peer.name).caption));
assert.equal(history.incomplete,false);
assert((await relatedHistory(own,[],date,async()=>rows,async()=>{throw Error("offline")})).incomplete);
// Midnight in VN is 17:00 UTC the day before. Include the entire planned day.
const many = await relatedHistory(own, [], date, async () => rows, async folder => [
  ...Array.from({length: 32}, (_,i) => ({...post(folder), caption: "Premiere in " + (1980+i)})),
  ...["2026-12-17T16:59:59Z","2026-12-17T17:00:00Z","2027-01-01T16:59:59Z","2027-01-01T17:00:00Z"].map((scheduledAt,i) =>
    ({...post(folder), scheduledAt, caption:"Festival " + (2015+i)})),
  {...post(folder),scheduledAt:"",caption:"A rehearsal at River House https://example.org/data private@example.org"},
]);
assert.equal(many.excerpts.length,35);
assert.equal(many.incomplete,false);
assert.equal(many.excerpts[0].date, "2027-01-01");
assert.equal(many.excerpts.at(-2)?.date, "2026-12-18");
assert.equal(many.excerpts.at(-1)?.date, null);
assert.doesNotMatch(JSON.stringify(many), /example|private|2015|2018/);
const radar = placeEvents([{time:"08:15",role:"E"}],date,{topic:"film",subjects:["Anthony Hopkins"]},[post(own.name)]);
assert(radar.covered.some(e=>e.name==="Anthony Hopkins"));
assert(!radar.placed.some(e=>e.name==="Anthony Hopkins"));
const order = orderForPage(["E","S","Q","V"],["08:15","10:45","19:00","22:15"],date,[{...post("Screen"),role:"V"}],"Screen");
assert.equal(order[2],"V");
const priorVote = {...post("Screen"), role:"V" as const, scheduledAt:"2026-12-30T12:00:00Z"};
const times = ["08:15","10:45","19:00","22:15"];
assert.deepEqual(orderForPage(["N","I","S","V"], times, date, [priorVote], "New"), ["N","I","V","S"]);
assert.deepEqual(orderForPage(["N","I","J","V"], times, date, [priorVote], "New"), ["N","I","J","V"]);
assert.deepEqual(orderForPage(["S","V"], times.slice(2), date, [priorVote,{...post("Screen"),role:"S"}], "New"), ["S","V"]);
assert.deepEqual(orderForPage(["S","V"], times.slice(2), date, [{...priorVote,role:undefined,contentFormat:"matchup"}], "New"), ["V","S"]);
assert.match(webRules(), /hai báo lớn độc lập/);
assert.doesNotMatch(webRules(), /dùng một nguồn/);
for (const [,name,niche] of pages) for (const mode of modes) {
  const args = {page:page(name,niche),posts:[],blogs:[],rules:"",now,options:{mode,targetDate:date}};
  const brief = strategyBrief({...args,peerHistory:history});
  const slots = (s:string)=>s.split("\n").find(l=>l.startsWith('{"budget"'));
  assert.equal(brief.text.split("two independent major outlets").length-1,1);
  assert.doesNotMatch(brief.text,/single (verified |news )?source|dùng một nguồn|a family or representative statement, or two major outlets/i);
  assert.equal(slots(brief.text),slots(strategyBrief(args).text));
  assert.equal(brief.text.split("Full story: <URL>").length-1,Number(brief.allowWeb));
  assert.equal(brief.text.split("without a caption word quota").length-1,1);
  assert.doesNotMatch(brief.text,/radar is exempt|Follow the Page identity rule above|Use 2–5 real photos|Consider offer|L09 needs|L20 needs/);
  assert.equal(brief.text.includes("Only the web rules below determine"),brief.allowWeb);
  assert.match(brief.text,/final Facebook layout's exact source count/);
  if (brief.allowWeb) assert.match(brief.text,/Ảnh bìa và ít nhất 3 ảnh trong bài/);
  if (brief.text.includes('"requiredPairByFormat"') && brief.text.includes('"role":"V"'))
    assert.match(brief.text,/requiredPairByFormat takes precedence/);
}
process.stdout.write("PASS 91 briefs, peer isolation, midnight coverage, role history and single link instruction\n");
