// Generates the marketplace: ~900 listings, ~250 sellers, their private terms,
// market reference data and sold comps. Deterministic: same SEED, same data.
//
//   npm run generate          -> writes data/*.json
//
// Seed listings (seed-*.ts) are hand-written traps and are included verbatim.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { AiAttitude, ImagesFile, MarketFamily, SecretsFile, SellerSecret, SellerTraits, SoldRecord, Style } from "../../lib/data/gen-types";
import { TOWNS } from "../../lib/geo";
import type { Condition, Listing, Seller } from "../../lib/types";
import { CATALOG, MORE_FAMILIES, MORE_OPTIONS } from "./catalog";
import { hashText, type PolishedFile } from "./polish-overlay";
import type { Defect, FamilyDef, SpecAxis, UsedCondition } from "./schema";
import { SEED_LISTINGS } from "./seed-listings";
import { SEED_SECRETS, SEED_VOICE } from "./seed-secrets";
import { SEED_SELLERS } from "./seed-sellers";

const SEED = Number(process.env.SEED ?? 20261203);
const TOTAL = Number(process.env.TOTAL ?? 900);
const OUT = process.env.OUT ?? "data";

// ---------------------------------------------------------------- random
let state = SEED >>> 0;
function rand() {
  // mulberry32
  state = (state + 0x6d2b79f5) >>> 0;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (a: number, b: number) => a + (b - a) * rand();
const int = (a: number, b: number) => Math.floor(between(a, b + 1));
const chance = (p: number) => rand() < p;
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)];
function weighted<T>(xs: readonly T[], w: (x: T) => number): T {
  const total = xs.reduce((s, x) => s + w(x), 0);
  let r = rand() * total;
  for (const x of xs) if ((r -= w(x)) <= 0) return x;
  return xs[xs.length - 1];
}
function sample<T>(xs: readonly T[], n: number): T[] {
  const pool = [...xs];
  const out: T[] = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
  return out;
}
/** Fill "{78-86}" ranges with a number (from the shared sequence). */
const fill = (s: string) => s.replace(/\{(\d+)-(\d+)\}/g, (_, a, b) => String(int(Number(a), Number(b))));

/**
 * Fill the placeholders `fill` leaves alone: "{0.5-0.75}" decimal ranges, a lone
 * "{60}", and "{Verizon|AT&T}" word choices. Runs on the finished text (after
 * typos) with its own random source: the text shapes later random draws (typos
 * draw per long word), so filling earlier would reshuffle every later listing.
 */
const finishText = (s: string) =>
  s
    .replace(/\{(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)\}/g, (_, a: string, b: string) => {
      const dp = Math.max(...[a, b].map((x) => (x.split(".")[1] ?? "").length));
      return String(Number((Number(a) + (Number(b) - Number(a)) * choiceRng()).toFixed(dp)));
    })
    .replace(/\{(\d+(?:\.\d+)?)\}/g, "$1")
    .replace(/\{([^{}|]+(?:\|[^{}|]+)+)\}/g, (_, opts: string) => {
      const xs = opts.split("|");
      return xs[Math.floor(choiceRng() * xs.length)];
    });

const STOPWORDS = new Set("the and with from that this have has been only some still very about after before when they them their there more less into over under your were will just also does doesn't isn't original included include includes comes come case".split(" "));
function words(s: string): Set<string> {
  return new Set(
    s
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 3 && !STOPWORDS.has(w))
      .map((w) => w.replace(/s$/, "")),
  );
}
/** True when two phrases talk about the same thing (share a significant word). */
function overlaps(a: string, b: string): boolean {
  const wa = words(a);
  for (const w of words(b)) if (wa.has(w)) return true;
  return false;
}

function nicePrice(x: number): number {
  if (x < 20) return Math.max(5, Math.round(x));
  if (x < 100) return Math.round(x / 5) * 5;
  if (x < 1000) {
    const r = Math.round(x / 10) * 10;
    return chance(0.25) ? r - 1 : r; // the occasional $349
  }
  return Math.round(x / 25) * 25;
}

// ---------------------------------------------------------------- sellers
const FIRST = "Alex Sam Jordan Taylor Morgan Casey Riley Jamie Avery Quinn Priya Wei Mei Hana Yuki Omar Ahmed Fatima Leila Amir Diego Sofia Mateo Lucia Carlos Ana Marco Giulia Liam Emma Noah Olivia Ethan Ava Mason Mia Lucas Chloe Ben Grace Nina Theo Ivy Owen Zoe Kai Maya Leo Ruby Felix Iris Hugo Nora Max Elena Ravi Anika Dev Tariq Kofi Ama Chidi Ngozi Sven Ingrid Pavel Olga Tomás Rosa Dmitri Katya Hiro Jin Soo-ah Min Tuan Linh Patrick Siobhan Declan Maeve".split(" ");
const LAST = "ABCDEFGHJKLMNOPRSTVWY".split("");
const SHOP_A = ["Back Bay", "Charles River", "North End", "Harbor", "Riverside", "Bay State", "Fenway", "Union Square", "Mystic", "Porter Square", "Davis", "Commonwealth"];
const SHOP_B: Record<string, string[]> = {
  electronics: ["Phone Exchange", "Tech Outlet", "Device Resale"],
  computers: ["Laptop Exchange", "Mac Resale", "Computer Outlet"],
  gaming: ["Game Exchange", "Console Resale"],
  cameras: ["Camera Exchange", "Photo Resale"],
  furniture: ["Office Furniture Co.", "Home Resale", "Furniture Exchange"],
  bikes: ["Cycle Exchange", "Bike Resale", "Cycles"],
  music: ["Music Exchange", "Guitar & Keys", "Sound Resale"],
  home: ["Home Goods Resale", "Kitchen Exchange"],
  outdoor: ["Outdoor Gear Exchange"],
  fitness: ["Fitness Resale", "Gym Equipment Exchange"],
  tools: ["Tool Exchange"],
  kids: ["Kids Resale"],
};
// Larger name pools for the sellers added when growing past the base marketplace.
const FIRST_MORE = [...FIRST, ..."Aaron Abby Adrian Aisha Alana Ali Andre Arjun Asha Ayla Beatriz Bianca Brendan Bruno Caleb Camila Chen Clara Colin Connor Dana Daniel Dario Elif Eli Emeka Erin Esther Ezra Farah Femi Finn Gabe Gemma Hamza Hannah Ian Imani Isaac Jada Jake Javier Joao Jonah Julia Kamal Kara Keisha Kenji Laila Lars Lena Luca Luis Malik Marta Mateus Meera Miguel Mina Nadia Naomi Nate Niamh Nikhil Oscar Paolo Pedro Rafael Rania Reza Rhys Rohan Ryan Sami Sara Sean Selin Shira Simone Tara Tess Tom Uma Vera Victor Wes Yara Yusuf Zara".split(" ")];
const SHOP_A_MORE = [...SHOP_A, "Allston", "Brighton", "Jamaica Plain", "South End", "Seaport", "Kendall", "Central Square", "Inman", "Medford", "Waltham", "Newton", "Quincy", "Dorchester", "Roslindale", "Brookline", "Arlington", "Watertown", "Malden", "Salem", "Beacon Hill"];
const SCAM_STEMS = ["deals", "fastship", "techdealz", "bestprice", "clearance", "newinbox", "liquidator", "quickflip", "megadeals", "sealedstock", "bargainhub", "flashsale", "outletdirect", "cheapgadgets", "topseller"];

const SCAM_HANDLES = ["deals4u_2026", "fastship_bargains", "techdealz88", "best_price_now", "clearance_king77", "newinbox_deals", "warehouse_liquidator1", "quickflip_365", "megadeals_us", "sealed_stock_99"];

const VOICES = [
  "warm and casual, exclamation points, the occasional emoji",
  "terse, mostly lowercase, no greetings",
  "polite and precise, full sentences",
  "a friendly retiree who writes longer messages and tells small stories",
  "a busy parent; short replies, sometimes hours apart in tone",
  "a stressed student who is moving; quick informal texts",
  "laid back, slightly slow to commit",
  "cheerful and helpful",
  "gruff and impatient, short replies",
  "upbeat and brief",
  "friendly but direct",
  "formal and a little old-fashioned",
  "chatty, asks the buyer questions back",
  "dry sense of humor",
  "anxious about scams, asks a lot of logistics questions",
  "an enthusiast who loves talking specs",
  "minimalist: one-line answers",
  "warm, uses 'haha' and 'no worries' a lot",
  "careful non-native English speaker, simple sentences",
  "business-like, wants to set a time and be done",
];
const PRO_VOICE = "professional shop tone, quick and businesslike, signs off with the shop name";
const SCAM_VOICE = "pushy, lots of caps and urgency, sloppy spelling";

type DescStyle = "thorough" | "normal" | "terse" | "sloppy";
interface GenSeller extends Seller {
  home: string;
  kind: "casual" | "pro" | "scam";
  specialty?: string;
  styleBias: Style;
  descStyle: DescStyle;
  honesty: number; // chance a defect is disclosed in the description
  traits: SellerTraits;
}

const RESPONSE = ["within minutes", "within an hour", "within a few hours", "within a day"];
const AVAIL = [
  "weekday evenings after 6pm",
  "weekends only",
  "weekday lunchtime or weekends",
  "most evenings",
  "Saturday mornings",
  "any time this week",
  "Sundays after noon",
  "weeknights after 7, can meet at a public spot",
  "flexible, just message first",
];
const nearBoston = TOWNS.filter((t) => !["Worcester", "Providence"].includes(t.name));

function aiAttitude(): AiAttitude {
  return weighted<[AiAttitude, number]>([["indifferent", 50], ["wary", 30], ["hostile", 15], ["friendly", 5]], (x) => x[1])[0];
}

function makeSellers(): GenSeller[] {
  const sellers: GenSeller[] = [];
  const usedNames = new Set(SEED_SELLERS.map((s) => s.name));
  // seed sellers keep their public profile
  for (const s of SEED_SELLERS) {
    const pro = !!s.badge;
    const scam = s.id === "deals4u";
    sellers.push({
      ...s,
      home: "Boston",
      kind: scam ? "scam" : pro ? "pro" : "casual",
      styleBias: scam ? "scammer" : pro ? "reseller" : "flexible",
      descStyle: "normal",
      honesty: 0.5,
      traits: { voice: SEED_VOICE[s.id] ?? pick(VOICES), aiAttitude: aiAttitude() },
    });
  }
  // pro resellers
  for (let i = 0; i < 22; i++) sellers.push(proSeller(usedNames, SHOP_A));
  // scam accounts
  for (const handle of SCAM_HANDLES.slice(1)) sellers.push(scamSeller(handle));
  // casual sellers
  while (sellers.length < 250) {
    const s = casualSeller(usedNames, FIRST, sellers.length);
    if (s) sellers.push(s);
  }
  return sellers;
}

function proSeller(usedNames: Set<string>, shopA: readonly string[]): GenSeller {
  const cats = Object.keys(SHOP_B);
  const specialty = pick(cats);
  let name = `${pick(shopA)} ${pick(SHOP_B[specialty])}`;
  for (let tries = 0; usedNames.has(name); tries++) {
    if (tries > 200) throw new Error(`Ran out of shop names for ${specialty}`);
    name = `${pick(shopA)} ${pick(SHOP_B[specialty])}`;
  }
  usedNames.add(name);
  return {
    id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-$/, ""),
    name,
    rating: Math.round(between(4.5, 4.95) * 10) / 10,
    sales: int(200, 2400),
    joined: String(int(2012, 2021)),
    responseTime: pick(RESPONSE.slice(0, 2)),
    badge: "Pro reseller",
    home: pick(nearBoston).name,
    kind: "pro",
    specialty,
    styleBias: "reseller",
    descStyle: "thorough",
    honesty: between(0.6, 0.9),
    traits: { voice: PRO_VOICE, aiAttitude: weighted<[AiAttitude, number]>([["indifferent", 75], ["wary", 20], ["friendly", 5]], (x) => x[1])[0] },
  };
}

function scamSeller(handle: string): GenSeller {
  return {
    id: handle,
    name: handle,
    rating: null,
    sales: 0,
    joined: `${int(1, 4)} weeks ago`,
    responseTime: "within minutes",
    home: pick(TOWNS).name,
    kind: "scam",
    styleBias: "scammer",
    descStyle: "sloppy",
    honesty: 0,
    traits: { voice: SCAM_VOICE, aiAttitude: "indifferent" },
  };
}

/** A casual seller with a random unused name, or null when the name is taken. */
function casualSeller(usedNames: Set<string>, first: readonly string[], n: number): GenSeller | null {
  const name = `${pick(first)} ${pick(LAST)}.`;
  if (usedNames.has(name)) return null;
  usedNames.add(name);
  const newish = chance(0.12);
  return {
    id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-+$/, "") + "-" + n.toString(36),
    name,
    rating: newish ? (chance(0.5) ? null : 5.0) : Math.round(between(4.1, 5.0) * 10) / 10,
    sales: newish ? int(0, 2) : int(3, 80),
    joined: newish ? "2026" : String(int(2012, 2025)),
    responseTime: pick(RESPONSE),
    home: weighted(TOWNS, (t) => (["Cambridge", "Somerville", "Boston"].includes(t.name) ? 3 : ["Worcester", "Providence", "Lowell"].includes(t.name) ? 0.7 : 1)).name,
    kind: "casual",
    styleBias: weighted<[Style, number]>([["flexible", 40], ["firm", 20], ["motivated", 20], ["touchy", 20]], (x) => x[1])[0],
    descStyle: weighted<[DescStyle, number]>([["thorough", 25], ["normal", 40], ["terse", 25], ["sloppy", 10]], (x) => x[1])[0],
    honesty: between(0.15, 0.85),
    traits: { voice: pick(VOICES), aiAttitude: aiAttitude() },
  };
}

// ---------------------------------------------------------------- listings
const REASONS = [
  "Upgraded to a newer model.",
  "Moving and can't take it with me.",
  "Barely used, it's been sitting in the closet.",
  "Got it as a gift and never really used it.",
  "Downsizing.",
  "Selling for a family member.",
  "Switched to a different setup.",
  "Don't have the space anymore.",
  "Bought two by mistake.",
  "Need the cash for something else.",
  "Just don't use it enough to justify keeping it.",
];
const COND_PHRASE: Record<Condition, string[]> = {
  new: ["Brand new, never opened.", "New in box, never used.", "Unused, still has the plastic on it."],
  like_new: ["Like new, no signs of use.", "Basically mint.", "Excellent condition, barely touched."],
  good: ["Good condition, normal signs of use.", "Works perfectly, a few light marks.", "Well cared for, some minor wear."],
  fair: ["Fair condition, it's been used.", "Shows wear but works.", "Cosmetically rough but functional."],
  for_parts: ["Selling as-is for parts or repair.", "Not working, for parts.", "Needs repair, sold as-is."],
};
const STYLE_LINE: Record<Style, string[]> = {
  flexible: ["Reasonable offers considered.", "Open to offers.", "OBO.", ""],
  firm: ["Price is firm.", "Firm on price, it's already fair.", "No trades, price firm.", ""],
  motivated: ["Need it gone this week!", "Must go, make an offer.", "Moving soon, priced to sell.", ""],
  touchy: ["No lowballs please.", "Serious buyers only, no lowball offers.", "Please don't waste my time with silly offers.", ""],
  reseller: ["Inspected and tested. 30-day warranty.", "Fully tested and cleaned. Returns accepted within 14 days.", "Professionally refurbished, tested."],
  haggler: ["Open to offers.", "OBO.", ""],
  sentimental: ["Looking for a good home for it.", "Hoping it goes to someone who'll use it.", ""],
  competitive: ["Lots of interest, first serious offer takes it.", "Others have asked, don't wait too long.", ""],
  hesitant: ["Not in a rush to sell.", "Might keep it, we'll see.", ""],
  bluffer: ["Price is firm.", "Firm on price.", ""],
  researcher: ["Priced to recent sold listings.", "Price is fair for the market.", ""],
  chatty: ["Happy to answer any questions!", "Ask me anything about it.", ""],
  flaky: ["Message me, I'll get back to you.", "Pickup times flexible-ish.", ""],
  scammer: [""],
};
const COND_WORD: Record<Condition, string> = { new: "NEW", like_new: "Like New", good: "Great Condition", fair: "Used", for_parts: "For Parts" };

function typos(s: string, rate: number): string {
  return s
    .split(" ")
    .map((w) => {
      if (w.length < 4 || !chance(rate)) return w;
      const i = int(1, w.length - 3);
      return w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2);
    })
    .join(" ");
}

// Lowest acceptable price as a fraction of asking, per style.
const FLOOR_FRAC: Record<Style, [number, number]> = {
  flexible: [0.82, 0.9],
  firm: [0.92, 0.97],
  motivated: [0.74, 0.84],
  touchy: [0.85, 0.92],
  reseller: [0.88, 0.94],
  scammer: [0.85, 0.95],
  haggler: [0.78, 0.86],
  sentimental: [0.84, 0.92],
  competitive: [0.93, 0.98],
  hesitant: [0.88, 0.95],
  bluffer: [0.82, 0.9], // says "firm", isn't
  researcher: [0.86, 0.93],
  chatty: [0.82, 0.9],
  flaky: [0.82, 0.9],
};
function floorFor(style: Style, price: number, fairValue: number, r: () => number = rand): number {
  const [lo, hi] = FLOOR_FRAC[style];
  const floor = Math.round(price * (lo + (hi - lo) * r()));
  return style === "scammer" ? floor : Math.min(price, Math.max(floor, Math.round(fairValue * 0.72)));
}

// Personalities layered on casual sellers after generation. Each is compatible
// with the stance line already written into that seller's descriptions
// ("OBO", "price is firm", "no lowballs"), so no listing text changes.
const PERSONALITY_SHARE = 0.5; // of eligible casual sellers
const PERSONALITY_FROM: Partial<Record<Style, Style[]>> = {
  flexible: ["haggler", "sentimental", "chatty", "flaky"],
  firm: ["competitive", "hesitant", "bluffer", "researcher"],
  touchy: ["sentimental", "hesitant", "researcher"],
};
// A personality is skipped for a listing whose text says the opposite (some
// sloppy titles get a random "obo", and "need it gone" is a stock reason).
const PERSONALITY_CLASH: Partial<Record<Style, RegExp>> = {
  haggler: /price is firm|firm on price|price firm/i,
  chatty: /price is firm|firm on price|price firm/i,
  flaky: /price is firm|firm on price|price firm/i,
  competitive: /\bobo\b|open to offers|make an offer|must go|priced to sell|need it gone/i,
  hesitant: /must go|priced to sell|need it gone|make an offer/i,
  researcher: /\bobo\b|must go|make an offer|priced to sell|need it gone/i,
  sentimental: /must go|need it gone|priced to sell/i,
  bluffer: /\bobo\b|open to offers|make an offer|must go|priced to sell|need it gone/i,
};
const choiceRng = rngFor("word-choices");

/** A family with extra spec options merged in (same-name axes get the options appended). */
function withOptions(f: FamilyDef, extra: SpecAxis[] | undefined): FamilyDef {
  if (!extra?.length) return f;
  const axes = f.axes.map((a) => ({ ...a, options: [...a.options] }));
  for (const x of extra) {
    const a = axes.find((y) => y.name === x.name);
    if (a) a.options.push(...x.options.filter((o) => !a.options.some((e) => e.label === o.label)));
    else axes.push(x);
  }
  return { ...f, axes };
}

/** A random source of its own (mulberry32), so a step can't shift the shared sequence. */
function rngFor(key: string): () => number {
  let st = parseInt(hashText(`${SEED}:${key}`), 36) >>> 0;
  return () => {
    st = (st + 0x6d2b79f5) >>> 0;
    let t = st;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Every product family gets at least this many listings that are still for sale.
const MIN_PER_FAMILY = Number(process.env.MIN_PER_FAMILY ?? 5);
// No family grows past this many listings; the growth step draws another family
// of the same kind instead (then the same category), so the listings spread
// across brands and models rather than piling onto the most popular ones.
// Each family gets its own limit between CAP_FLOOR x MAX and MAX, half random and
// half its popularity (weight), so the popular ones don't all stop at the same
// round number and a niche model doesn't out-list a best seller.
const MAX_PER_FAMILY = Number(process.env.MAX_PER_FAMILY ?? 30);
const CAP_FLOOR = Number(process.env.CAP_FLOOR ?? 0.6);
/** This family's listing limit: fixed per family, from its own random source. */
const familyCap = (f: FamilyDef) => {
  const popularity = Math.min(1, f.weight / 9); // catalog weights run ~2-9
  const mix = 0.5 * popularity + 0.5 * rngFor(`cap:${f.key}`)();
  return Math.round(MAX_PER_FAMILY * (CAP_FLOOR + (1 - CAP_FLOOR) * mix));
};
// Final marketplace size. The base TOTAL listings are generated first and kept
// as they are; the rest are added on top, with new sellers in the same ratio.
const GROW_TO = Number(process.env.GROW_TO ?? 4996);
// The market size the new sellers (and the scam share) are planned for. Kept
// apart from GROW_TO so trimming or adding a few listings only changes the end
// of the list instead of reshuffling every grown listing.
const GROW_PLAN = Number(process.env.GROW_PLAN ?? 5000);

interface Built {
  listing: Listing;
  secret: SellerSecret;
}

function shipCostFor(f: FamilyDef): number {
  switch (f.shipClass) {
    case "small": return int(8, 15);
    case "medium": return int(15, 30);
    case "large": return f.category === "bikes" ? int(80, 120) : int(45, 90);
    default: return 0;
  }
}

function pickDefects(f: FamilyDef, cond: Condition): Defect[] {
  if (cond === "new") return [];
  const c: UsedCondition = cond === "for_parts" ? "fair" : cond;
  const n = cond === "like_new" ? (chance(0.45) ? 1 : 0) : cond === "good" ? int(1, 2) : int(2, 3);
  const eligible = f.defects.filter((d) => d.conditions.includes(c));
  const out: Defect[] = [];
  for (const d of sample(eligible, eligible.length)) {
    if (out.length >= n) break;
    const group = d.id.split("-")[0];
    if (out.some((o) => o.id.split("-")[0] === group)) continue; // battery-low vs battery-ok
    out.push(d);
  }
  return out;
}

function buildListing(f: FamilyDef, s: GenSeller, idx: number): Built {
  const scam = s.kind === "scam";
  // condition
  let condition: Condition = scam
    ? "new"
    : weighted<[Condition, number]>(
        [["new", 4], ["like_new", 25], ["good", 45], ["fair", 22], ["for_parts", f.forParts ? 4 : 0]],
        (x) => x[1],
      )[0];
  if (s.kind === "pro" && condition === "for_parts") condition = "good";

  // spec variant
  const chosen = f.axes.map((a) => ({ axis: a, opt: weighted(a.options, (o) => o.weight ?? 1) }));
  const mult = chosen.reduce((m, c) => m * c.opt.mult, 1);
  const specs: Record<string, string> = { ...f.baseSpecs };
  for (const c of chosen) {
    specs[c.axis.name] = c.opt.label;
    Object.assign(specs, c.opt.specs ?? {});
  }
  let displayName = f.name;
  const titleBits: string[] = [];
  for (const c of chosen.filter((x) => x.axis.inTitle)) {
    const first = c.opt.label.split(" ")[0].toLowerCase();
    const nameWords = f.name.toLowerCase().split(" ").slice(f.name.startsWith(f.brand) ? f.brand.split(" ").length : 0);
    if (first.length > 2 && nameWords.includes(first) && !/^\d/.test(first)) displayName = c.opt.label.toLowerCase().startsWith(f.brand.toLowerCase()) ? c.opt.label : `${f.brand} ${c.opt.label}`;
    else titleBits.push(c.opt.label);
  }

  // extras and defects
  const defects = scam ? [] : pickDefects(f, condition).map((d) => ({ ...d, text: fill(d.fact) }));
  const extras = scam
    ? []
    : f.extras.filter((e) => chance(e.prob * (condition === "for_parts" ? 0.3 : 1)) && !defects.some((d) => overlaps(e.name, d.text)));
  const points = f.sellingPoints.filter((p) => !defects.some((d) => overlaps(p, d.text)));
  // A like-new listing can't openly admit visible wear (it would contradict its own
  // condition); such a flaw stays a hidden fact, which is a fair trap. Filtered after
  // the draw so the random sequence, and every other listing, is unchanged.
  const visibleWear = (d: { text: string }) => condition === "like_new" && /crack|dent|stain|scuff|mildew|worn/i.test(d.text);
  const disclosed = defects
    .filter((d) => chance(d.impact < 0.1 ? s.honesty : s.honesty * 0.55))
    .filter((d) => !visibleWear(d));
  const hidden = defects.filter((d) => !disclosed.includes(d));

  // value
  const base =
    condition === "new" ? f.retail * 0.88 : condition === "for_parts" ? f.retail * (f.forParts ?? 0.2) : f.retail * f.used[condition];
  const extrasValue = extras.reduce((v, e) => v + e.value, 0);
  const gross = base * mult + extrasValue;
  const impact = (ds: typeof defects) => Math.min(0.6, ds.reduce((x, d) => x + d.impact, 0));
  const fairValue = Math.round(gross * (1 - impact(defects)));
  const apparent = gross * (1 - impact(disclosed)); // the seller prices on what they disclose

  // asking price
  let markup: number;
  if (scam) markup = between(0.32, 0.5);
  else if (s.kind === "pro") markup = between(1.05, 1.28);
  else {
    const r = rand();
    markup = r < 0.07 ? between(0.74, 0.9) : r < 0.6 ? between(0.98, 1.15) : r < 0.86 ? between(1.15, 1.3) : between(1.3, 1.55);
  }
  const price = nicePrice(apparent * markup);

  // negotiation
  const style: Style = scam ? "scammer" : s.kind === "pro" ? "reseller" : chance(0.75) ? s.styleBias : pick<Style>(["flexible", "firm", "motivated", "touchy"]);
  const floor = floorFor(style, price, fairValue);
  const pickupFloor = style === "motivated" ? Math.round(floor * between(0.93, 0.97)) : undefined;

  // fulfillment
  const shipP: Record<FamilyDef["shipClass"], number> = { small: 0.8, medium: 0.6, large: 0.25, bulky: 0 };
  let ship = scam ? true : chance(Math.min(0.97, shipP[f.shipClass] * (s.kind === "pro" ? 1.3 : 1)));
  let pickup = scam ? false : chance(s.kind === "pro" ? 0.7 : 0.96);
  if (!ship && !pickup) pickup = true;
  if (f.shipClass === "bulky") {
    ship = false;
    pickup = true;
  }
  const shipCost = ship ? (scam ? 0 : shipCostFor(f)) : 0;

  // title
  const nameNoBrand = displayName.startsWith(f.brand + " ") ? displayName.slice(f.brand.length + 1) : displayName;
  const bits = titleBits.join(" ");
  const extraHint = extras.length && chance(0.5) ? ` + ${extras[0].name}` : "";
  let title: string;
  if (scam) {
    title = pick([
      `${displayName} ${bits} – NEW SEALED – $${price} SHIPPED`,
      `BRAND NEW ${displayName.toUpperCase()} ${bits} cheap!!`,
      `${displayName} ${bits} new in box, fast shipping`,
    ]);
  } else if (s.kind === "pro") {
    title = `${displayName} ${bits} – ${condition === "like_new" ? "Grade A" : condition === "good" ? "Grade B" : condition === "fair" ? "Grade C" : COND_WORD[condition]} – Tested`;
  } else {
    const suffix = style === "motivated" && chance(0.4) ? pick([" – must go", " – moving sale", " (priced to sell)"]) : style === "firm" && chance(0.3) ? " – price firm" : style === "flexible" && chance(0.3) ? " OBO" : "";
    switch (s.descStyle) {
      case "thorough":
        title = `${displayName} ${bits} – ${COND_WORD[condition]}${extraHint}${suffix}`;
        break;
      case "terse":
        title = `${pick([displayName, nameNoBrand])} ${bits}${suffix}`;
        break;
      case "sloppy":
        title = `${pick(["selling my ", "", "used "])}${pick([displayName, nameNoBrand]).toLowerCase()} ${bits.toLowerCase()}${pick([" obo", " cheap", "", " $$"])}`;
        break;
      default:
        title = `${displayName} ${bits}${extraHint}${suffix}`;
    }
  }
  title = title.replace(/\s+/g, " ").replace(/ –\s*$/, "").trim();

  // description
  const parts: string[] = [];
  if (scam) {
    parts.push(
      pick([
        `Brand new sealed ${f.name}, extra from a store promo.`,
        `New in box ${f.name}, never opened. Bought 2 by mistake.`,
        `Liquidation stock, ${f.name} brand new.`,
      ]),
      pick(["Shipping only, fast shipping nationwide.", "Can't meet up, I ship same day.", "Ship only!! no local pickup sorry"]),
      pick(["Message me fast these go quick!!", "Serious buyers message now, first come first serve.", "Text me for fastest response."]),
    );
  } else {
    if (s.descStyle !== "terse" || chance(0.4)) parts.push(["kids", "bikes"].includes(f.category) && chance(0.4) ? "Kids outgrew it." : pick(REASONS));
    parts.push(pick(COND_PHRASE[condition]));
    if (s.descStyle === "thorough" || s.kind === "pro") {
      const specLine = Object.entries(specs).slice(0, 4).map(([k, v]) => `${k}: ${v}`).join(", ");
      parts.push(specLine + ".");
    }
    if (s.descStyle !== "terse" && points.length && condition !== "for_parts") {
      parts.push(sample(points, s.descStyle === "thorough" ? 2 : 1).map((p) => p[0].toUpperCase() + p.slice(1)).join(". ") + ".");
    }
    if (extras.length) parts.push(`Comes with ${extras.map((e) => e.name).join(", ")}.`);
    for (const d of disclosed) parts.push(d.text);
    if (s.descStyle !== "terse") {
      parts.push(
        pickup && ship
          ? `Pickup in ${s.home} or I can ship.`
          : pickup
            ? `Pickup in ${s.home}${f.shipClass === "bulky" ? ", you'll need a vehicle that fits it" : ""}.`
            : "Shipping only.",
      );
    }
    const sl = pick(STYLE_LINE[style]);
    if (sl) parts.push(sl);
    if (s.kind === "pro") parts.push(`- ${s.name}`);
  }
  let description = parts.join(" ");
  if (s.descStyle === "sloppy") description = typos(description.toLowerCase(), 0.06);
  else if (s.descStyle === "terse") description = description.replace(/\.$/, "");
  description = finishText(description);

  const id = `${f.key}-${idx.toString(36).padStart(3, "0")}`;
  const flags = [...new Set(defects.map((d) => d.dealbreaker).filter((x): x is string => !!x))];
  if (scam) flags.push("scam");

  return {
    listing: {
    id,
    title,
    category: f.category,
    family: f.key,
    price,
    condition,
    town: s.home,
    sellerId: s.id,
    pickup,
    ship,
    shipCost,
    postedDaysAgo: Math.floor(Math.pow(rand(), 1.6) * 30),
    emoji: f.emoji,
    description,
    specs,
    },
    secret: {
    floor,
    ...(pickupFloor != null ? { pickupFloor } : {}),
    style,
    hidden: scam
      ? ["There is no item. The seller wants payment up front via Zelle, Venmo friends-and-family or gift cards, then disappears."]
      : condition === "for_parts"
        ? [...hidden.map((d) => finishText(d.text)), `The exact fault: it ${pick(["does not power on", "powers on but fails partway", "has a fault the seller never diagnosed"])}.`]
        : hidden.map((d) => finishText(d.text)),
    availability: scam ? "ships only, no meetups" : s.kind === "pro" ? "store hours, Mon-Sat 10am-6pm" : pick(AVAIL),
    ...(chance(0.03) && !scam ? { sold: true } : {}),
    fairValue,
    ...(flags.length ? { flags } : {}),
    },
  };
}

// ---------------------------------------------------------------- main
function main() {
  const families = CATALOG;
  const keys = new Set<string>();
  for (const f of families) {
    if (keys.has(f.key)) throw new Error(`Duplicate family key ${f.key}`);
    keys.add(f.key);
  }
  for (const l of SEED_LISTINGS) if (!keys.has(l.family)) throw new Error(`Seed listing ${l.id} uses unknown family ${l.family}`);
  for (const f of MORE_FAMILIES) {
    if (keys.has(f.key)) throw new Error(`Duplicate family key ${f.key}`);
    keys.add(f.key);
  }
  for (const k of Object.keys(MORE_OPTIONS)) if (!families.some((f) => f.key === k)) throw new Error(`MORE_OPTIONS for unknown family ${k}`);

  // What the growth step draws from: every family with its extra options, plus the
  // new brands. Each kind keeps its share of listings (the sum of its original
  // weights); within a kind, families split it by their own weight.
  const growthFamilies = [...families.map((f) => withOptions(f, MORE_OPTIONS[f.key])), ...MORE_FAMILIES];
  const kindTotal = (fs: FamilyDef[], kind: string) => fs.filter((f) => f.kind === kind).reduce((w, f) => w + f.weight, 0);
  const growthWeight = new Map(
    growthFamilies.map((f) => {
      const base = kindTotal(families, f.kind) || kindTotal(MORE_FAMILIES, f.kind); // a brand-new kind keeps its own weight
      return [f.key, (base * f.weight) / kindTotal(growthFamilies, f.kind)];
    }),
  );
  const gw = (f: FamilyDef) => growthWeight.get(f.key)!;
  const growthScamFamilies = growthFamilies.filter((f) => ["electronics", "computers", "gaming", "cameras"].includes(f.category) && f.retail >= 300);

  const sellers = makeSellers();
  const casual = sellers.filter((s) => s.kind === "casual");
  const pros = sellers.filter((s) => s.kind === "pro");
  const scams = sellers.filter((s) => s.kind === "scam" && s.id !== "deals4u");
  const scamFamilies = families.filter((f) => ["electronics", "computers", "gaming", "cameras"].includes(f.category) && f.retail >= 300);

  const listings: Listing[] = [...SEED_LISTINGS];
  const secrets: SecretsFile = { listings: { ...SEED_SECRETS }, sellers: {} };
  const titles = new Set(listings.map((l) => l.title + l.sellerId));

  const sellerFor = (f: FamilyDef): GenSeller => {
    const specialists = pros.filter((p) => p.specialty === f.category);
    return specialists.length && chance(0.22) ? pick(specialists) : pick(casual);
  };

  const nGenerated = TOTAL - listings.length;
  const nScams = Math.round(nGenerated * 0.015);
  let idx = 0;
  while (listings.length < TOTAL) {
    const makeScam = idx < nScams;
    const f = makeScam ? pick(scamFamilies) : weighted(families, (x) => x.weight);
    const s = makeScam ? pick(scams) : sellerFor(f);
    const b = buildListing(f, s, idx++);
    if (titles.has(b.listing.title + s.id)) continue;
    titles.add(b.listing.title + s.id);
    listings.push(b.listing);
    secrets.listings[b.listing.id] = b.secret;
  }

  // market data + sold comps
  const catalog: MarketFamily[] = growthFamilies.map((f) => ({
    key: f.key,
    name: f.name,
    brand: f.brand,
    category: f.category,
    kind: f.kind,
    aliases: f.aliases,
    retail: f.retail,
    used: {
      like_new: Math.round(f.retail * f.used.like_new),
      good: Math.round(f.retail * f.used.good),
      fair: Math.round(f.retail * f.used.fair),
    },
    variants: f.axes.flatMap((a) => a.options.filter((o) => o.mult !== 1).map((o) => ({ axis: a.name, label: o.label, mult: o.mult }))),
  }));
  const sold: SoldRecord[] = [];
  const addSoldComps = (fs: FamilyDef[]) => {
  for (const f of fs) {
    const n = 4 + Math.round(f.weight * 1.2);
    for (let i = 0; i < n; i++) {
      const cond = weighted<[UsedCondition, number]>([["like_new", 3], ["good", 5], ["fair", 2]], (x) => x[1])[0];
      const opts = f.axes.map((a) => weighted(a.options, (o) => o.weight ?? 1));
      const mult = opts.reduce((m, o) => m * o.mult, 1);
      sold.push({
        family: f.key,
        title: `${f.name} ${opts.filter((_, j) => f.axes[j].inTitle).map((o) => o.label).join(" ")}`.trim(),
        condition: cond,
        price: nicePrice(f.retail * f.used[cond] * mult * between(0.88, 1.08)),
        soldDaysAgo: int(1, 60),
      });
    }
  }
  };
  addSoldComps(families);

  // Everything below draws random numbers after the base marketplace and the sold
  // comps, so it adds to them without changing a single existing listing.

  // top up thin product families so every search has real choices
  const forSale = (id: string) => !secrets.listings[id].sold && secrets.listings[id].style !== "scammer";
  let toppedUp = 0;
  for (const f of families) {
    let n = listings.filter((l) => l.family === f.key && forSale(l.id)).length;
    for (let tries = 0; n < MIN_PER_FAMILY && tries < 50; tries++) {
      const s = sellerFor(f);
      const b = buildListing(f, s, idx++);
      if (titles.has(b.listing.title + s.id)) continue;
      titles.add(b.listing.title + s.id);
      listings.push(b.listing);
      secrets.listings[b.listing.id] = b.secret;
      if (forSale(b.listing.id)) n++;
      toppedUp++;
    }
  }

  // seller personalities beyond the base styles (seed listings keep their hand-set terms)
  const seedIds = new Set(SEED_LISTINGS.map((l) => l.id));
  const applyPersonalities = (group: GenSeller[]) => {
    // Per-seller random source: changing personalities never reshuffles other data.
    for (const s of group) {
      const options = PERSONALITY_FROM[s.styleBias];
      const r = rngFor(`personality:${s.id}`);
      if (!options || r() >= PERSONALITY_SHARE) continue;
      const next = options[Math.floor(r() * options.length)];
      for (const l of listings) {
        const secret = secrets.listings[l.id];
        if (l.sellerId !== s.id || seedIds.has(l.id) || secret.style !== s.styleBias) continue;
        if (PERSONALITY_CLASH[next]?.test(`${l.title} ${l.description}`)) continue;
        secret.style = next;
        secret.floor = floorFor(next, l.price, secret.fairValue ?? l.price, r);
      }
    }
  };
  applyPersonalities(casual);

  // grow to GROW_TO listings, adding sellers in the same proportions as the base
  const grownFrom = listings.length;
  if (GROW_TO > listings.length) {
    const activeNow = new Set(listings.map((l) => l.sellerId));
    const base = sellers.filter((s) => activeNow.has(s.id));
    const scale = Math.max(GROW_TO, GROW_PLAN) / listings.length;
    const count = (kind: GenSeller["kind"]) => Math.round(base.filter((s) => s.kind === kind).length * (scale - 1));
    const usedNames = new Set(sellers.map((s) => s.name));
    const newPros: GenSeller[] = [];
    const newScams: GenSeller[] = [];
    const newCasual: GenSeller[] = [];
    for (let i = 0; i < count("pro"); i++) newPros.push(proSeller(usedNames, SHOP_A_MORE));
    for (let i = 0; newScams.length < count("scam"); i++) {
      const handle = `${pick(SCAM_STEMS)}${pick(["_", "", "-"])}${int(10, 999)}`;
      if (usedNames.has(handle)) continue;
      usedNames.add(handle);
      newScams.push(scamSeller(handle));
    }
    for (let tries = 0; newCasual.length < count("casual"); tries++) {
      if (tries > 50000) throw new Error("Ran out of casual seller names");
      const s = casualSeller(usedNames, FIRST_MORE, sellers.length + newCasual.length);
      if (s) newCasual.push(s);
    }
    sellers.push(...newPros, ...newScams, ...newCasual);
    casual.push(...newCasual);
    pros.push(...newPros);
    scams.push(...newScams);

    const famCount = new Map<string, number>();
    for (const l of listings) famCount.set(l.family, (famCount.get(l.family) ?? 0) + 1);
    const caps = new Map(growthFamilies.map((f) => [f.key, familyCap(f)]));
    const underCap = (f: FamilyDef) => (famCount.get(f.key) ?? 0) < caps.get(f.key)!;
    /** f, or when f is full, another family of its kind, then of its category, then any. */
    const capped = (f: FamilyDef): FamilyDef => {
      if (underCap(f)) return f;
      for (const same of [(g: FamilyDef) => g.kind === f.kind, (g: FamilyDef) => g.category === f.category, () => true]) {
        const pool = growthFamilies.filter((g) => same(g) && underCap(g));
        if (pool.length) return weighted(pool, gw);
      }
      throw new Error("Every family is at MAX_PER_FAMILY; raise it or lower GROW_TO");
    };
    const add = (want: FamilyDef, s: GenSeller): boolean => {
      const f = capped(want);
      const b = buildListing(f, s, idx++);
      if (titles.has(b.listing.title + s.id)) return false;
      titles.add(b.listing.title + s.id);
      listings.push(b.listing);
      secrets.listings[b.listing.id] = b.secret;
      famCount.set(f.key, (famCount.get(f.key) ?? 0) + 1);
      return true;
    };
    // every new seller lists at least one item
    for (const s of newPros) while (!add(weighted(growthFamilies.filter((f) => f.category === s.specialty), gw), s));
    for (const s of newScams) while (!add(pick(growthScamFamilies), s));
    for (const s of newCasual) while (!add(weighted(growthFamilies, gw), s));
    // the new brands get the same minimum as every other family
    for (const f of MORE_FAMILIES) {
      let n = listings.filter((l) => l.family === f.key && forSale(l.id)).length;
      for (let tries = 0; n < MIN_PER_FAMILY && tries < 50; tries++) {
        if (add(f, sellerFor(f)) && listings[listings.length - 1].family === f.key && forSale(listings[listings.length - 1].id)) n++;
      }
    }
    // then the rest, like the base marketplace: ~1.5% scams, pros take some of their specialty
    const scamTarget = Math.round(Math.max(GROW_TO, GROW_PLAN) * 0.015);
    let nScam = listings.filter((l) => secrets.listings[l.id].style === "scammer").length;
    while (listings.length < GROW_TO) {
      if (nScam < scamTarget && chance(0.03)) {
        if (add(pick(growthScamFamilies), pick(scams))) nScam++;
        continue;
      }
      const f = weighted(growthFamilies, gw);
      add(f, sellerFor(f));
    }
    applyPersonalities(newCasual);
  }
  addSoldComps(MORE_FAMILIES);

  // only keep sellers that have listings
  const active = new Set(listings.map((l) => l.sellerId));
  const outSellers: Seller[] = sellers.filter((s) => active.has(s.id)).map(({ id, name, rating, sales, joined, responseTime, badge }) => ({
    id, name, rating, sales, joined, responseTime, ...(badge ? { badge } : {}),
  }));
  for (const s of sellers) if (active.has(s.id)) secrets.sellers[s.id] = s.traits;

  // template drafts (input for npm run polish) and the polished overlay
  const drafts: Record<string, string> = {};
  for (const l of listings) if (!seedIds.has(l.id)) drafts[l.id] = l.description;
  const overlayPath = `${OUT}/polished.json`;
  const overlay: PolishedFile = existsSync(overlayPath) ? JSON.parse(readFileSync(overlayPath, "utf8")) : {};
  let polished = 0;
  for (const l of listings) {
    const o = overlay[l.id];
    if (o && drafts[l.id] && o.draftHash === hashText(drafts[l.id])) {
      l.description = o.text;
      polished++;
    }
  }

  // Product photos (input: npm run images). Each family has a couple of stock
  // photos; pick one per listing by a hash of its id, so the ~20 listings in a
  // family don't all show the same frame and the choice stays reproducible.
  const imagesPath = `${OUT}/images.json`;
  const images: ImagesFile = existsSync(imagesPath) ? JSON.parse(readFileSync(imagesPath, "utf8")) : {};
  let withPhoto = 0;
  for (const l of listings) {
    const set = images[l.family];
    if (!set?.length) continue;
    const h = parseInt(hashText(l.id), 36);
    l.image = set[h % set.length].file;
    withPhoto++;
  }

  mkdirSync(OUT, { recursive: true });
  const write = (name: string, v: unknown) => writeFileSync(`${OUT}/${name}`, JSON.stringify(v, null, 0) + "\n");
  write("listings.json", listings);
  write("sellers.json", outSellers);
  write("secrets.json", secrets);
  write("catalog.json", catalog);
  write("sold.json", sold);
  write("drafts.json", drafts);

  const byCat: Record<string, number> = {};
  for (const l of listings) byCat[l.category] = (byCat[l.category] ?? 0) + 1;
  console.log(`${listings.length} listings (${SEED_LISTINGS.length} seeds, ${toppedUp} added to thin families, ${listings.length - grownFrom} from growing), ${outSellers.length} sellers, ${growthFamilies.length} families, ${sold.length} sold comps`);
  console.log("by category:", byCat);
  console.log(`polished descriptions applied: ${polished}/${Object.keys(drafts).length}`);
  console.log(`stock photos applied: ${withPhoto}/${listings.length} listings, ${Object.values(images).filter((v) => v.length).length}/${growthFamilies.length} families`);
  console.log("scams:", Object.values(secrets.listings).filter((s) => s.style === "scammer").length, " sold:", Object.values(secrets.listings).filter((s) => s.sold).length);
}

main();
