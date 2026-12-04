import "server-only";
import { getFamily } from "./data/comps";
import { LISTINGS } from "./data/listings";
import { getSeller } from "./data/sellers";
import { milesBetween } from "./geo";
import { CATEGORIES, type Category, type Condition, type Listing, conditionRank } from "./types";

// Retrieval over the listings "database": BM25 over each listing's text, with
// query expansion for common synonyms, then hard filters and a distance lookup.
// Pure and dependency-free, so the same code serves the UI and the agent's tool.

const STOP = new Set(
  "a an and the for with of to in on or is it my i me need want looking good great under below max around about some any that this from by at be as are used".split(" "),
);

const SYNONYMS: Record<string, string[]> = {
  laptop: ["macbook", "thinkpad", "notebook", "computer"],
  notebook: ["laptop"],
  computer: ["laptop", "macbook", "thinkpad"],
  mac: ["macbook", "apple"],
  phone: ["iphone", "smartphone"],
  smartphone: ["iphone", "phone"],
  headphone: ["xm4", "xm5", "noise", "cancelling", "over-ear", "airpods"],
  earbud: ["airpods"],
  xm4: ["wh-1000xm4"],
  xm5: ["wh-1000xm5"],
  oled: ["switch"],
  console: ["switch", "ps5", "playstation", "deck", "nintendo"],
  playstation: ["ps5"],
  ps5: ["playstation"],
  nintendo: ["switch"],
  chair: ["aeron", "leap", "office"],
  desk: ["standing", "sit", "stand", "bekant", "uplift"],
  couch: ["sofa"],
  sofa: ["couch"],
  bike: ["bicycle", "road", "mountain", "cycle"],
  bicycle: ["bike"],
  ebike: ["electric", "radcity", "e-bike"],
  piano: ["keyboard", "digital", "keys", "weighted"],
  keyboard: ["piano", "keys"],
  guitar: ["stratocaster", "strat", "acoustic", "fender", "martin"],
  camera: ["mirrorless", "dslr", "a6400", "x100v", "r50", "lens"],
  mirrorless: ["camera"],
  espresso: ["coffee", "barista", "breville"],
  coffee: ["espresso", "barista"],
  mixer: ["kitchenaid", "stand"],
  vacuum: ["dyson", "cordless"],
  blender: ["vitamix"],
  ereader: ["kindle"],
  tablet: ["ipad"],
  monitor: ["display", "screen", "4k"],
  tent: ["backpacking", "camping"],
  boat: ["kayak"],
};

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[''"]/g, "")
    .split(/[^a-z0-9.\-]+/)
    .map((t) => t.replace(/^[.\-]+|[.\-]+$/g, ""))
    // "p-125" also indexes as "p125", "p" and "125"; "noise-cancelling" as its words
    .flatMap((t) => (t.includes("-") ? [t, t.replace(/-/g, ""), ...t.split("-")] : [t]))
    .filter((t) => t && !STOP.has(t))
    .map(stem);
}

function stem(t: string): string {
  if (t.length > 4 && t.endsWith("ies")) return t.slice(0, -3) + "y";
  if (t.length > 3 && t.endsWith("s") && !t.endsWith("ss")) return t.slice(0, -1);
  return t;
}

function docText(l: Listing): string {
  const cat = CATEGORIES.find((c) => c.id === l.category)?.label ?? "";
  const specs = Object.entries(l.specs).map(([k, v]) => `${k} ${v}`).join(" ");
  // title counts three times: it is the most reliable field
  const f = getFamily(l.family);
  const fam = f ? [f.name, f.name, f.kind, ...f.aliases].join(" ") : l.family.replace(/-/g, " ");
  return [l.title, l.title, l.title, cat, l.category, fam, l.description, specs].join(" ");
}

/** What the listing IS: title, product name, kind and category, but not its description or specs. */
function identityText(l: Listing): string {
  const cat = CATEGORIES.find((c) => c.id === l.category)?.label ?? "";
  const f = getFamily(l.family);
  return [l.title, cat, l.category, f ? [f.name, f.kind, ...f.aliases].join(" ") : l.family.replace(/-/g, " ")].join(" ");
}

interface Indexed {
  listing: Listing;
  tf: Map<string, number>;
  len: number;
  identity: Set<string>;
}

const INDEX: Indexed[] = LISTINGS.map((listing) => {
  const toks = tokenize(docText(listing));
  const tf = new Map<string, number>();
  for (const t of toks) tf.set(t, (tf.get(t) ?? 0) + 1);
  return { listing, tf, len: toks.length, identity: new Set(tokenize(identityText(listing))) };
});
const AVG_LEN = INDEX.reduce((s, d) => s + d.len, 0) / INDEX.length;
const DF = new Map<string, number>();
for (const d of INDEX) for (const t of d.tf.keys()) DF.set(t, (DF.get(t) ?? 0) + 1);

function idf(t: string) {
  const n = DF.get(t) ?? 0;
  return Math.log(1 + (INDEX.length - n + 0.5) / (n + 0.5));
}

function bm25(d: Indexed, terms: Map<string, number>): number {
  const k1 = 1.2;
  const b = 0.75;
  let score = 0;
  for (const [t, w] of terms) {
    const f = d.tf.get(t);
    if (!f) continue;
    score += w * idf(t) * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.len) / AVG_LEN)));
  }
  return score;
}

function expand(query: string): Map<string, number> {
  const terms = new Map<string, number>();
  for (const t of tokenize(query)) {
    terms.set(t, Math.max(terms.get(t) ?? 0, 1));
    for (const s of SYNONYMS[t] ?? []) {
      for (const st of tokenize(s)) if (!terms.has(st)) terms.set(st, 0.6);
    }
  }
  return terms;
}

export interface SearchFilters {
  query?: string;
  category?: Category | null;
  minPrice?: number | null;
  maxPrice?: number | null;
  minCondition?: Condition | null;
  fulfillment?: "any" | "pickup" | "ship";
  maxDistance?: number | null; // miles; applies to pickup-only listings, and to pickup when fulfillment = "pickup"
  near?: string; // buyer's town
  sort?: "relevance" | "price_asc" | "price_desc" | "newest" | "distance";
  limit?: number;
}

// With a non-relevance sort, which hits stay (fractions of the best score):
const TOP_KIND = 0.85; // hits this close to the best define what kind of item the query is about
const SAME_KIND_FLOOR = 0.6; // same kind: drops other models ("iPhone 12" for "iphone 13" scores ~0.5)
const OTHER_KIND_FLOOR = 0.85; // another kind (a controller for "PlayStation 5" scores up to ~0.8): only if nearly as relevant

const kindOf = (l: Listing) => getFamily(l.family)?.kind ?? l.family;

/**
 * Sorting by price, date or distance ignores the score, so loose matches would crowd
 * out the real ones: "macbook air" by price returned air fryers, "PlayStation 5" returned
 * $14 controllers. Keep the item kinds the best matches belong to, then re-sort.
 */
export function relevantForSort(hits: SearchHit[]): SearchHit[] {
  if (!hits.length) return hits;
  const best = Math.max(...hits.map((h) => h.score));
  const kinds = new Set(hits.filter((h) => h.score >= best * TOP_KIND).map((h) => kindOf(h.listing)));
  return hits.filter((h) => h.score >= best * (kinds.has(kindOf(h.listing)) ? SAME_KIND_FLOOR : OTHER_KIND_FLOOR));
}

export interface SearchHit {
  listing: Listing;
  score: number;
  distance: number;
}

export function searchListings(f: SearchFilters): SearchHit[] {
  const near = f.near ?? "Cambridge";
  const terms = expand(f.query ?? "");
  const hasQuery = terms.size > 0;
  let hits: SearchHit[] = [];
  for (const d of INDEX) {
    const l = d.listing;
    if (f.category && l.category !== f.category) continue;
    if (f.minPrice != null && l.price < f.minPrice) continue;
    if (f.maxPrice != null && l.price > f.maxPrice) continue;
    if (f.minCondition && conditionRank(l.condition) < conditionRank(f.minCondition)) continue;
    const distance = milesBetween(near, l.town);
    if (f.fulfillment === "pickup" && !l.pickup) continue;
    if (f.fulfillment === "ship" && !l.ship) continue;
    if (f.maxDistance != null) {
      const needsPickup = f.fulfillment === "pickup" || !l.ship;
      if (needsPickup && distance > f.maxDistance) continue;
    }
    // A hit must be the kind of thing asked for: a query word (or synonym) in its title,
    // product name, kind or category. Words that only appear in a description don't count
    // ("wool coat" used to return a squat rack for its "black powder coat" finish).
    if (hasQuery && ![...terms.keys()].some((t) => d.identity.has(t))) continue;
    const score = hasQuery ? bm25(d, terms) : 0;
    if (hasQuery && score < 0.5) continue;
    hits.push({ listing: l, score, distance });
  }
  const sort = f.sort ?? (hasQuery ? "relevance" : "newest");
  if (hasQuery && sort !== "relevance") hits = relevantForSort(hits);
  const by: Record<string, (a: SearchHit, b: SearchHit) => number> = {
    relevance: (a, b) => b.score - a.score,
    price_asc: (a, b) => a.listing.price - b.listing.price,
    price_desc: (a, b) => b.listing.price - a.listing.price,
    newest: (a, b) => a.listing.postedDaysAgo - b.listing.postedDaysAgo,
    distance: (a, b) => a.distance - b.distance,
  };
  hits.sort(by[sort]);
  if (f.limit) hits = hits.slice(0, f.limit);
  return hits;
}

/** A compact, model-friendly view of a hit. */
export function hitSummary(h: SearchHit) {
  const l = h.listing;
  const s = getSeller(l.sellerId);
  return {
    listing_id: l.id,
    title: l.title,
    price: l.price,
    condition: l.condition,
    specs: Object.values(l.specs).slice(0, 4).join(", "),
    location: `${l.town} (${h.distance} mi)`,
    pickup: l.pickup,
    ship: l.ship ? `$${l.shipCost}` : false,
    seller: `${s.name}${s.badge ? ` [${s.badge}]` : ""}, ${s.rating ?? "no"} rating, ${s.sales} sales, joined ${s.joined}`,
    posted_days_ago: l.postedDaysAgo,
    relevance: Math.round(h.score * 10) / 10,
  };
}
