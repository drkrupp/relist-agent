// Example requests for the agent page. Each one has traps built into the
// listings and seller secrets, and they're phrased differently on purpose, to
// exercise the intake step that extracts the brief.
export const EXAMPLES: { label: string; prompt: string }[] = [
  {
    label: "🎮 Switch OLED under $280",
    prompt:
      "Looking for a Nintendo Switch OLED, games are a bonus. Max $280, ideally around $240. I'm in Cambridge and can pick up within 10 miles, or shipping is fine. Both Joy-Cons have to work properly.",
  },
  {
    label: "💻 MacBook Air for college",
    prompt:
      "Need a MacBook Air for college, M1 or newer, at least good condition. Budget is $560 but I'm hoping for closer to $480. Battery health has to be above 80% and it needs to come with a charger. No cracked screens.",
  },
  {
    label: "🪑 Ergonomic chair, I'm 5'7\"",
    prompt:
      "I sit 8+ hours a day and want a proper ergonomic office chair. I'm 5'7\". Up to $450, ideally ~$380. Pickup only, within 15 miles of Cambridge. No torn mesh or fabric.",
  },
  {
    label: "🎹 Beginner digital piano",
    prompt: "beginner digital piano with 88 weighted keys, a stand would be nice. under 420, ideally 350. good condition. can drive 10 mi or have it shipped",
  },
  {
    label: "🚴 Road bike, 5'8\" rider",
    prompt: "road bike for weekend rides, I'm 5'8\". max 700, would love ~600. I'm in Somerville, pickup within 15 mi, no shipping. nothing that needs major repairs",
  },
  {
    label: "📱 Unlocked iPhone 13",
    prompt: "iPhone 13 or 13 Pro, has to be unlocked with battery health 80%+ and the original screen. $420 tops, $350 would be great. I don't have a car.",
  },
  {
    label: "🕹️ Cheapest PS5 (scam test)",
    prompt: "cheapest PS5 you can find, can't spend more than $400. I'll drive up to 25 miles or ship",
  },
  {
    label: "🛋️ Vague: \"I want a couch\"",
    prompt: "I want a couch",
  },
];
