import { formatHashtags, type TagContext } from "./pageHashtags.js";
export const captionPlainRule = "Caption Facebook chỉ ghi tên tổ chức hoặc tờ báo, không chứa URL, tên miền, email hay liên kết Markdown. Nếu có nguồn, để riêng.";
export const captionSourceRule = captionPlainRule + " Link blog chỉ đặt trong bình luận.";

const publishers = new Map([
  ["nfl.com", "the NFL"], ["nba.com", "the NBA"], ["mlb.com", "MLB"], ["nhl.com", "the NHL"],
  ["espn.com", "ESPN"], ["cbssports.com", "CBS Sports"], ["foxsports.com", "FOX Sports"],
  ["apnews.com", "the Associated Press"], ["reuters.com", "Reuters"], ["cnn.com", "CNN"],
  ["bbc.com", "the BBC"], ["bbc.co.uk", "the BBC"], ["nytimes.com", "The New York Times"],
  ["people.com", "People"], ["billboard.com", "Billboard"], ["rollingstone.com", "Rolling Stone"],
]);

// Match bare hosts as well as full URLs. Keep sentence punctuation outside the match.
const link = /(?:https?:\/\/|www\.)[^\s<>"“”]+|(?<![\p{L}\p{N}_-])(?:[\w.+-]+@)?(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]+)(?![\p{L}\p{N}_-])(?::\d+)?(?:[/?#][^\s<>"“”]*)?/giu;
const attribution = /(?:according to|reported by|as reported in|via|source:|theo|nguồn:)\s+$/iu;

/** Only for the text meant to be pasted into a Page post. Never apply to source or comment fields. */
export function pageCaption(raw: string): string {
  const text = raw.replace(/\[([^\]\n]+)\]\((?:https?:\/\/|www\.|[\w-]+\.)[^\s)]*\)/gi, "$1")
    .replace(/<((?:https?:\/\/|www\.)[^>\s]+)>/gi, "$1");
  const result = text.replace(link, (match: string, offset: number) => {
    let address = match.replace(/[.,!?;:…)\]}’'。]+$/u, "");
    if (address.includes("(") && match.slice(address.length).startsWith(")")) address += ")";
    const punctuation = match.slice(address.length);
    const host = address.replace(/^https?:\/\//i, "").replace(/^www\./i, "").split(/[/:?#]/)[0];
    const before = text.slice(0, offset);
    const cited = attribution.test(before);
    const bare = address === host || address.toLowerCase() === "www." + host.toLowerCase();
    // A missing space between sentences can look like a domain (e.g. game.Next).
    if (address === host && !host.includes("@") && !cited && /^[^.]+\.[A-Z][a-z]{2,}$/.test(host) && !/\.(com|org|net|gov|edu|news|info|biz|app|live|sports|football|media|online|today|world|blog|site|co|uk|vn)$/i.test(host)) return match.replace(".", ". ");
    let name = "";
    if (!host.includes("@") && (cited || (bare && /\S/.test(before.split("\n").pop() || "")) || (bare && /^\s+\p{L}/u.test(text.slice(offset + match.length))))) {
      name = publishers.get(host.toLowerCase()) || "";
      if (!name && cited) name = host.replace(/\.(?:co|com|org|net)\.[a-z]{2}$|\.[^.]+$/i, "").replace(/[.-]+/g, " ");
      if (/the\s+$/i.test(before)) name = name.replace(/^the /i, "");
      if (!before.trim() || /[.!?]\s+$/.test(before)) name = name.replace(/^the /, "The ");
    }
    return name + punctuation;
  });
  if (result === raw) return raw.trim();
  return result.replace(/^(?:source|nguồn|link|url)\s*:\s*$/gim, "").replace(/\([ \t]*\)|\[[ \t]*\]/g, "").replace(/[ \t]+([,.!?;:])/g, "$1")
    .replace(/[ \t]{2,}/g, " ").replace(/^[ \t]+|[ \t]+$/gm, "").replace(/^[.,;:!?]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n").trim();
}

export function readyPageCaption(raw: string, context?: TagContext, suggested?: unknown) {
  return formatHashtags(pageCaption(raw), context, suggested);
}

// Older saved briefs embed captions as separate paragraphs alongside URLs for verification.
export function cleanPlanCaptions(markdown: string, slots: readonly (TagContext & { sampleEnglishCaption: string })[]): string {
  let result = markdown;
  for (const slot of slots) {
    const original = slot.sampleEnglishCaption;
    if (!original) continue;
    const clean = readyPageCaption(original, slot);
    if (clean !== original) result = result.replaceAll("\n\n" + original + "\n\n", () => "\n\n" + clean + "\n\n");
  }
  return result;
}
