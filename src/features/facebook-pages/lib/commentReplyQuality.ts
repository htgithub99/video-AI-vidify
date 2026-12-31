// Only the individual commenter can establish their own experience.
const companion = /^(?:with )?(?:my|our) (?:(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|all|both|older|younger|little|best) )*(?:kids|children|family|wife|husband|partner|parents|mom|mum|dad|mother|father|sisters?|brothers?|sons?|daughters?|friends?|grandkids|grandchildren|grandma|grandpa|boyfriend|girlfriend)$/i;
const noExperience = /^(?:i |we )?(?:(?:have |had )?never|haven['’]?t|hadn['’]?t|didn['’]?t) (?:seen|see|watch(?:ed)?|hear(?:d)?|listen(?:ed)? to|try|tried|read|visit(?:ed)?|play(?:ed)?|go|been)\b/i;
const clean = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}’']+/gu, " ").trim();

export function replyIntent(fan: string) {
  const text = clean(fan);
  if (companion.test(text)) return "companion only";
  if (noExperience.test(text) && !/\b(?:until|before today|before yesterday|till|finally|since|but now|but i have)\b/.test(text)) return "denies prior experience";
  if (/\?\s*$/.test(fan)) return "question";
  if (!text || text.split(" ").length <= 3) return "short answer or reaction";
  return "interpret in context";
}

const projection = /\b(?:pure chaos|a handful|must have been|must['’]ve been|you must (?:have|be|feel)|i bet (?:you|he|she|they)|(?:you|he|she|they) (?:loved|enjoyed|hated|cried|laughed))\b/i;
const inventedSetting = /\b(?:theat(?:er|re)s?|cinemas?|stadium|arena|front row|on the couch|at home|movie night|opening night|in the stands|backstage|at the concert|on the radio|in the kitchen)\b/i;
const assumedExperience = /\b(?:remember (?:when|the|that|your)|your (?:favorite|favourite|last|memories)|you (?:liked|loved|enjoyed|watched|saw|heard|tried|felt|remember)|(?:watch|see|try|hear|play|read) (?:it |that )?again|rewatch|stayed with you|made you|did you (?:like|enjoy|think|feel)|which (?:part|scene|moment))\b/i;

export function fitsFanContext(en: string, fan: string) {
  const intent = replyIntent(fan);
  if (intent === "denies prior experience" && (assumedExperience.test(en) || /\b(?:you(?:'ll|’ll| will) (?:love|enjoy)|you have to|you need to|you missed out|your first time (?:was|must))\b/i.test(en))) return false;
  if (intent === "companion only") {
    if (inventedSetting.test(en) || /\b(?:scenes?|ending|plot twist|final score|encore|chaos|chaotic|rowdy|wild ride)\b/i.test(en)) return false;
  }
  if (intent === "companion only" || intent === "denies prior experience" || intent === "short answer or reaction") {
    if (projection.test(en) && !projection.test(fan)) return false;
  }
  return true;
}

// Compare content words within one card only. Preserve negations and numbers.
const filler = /^(?:a|an|the|is|are|was|were|what|how|such|really|very|so|just|that|this|to|of|with|for|and|it|you|your)$/;
function ideas(s: string) {
  return new Set(clean(s).split(" ").filter(w => w && !filler.test(w)));
}
export function similarReply(a: string, b: string) {
  const left = ideas(a), right = ideas(b);
  if (Math.min(left.size, right.size) < 2) return false;
  let common = 0;
  for (const word of left) if (right.has(word)) common++;
  return common / Math.max(left.size, right.size) >= 0.8;
}
