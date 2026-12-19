/** Only allow fixed labels out of the collector. Never retain names or free text. */
const signals: [string, RegExp][] = [
  ["Hỏi nguồn hoặc link", /\b(link|source|where can i|nguồn)\b/i],
  ["Muốn xem thêm", /\b(more|full story|part two|xem thêm)\b/i],
  ["Chia sẻ kỷ niệm", /remember|memories|grew up|kỷ niệm/i],
  ["Phản biện", /disagree|not true|incorrect|không đúng/i],
  ["Đồng tình", /agree|love this|absolutely|đồng ý/i],
  ["Đặt câu hỏi", /\?/],
];
export function commentSignals(raw: unknown[]) {
  return raw.slice(0, 5).flatMap((value) => {
    if (typeof value !== "string") return [];
    const match = signals.find(([label, re]) => label === value || re.test(value.replace(/https?:\/\/\S+/gi, "")));
    return match ? [match[0]] : [];
  });
}
