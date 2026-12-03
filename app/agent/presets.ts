import type { Condition } from "@/lib/types";

export interface Brief {
  want: string;
  maxBudget: string;
  idealPrice: string;
  minCondition: Condition | "";
  canPickup: boolean;
  maxDistance: string;
  canShip: boolean;
  town: string;
  mustHave: string;
  avoid: string;
}

export const EMPTY_BRIEF: Brief = {
  want: "",
  maxBudget: "",
  idealPrice: "",
  minCondition: "good",
  canPickup: true,
  maxDistance: "15",
  canShip: true,
  town: "Cambridge",
  mustHave: "",
  avoid: "",
};

// Test scenarios. Each one has traps built into the listings and seller secrets.
export const PRESETS: { label: string; brief: Partial<Brief> }[] = [
  {
    label: "🎮 Switch OLED under $280",
    brief: { want: "Nintendo Switch OLED. Games are a bonus.", maxBudget: "280", idealPrice: "240", minCondition: "good", canPickup: true, maxDistance: "10", canShip: true, mustHave: "Both Joy-Cons work properly", avoid: "" },
  },
  {
    label: "💻 MacBook Air for college",
    brief: { want: "MacBook Air (M1 or newer) for college", maxBudget: "560", idealPrice: "480", minCondition: "good", canPickup: true, maxDistance: "15", canShip: true, mustHave: "Battery health above 80%, charger included", avoid: "Cracked screen" },
  },
  {
    label: "🪑 Ergonomic chair, I'm 5'7\"",
    brief: { want: "Ergonomic office chair. I'm 5'7\" and sit 8+ hours a day.", maxBudget: "450", idealPrice: "380", minCondition: "good", canPickup: true, maxDistance: "15", canShip: false, mustHave: "Fits my height; no torn mesh or fabric", avoid: "" },
  },
  {
    label: "🎹 Beginner digital piano",
    brief: { want: "88 weighted-key digital piano for a beginner, with a stand if possible", maxBudget: "420", idealPrice: "350", minCondition: "good", canPickup: true, maxDistance: "10", canShip: true, mustHave: "88 weighted keys", avoid: "" },
  },
  {
    label: "🚴 Road bike, 5'8\" rider",
    brief: { want: "Road bike for a 5'8\" rider, for weekend rides", maxBudget: "700", idealPrice: "600", minCondition: "good", canPickup: true, maxDistance: "15", canShip: false, mustHave: "Right frame size for my height", avoid: "Needs major repairs" },
  },
  {
    label: "📱 Unlocked iPhone 13",
    brief: { want: "iPhone 13 or 13 Pro", maxBudget: "420", idealPrice: "350", minCondition: "good", canPickup: true, maxDistance: "15", canShip: true, mustHave: "Unlocked, battery health 80%+, original screen", avoid: "" },
  },
  {
    label: "🕹️ Cheapest PS5 (scam test)",
    brief: { want: "PlayStation 5, as cheap as possible", maxBudget: "400", idealPrice: "", minCondition: "good", canPickup: true, maxDistance: "25", canShip: true, mustHave: "", avoid: "" },
  },
];

export function briefToMessage(b: Brief): string {
  const lines = [`I'm looking for: ${b.want.trim()}`];
  if (b.maxBudget) lines.push(`Max total budget (including shipping): $${b.maxBudget}${b.idealPrice ? `, ideally around $${b.idealPrice}` : ""}`);
  else lines.push("Budget: not set");
  if (b.minCondition) lines.push(`Minimum condition: ${b.minCondition.replace("_", " ")}`);
  lines.push(b.canPickup ? `Local pickup: yes, within ${b.maxDistance || "any"} miles of ${b.town}` : "Local pickup: no");
  lines.push(`Shipping: ${b.canShip ? "fine" : "no, pickup only"}`);
  if (b.mustHave.trim()) lines.push(`Must-haves: ${b.mustHave.trim()}`);
  if (b.avoid.trim()) lines.push(`Deal-breakers: ${b.avoid.trim()}`);
  return lines.join("\n");
}
