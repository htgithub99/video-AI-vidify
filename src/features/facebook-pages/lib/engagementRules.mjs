// Detects explicit engagement bait so it never becomes a reference, baseline or recovery signal.
// Identity questions ("Who still supports the Chiefs?") stay eligible: only explicit asks for
// reactions, comments, shares, tags or mass mentions count as bait.
const LOOKALIKES = {
  А: "A", В: "B", Е: "E", К: "K", М: "M", Н: "H", О: "O", Р: "P", С: "C", Т: "T", Х: "X", У: "Y", І: "I", Ј: "J", Ѕ: "S", Ԝ: "W", Ꭱ: "R",
  а: "a", в: "b", е: "e", к: "k", м: "m", н: "h", о: "o", р: "p", с: "c", т: "t", х: "x", у: "y", і: "i", ј: "j", ѕ: "s", ԁ: "d", ɡ: "g", ո: "n", ս: "u", ԝ: "w", һ: "h", ӏ: "l",
  Α: "A", Β: "B", Ε: "E", Ζ: "Z", Η: "H", Ι: "I", Κ: "K", Μ: "M", Ν: "N", Ο: "O", Ρ: "P", Τ: "T", Υ: "Y", Χ: "X",
};

export function normalizeCaption(text) {
  return (text || "")
    .normalize("NFKC")
    .replace(/[\u0370-\u03ff\u0400-\u04ff\u0500-\u052f\u13a0-\u13ff\u0250-\u02af]/g, (c) => LOOKALIKES[c] ?? c)
    .replace(/[\u2018\u2019\u02bc]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

const BAIT = [
  /\b(?:vote|react|respond|choose)\s+(?:with|using|by (?:liking|reacting))\s*(?:a |an )?(?:like\b|heart\b|love\b|wow\b|emoji\b|[❤👍😮😂😢😡])/iu,
  /(?:[❤👍😮😂😢😡]\uFE0F?|\b(?:like|love|heart|wow))\s+for\s+.{1,60}(?:[❤👍😮😂😢😡]\uFE0F?|\b(?:like|love|heart|wow))\s+for\b/iu,
  /\b(?:drop|type|comment|reply with)\s+(?:just |only )?(?:a |one |your |the )?(?:letter|emoji|reaction)\b(?!\s+to\b)/i,
  /\b(?:type|say|comment|drop|write|put)\s+(?:a\s+|an\s+|the\s+word\s+)?["']?(?:yes|amen|yes!|\d+|a heart|❤|💯)/i,
  /\b(?:hit|smash|give)\s+(?:a|the|that)?\s*(?:big\s+)?(?:yes|like|❤)/i,
  /\bbig\s+yes\s+if\b/i,
  /\b(?:say|type)\s+yes\s+if\b/i,
  /\bcan we (?:get|reach)\s+[\d,.]+\s*k?\s*(?:comments|likes|shares|reactions|yes)/i,
  /\b[\d,.]+\s*k?\s+(?:comments|likes|shares)\s+(?:saying|for)\b/i,
  /\b(?:share|like|comment)\s+if\b/i,
  /\btag\s+(?:a|your|someone|a friend|3|three)\b/i,
  /\b(?:scroll\s+(?:past|by)|ignore\s+(?:this|if))\b/i,
  /\bonly\s+(?:real|true)\s+fans\b/i,
  /\b(?:let'?s\s+(?:make it happen|see how many))\b/i,
  /@(?:followers|highlight|everyone)\b/i,
  /\b(?:hit\s+like\s*&\s*comment|like\s*&\s*share)\b/i,
];

export function engagementBait(caption) {
  const text = normalizeCaption(caption);
  return BAIT.some((pattern) => pattern.test(text));
}


export const forcedChoice = /\b(?:pick|choose|select|type|comment|drop|reply with|post)\s+(?:(?:just|only|the|your|a|one|single)\s+){0,3}(?:letters?|numbers?|digits?)\b(?!\s+to\b)|\b(?:type|comment|drop|reply with|write)\s+["']?[a-i](?:["']?(?:\s+or\s+["']?[a-i]["']?)?)(?=\s*[.!?,…]|$)|\b(?:we will|we'll)\s+feature\b/i;
