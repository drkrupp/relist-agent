import type { FamilyDef } from "../schema";

// Two fully worked examples. Every other catalog file follows this shape.

export const EXAMPLE: FamilyDef[] = [
  {
    key: "switch-oled",
    name: "Nintendo Switch OLED",
    brand: "Nintendo",
    category: "gaming",
    emoji: "🎮",
    kind: "game console",
    aliases: ["switch oled", "nintendo switch", "switch"],
    retail: 350,
    used: { like_new: 0.8, good: 0.7, fair: 0.57 },
    forParts: 0.25,
    axes: [
      {
        name: "Color",
        inTitle: true,
        options: [
          { label: "White", mult: 1, weight: 3 },
          { label: "Neon Red/Blue", mult: 1, weight: 2 },
          { label: "Zelda Edition", mult: 1.12, weight: 0.5 },
        ],
      },
    ],
    baseSpecs: { Screen: "7\" OLED", Storage: "64GB" },
    extras: [
      { name: "original box", value: 10, prob: 0.4 },
      { name: "carrying case", value: 10, prob: 0.45 },
      { name: "Mario Kart 8 Deluxe cartridge", value: 35, prob: 0.3 },
      { name: "Zelda: Tears of the Kingdom cartridge", value: 40, prob: 0.2 },
      { name: "Pro Controller", value: 45, prob: 0.15 },
    ],
    defects: [
      { id: "joycon-drift", fact: "The left Joy-Con has started to drift slightly.", impact: 0.08, conditions: ["like_new", "good", "fair"], ask: "joy-con drift", dealbreaker: "controller_fault" },
      { id: "dock-scuff", fact: "The dock has a scuff on the back corner.", impact: 0.01, conditions: ["like_new", "good"], ask: "cosmetic condition" },
      { id: "screen-scratch", fact: "There is a light scratch on the screen, only visible when the screen is off.", impact: 0.07, conditions: ["good", "fair"], ask: "screen condition" },
      { id: "no-charger", fact: "The original charger is missing; it charges fine with any USB-C PD charger.", impact: 0.05, conditions: ["good", "fair"], ask: "what's included" },
      { id: "kickstand-loose", fact: "The kickstand is a little loose.", impact: 0.03, conditions: ["good", "fair"] },
      { id: "digital-games", fact: "Some of the games are digital downloads tied to the seller's account and do not transfer.", impact: 0.05, conditions: ["like_new", "good"], ask: "physical or digital games", dealbreaker: "misleading_bundle" },
    ],
    sellingPoints: ["barely used", "screen is perfect", "always had a screen protector", "works great on the TV and handheld", "great for kids"],
    shipClass: "small",
    weight: 9,
  },
  {
    key: "macbook-air-m1",
    name: "MacBook Air M1",
    brand: "Apple",
    category: "computers",
    emoji: "💻",
    kind: "laptop",
    aliases: ["macbook air", "macbook", "mac laptop", "m1 air"],
    retail: 999,
    used: { like_new: 0.56, good: 0.48, fair: 0.4 },
    forParts: 0.15,
    axes: [
      {
        name: "Memory/Storage",
        inTitle: true,
        options: [
          { label: "8GB/256GB", mult: 1, weight: 4 },
          { label: "8GB/512GB", mult: 1.12, weight: 1.5 },
          { label: "16GB/512GB", mult: 1.28, weight: 1 },
        ],
      },
      {
        name: "Color",
        options: [
          { label: "Space Gray", mult: 1, weight: 2 },
          { label: "Silver", mult: 1, weight: 1.5 },
          { label: "Gold", mult: 1, weight: 1 },
        ],
      },
    ],
    baseSpecs: { Chip: "Apple M1", Screen: "13.3\" Retina", Year: "2020" },
    extras: [
      { name: "original charger", value: 25, prob: 0.8 },
      { name: "original box", value: 10, prob: 0.35 },
      { name: "laptop sleeve", value: 10, prob: 0.25 },
    ],
    defects: [
      { id: "battery-low", fact: "Battery health is {76-84}% ({500-800} cycles).", impact: 0.08, conditions: ["good", "fair"], ask: "battery health", dealbreaker: "battery_worn" },
      { id: "battery-ok", fact: "Battery health is {86-93}%.", impact: 0.02, conditions: ["like_new", "good"], ask: "battery health" },
      { id: "dent", fact: "Small dent on the bottom-left corner of the lid.", impact: 0.04, conditions: ["good", "fair"], ask: "dents or damage" },
      { id: "third-party-charger", fact: "The charger is a third-party 30W USB-C, not Apple's.", impact: 0.03, conditions: ["like_new", "good", "fair"], ask: "what charger is included" },
      { id: "screen-coating", fact: "The screen has some wear on the anti-reflective coating.", impact: 0.07, conditions: ["fair"], ask: "screen condition" },
      { id: "key-shine", fact: "A few keys have shine from use.", impact: 0.01, conditions: ["good", "fair"] },
      { id: "mdm", fact: "It was a work laptop and is still enrolled in the old company's device management.", impact: 0.3, conditions: ["good"], ask: "activation lock or MDM", dealbreaker: "locked" },
    ],
    sellingPoints: ["freshly reset to factory settings", "great for school", "silent, no fan", "battery lasts all day", "kept in a sleeve"],
    shipClass: "small",
    weight: 8,
  },
];
