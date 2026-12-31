// A shared editorial brief for the clipboard and the in-app planner.
// No hard-coded Page names, age assumptions or word targets.
export function readerDirection(lens: string) {
  const angle = lens === "film"
    ? "Let a viewer rediscover a familiar scene through a look, prop or choice they can spot on a rewatch. A dry observation can be enough."
    : lens === "relationships"
      ? "Let a public exchange, habit or small act reveal the bond. Leave room for affection or humor without inventing motives or idealizing a couple."
      : ["music","country","metal","blues"].includes(lens)
        ? "Give listeners something to notice on the next listen, or a specific circumstance that changed the performance."
        : ["nfl","college","sports","baseball","soccer","basketball"].includes(lens)
          ? "Show the play, decision or matchup a fan might see differently. Distinguish analysis from results."
          : ["news","politics"].includes(lens)
            ? "Lead with the confirmed change and who it affects. Keep attribution and uncertainty clear. Let consequences invite discussion."
            : "Start where the reader encounters the subject. Show a detail they can recognize, use or see differently.";
  return [
    "Choose a story before choosing a format. Give a scrolling reader something worth noticing immediately and a satisfying reason to keep reading. Write as someone who knows this subject and enjoys sharing it. No invented personal memories, fake quotes, press-release introductions or forced punchlines.",
    angle,
    "Compare two possible treatments privately. Keep the one with a clearer scene, useful insight or more revealing contrast for this audience. A brief observation can beat a long account. Let readers respond without being asked. For grief or sensitive news, never turn the subject into a game.",
    "Build returning readers even on no-link days. Finish the thought on Facebook. For eligible articles choose a question that merits deeper reading. Judge traffic by measured clicks per reach and sessions when available. Do not treat comments, age or nostalgia as proof of clicks.",
  ].join("\n");
}
