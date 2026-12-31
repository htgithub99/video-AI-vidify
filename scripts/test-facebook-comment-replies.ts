import assert from "node:assert/strict";
import { buildCommentReplyPrompt, hasReplyLink, normalizeCommentReplyItems, replyInputError, splitPastedFanComments } from "../src/features/facebook-pages/lib/commentReplyBrief.js";
import { hydrateCommentReplyDraft, writeCommentReplyDraft, createEmptyCommentReplyDraft } from "../src/features/facebook-pages/lib/commentReplyDraftStorage.js";
import type { FacebookPost } from "../src/types/facebookVia.js";
import { pages } from "./facebook-plan-fixtures.js";

const fan = ["2", "1995", "Robin Williams\nHe made us laugh.", "💙", "A", "Tom Hanks", "I miss my mom.", "Did they meet at school?"];
assert.deepEqual(splitPastedFanComments("Top fan\r\n" + fan.join("\r\n---\r\n") + "\r\nLike\r\nReply"), fan);
assert.equal(replyInputError(fan), "");
assert.match(replyInputError(splitPastedFanComments([...fan, "Ninth"].join("\n---\n"))), /8/);
assert.match(replyInputError(splitPastedFanComments("a".repeat(701))), /700/);
assert.equal(replyInputError(["💙".repeat(700)]), "");
for (const comment of ["[LINK_BLOG]", "https://facebook.com/a", "https://media.tenor.com/a.gif", ""]) assert.ok(!hasReplyLink({comment}));
const firstComment = "See the interview https://example.org/interview";
assert.ok(hasReplyLink({comment:firstComment}));
assert.ok(!hasReplyLink({comment:firstComment,metrics:{web:{placement:"0-Link"}}}));
for (const [topic,pageName,pageNiche] of pages) for (const tone of ["auto","engage","concise","link"] as const) {
  const prompt = buildCommentReplyPrompt({pageName,pageNiche,topic,tone,firstComment,hasWebLink:true,fanComments:fan,caption:"An ordinary day."});
  assert.match(prompt,/EDITORIAL LENS/);
  assert.match(prompt,/exactly 2 distinct/);
  assert.ok(prompt.includes('"index":7'));
  assert.match(prompt, /intentHint/);
  assert.match(prompt, /Never borrow details/);
  assert.ok(!prompt.includes("https://"));
  assert.equal(prompt.includes("Reading suggestion:"),tone==="link");
}
const prompt=buildCommentReplyPrompt({pageName:"Timeless Starlight Stories",pageNiche:"Enduring celebrity marriages and friendships",topic:"film",fanComments:["1995"],tone:"link",caption:"When did you first hear about Robin and Christopher?",imageStyle:"CLEAN",imageText:"STALE",hasWebLink:false});
assert.match(prompt,/EDITORIAL LENS \[relationships\]/);
assert.doesNotMatch(prompt,/STALE|Reading suggestion:/);
assert.match(prompt,/exactly 3 distinct/);
const reply=(replyEn:string,meaningVi="Câu trả lời mẫu.")=>({replyEn,meaningVi});
const item=(index:number|string, ...replies:ReturnType<typeof reply>[])=>({index,replies});
const good=reply("That scene in Mrs. Doubtfire is unforgettable.");
const second=reply("The classroom scene made that friendship feel real.");
const check=(s:string,tone:"auto"|"concise"|"link"|"engage"="auto",comment="Robin")=>normalizeCommentReplyItems([item(0,reply(s))],[comment],tone).length;
assert.equal(check(good.replyEn,"concise"),1);
const screenshot = ["My 4 children", "My husband", "Never seen it"];
const safe = [
  "All four kids together for Forrest Gump!",
  "You shared that first viewing with your husband!",
  "There’s still a first time for Forrest Gump.",
];
const guesses = [
  "Four kids in the theater sounds like pure chaos.",
  "Nothing beats sharing that bench scene together.",
  "That ending must have stayed with you.",
];
const filtered = normalizeCommentReplyItems(screenshot.map((_, i) => item(i, reply(guesses[i]), reply(safe[i]))), screenshot, "concise");
assert.deepEqual(filtered.map(card => card.replies.map(r => r.replyEn)), safe.map(s => [s]));
assert.equal(check("Hope he enjoyed the running scenes as much.", "concise", "My husband"), 0);
assert.equal(check("That must have been a great family movie night.", "concise", "My 4 children"), 0);
assert.equal(check("Four kids together at the theater!", "concise", "My 4 children at the theater"), 1);
assert.equal(check("Which scene stayed with you?", "engage", "Never seen it"), 0);
assert.equal(check("Would you be interested in watching it someday?", "engage", "Never seen it"), 1);
assert.equal(check("Which scene stayed with you?", "engage", "Never seen it until yesterday"), 1);
assert.equal(check("You two at the stadium together!", "auto", "My dad"), 0);
assert.equal(check("What a night in the front row!", "link", "My best friend"), 0);
assert.equal(check("What did you think of the recipe?", "engage", "I haven't tried it"), 0);
assert.equal(check("Yes. Absolutely. Totally.", "auto"), 0);
const variations = normalizeCommentReplyItems([item(0, reply("What a lovely family tradition!"), reply("Such a lovely family tradition!"), reply("Three generations watching together!"))], ["Every year with my mom and daughter"]);
assert.equal(variations[0].replies.length, 2);
assert.equal(check("That scene was lovely. It made me smile.","concise"),0);
assert.equal(check("Which scene did you prefer?","concise"),0);
assert.equal(check("The classroom scene stands out. Which line stayed with you?","engage"),1);
assert.equal(check("The classroom scene stands out.","engage"),0);
assert.equal(check("I am so sorry for your loss.","engage","I lost my dad."),1);
assert.equal(check("What was his favorite movie?","engage","I lost my dad."),0);
assert.equal(check("The first comment has the interview.","link"),1);
assert.equal(check("The first comment has the interview."),0);
for(const bad of ["Thanks for sharing!", "Visit https://example.org/web", "See the pinned comment.", "@followers Hello", "#Movies are fun"]) assert.equal(check(bad),0);
const data=[item("1",second),item(0,good,good)];
const result=normalizeCommentReplyItems(data,fan.slice(0,2));
assert.deepEqual(result.map(x=>x.fanComment),["2","1995"]);
assert.deepEqual(result[0].replies,[good]);
for (const invalid of [[item(0,good)], [item(0,good),item(0,second)], [item(-1,good),item(1,second)], [item(0,good),item(1,good)], [item(0,good),item(1,reply("A lovely friendship.",""))]]) assert.deepEqual(normalizeCommentReplyItems(invalid,fan.slice(0,2)),[]);
const memory = new Map<string,string>();
Object.defineProperty(globalThis,"localStorage",{value:{getItem:(k:string)=>memory.get(k),setItem:(k:string,v:string)=>memory.set(k,v)},configurable:true});
const post={id:"p",viaId:"v",commentReplySession:{commentsText:"2\n---\n1995",tone:"auto",items:result,updatedAt:"2025-01-01"}} as FacebookPost;
assert.deepEqual(hydrateCommentReplyDraft(post,false).items,result);
writeCommentReplyDraft("v","p",{...createEmptyCommentReplyDraft(false),commentsInput:"New input",updatedAt:Date.now()});
assert.deepEqual(hydrateCommentReplyDraft(post,false).items,[]);
assert.equal(hydrateCommentReplyDraft(post,false).commentsInput,"New input");
assert.deepEqual(hydrateCommentReplyDraft({...post,id:"another",commentReplySession:{...post.commentReplySession!,tone:"link"}},false).items,[]);
process.stdout.write("PASS 13 topics x 4 tones, context checks, near duplicates, indexed batches, draft isolation and link eligibility\n");
