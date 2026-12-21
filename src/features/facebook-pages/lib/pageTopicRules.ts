export function topicIdentityRule(topic: string) {
  if (["nfl", "soccer", "basketball", "baseball", "sports"].includes(topic)) {
    return "Page identity rule: every post must center a named team, player, coach, match, competition or verified tactical situation. Generic sports motivation is supporting context only. Do not write a sports post without a concrete subject.";
  }
  if (["music", "country"].includes(topic)) {
    return "Page identity rule: every post must center a named singer, band, song, album, recording session or documented performance. Radio, cassette and listener memory are supporting context only. Do not write a generic music-memory post without a concrete artist or song.";
  }
  if (["film", "celebrity", "entertainment"].includes(topic)) {
    return "Page identity rule: every post must center a named public figure, role, show, film, career milestone or documented public event. Generic emotion is supporting context only. Do not write an entertainment post without a concrete subject.";
  }
  if (["politics", "news"].includes(topic)) {
    return "Page identity rule: every post must center a named person, agency, policy, decision or dated public event. Separate fact, interpretation and hypothesis. Do not write a current-affairs post without a concrete subject and date.";
  }
  return "Page identity rule: every post must state a concrete subject connected to this Page before adding a general audience angle.";
}

export const photorealisticImageRule =
  "Image realism rule: every image, including AI_GENERATED scenes, must look like a photograph captured by a real camera. Use natural optics, believable perspective, physically consistent light and shadows, lifelike skin and fabric texture, authentic grain and a plausible lens depth of field. Preserve the named subject's identity and age. Never use illustration, painting, cartoon, CGI, plastic skin, synthetic facial details, duplicate people, distorted hands, invented logos or unreadable text. AI generation labels belong in metadata, never in public copy.";
