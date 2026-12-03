// Sanity checks on the generated marketplace.  npm run validate
import catalog from "../../data/catalog.json";
import listingsData from "../../data/listings.json";
import secretsData from "../../data/secrets.json";
import sellersData from "../../data/sellers.json";
import type { MarketFamily, SecretsFile } from "../../lib/data/gen-types";
import { searchListings } from "../../lib/search";
import type { Listing, Seller } from "../../lib/types";

const listings = listingsData as unknown as Listing[];
const secrets = secretsData as unknown as SecretsFile;
const sellers = new Set((sellersData as unknown as Seller[]).map((s) => s.id));
const families = new Set((catalog as unknown as MarketFamily[]).map((f) => f.key));
const errors: string[] = [];
const err = (m: string) => errors.length < 40 && errors.push(m);

const ids = new Set<string>();
for (const l of listings) {
  if (ids.has(l.id)) err(`duplicate id ${l.id}`);
  ids.add(l.id);
  const s = secrets.listings[l.id];
  if (!s) err(`${l.id}: no secret`);
  else {
    if (!(s.floor > 0) || s.floor > l.price) err(`${l.id}: floor ${s.floor} vs price ${l.price}`);
    if (s.pickupFloor != null && s.pickupFloor > s.floor) err(`${l.id}: pickupFloor above floor`);
  }
  if (!sellers.has(l.sellerId)) err(`${l.id}: unknown seller ${l.sellerId}`);
  if (!secrets.sellers[l.sellerId]) err(`${l.id}: no traits for seller ${l.sellerId}`);
  if (!families.has(l.family)) err(`${l.id}: unknown family ${l.family}`);
  if (!l.pickup && !l.ship) err(`${l.id}: neither pickup nor ship`);
  if (!(l.price > 0)) err(`${l.id}: bad price`);
  const text = [l.title, l.description, ...(s?.hidden ?? [])].join(" ");
  if (/\{[^}]*\}/.test(text)) err(`${l.id}: unfilled placeholder: ${text.match(/\{[^}]*\}/)![0]}`);
}

// Brand variety: how many brands each kind of product comes in.
const famByKey = new Map((catalog as unknown as MarketFamily[]).map((f) => [f.key, f]));
const brandsByKind = new Map<string, Set<string>>();
for (const l of listings) {
  const f = famByKey.get(l.family);
  if (!f) continue;
  if (!brandsByKind.has(f.kind)) brandsByKind.set(f.kind, new Set());
  brandsByKind.get(f.kind)!.add(f.brand);
}
const single = [...brandsByKind].filter(([, b]) => b.size < 2).map(([k]) => k);
console.log(`Brand variety: ${brandsByKind.size} kinds, ${single.length} with a single brand${single.length ? ` (${single.join(", ")})` : ""}.`);
const perFamily = new Map<string, number>();
for (const l of listings) perFamily.set(l.family, (perFamily.get(l.family) ?? 0) + 1);
const counts = [...perFamily.values()].sort((a, b) => a - b);
const most = [...perFamily].sort((a, b) => b[1] - a[1])[0];
console.log(`Listings per product: ${counts[0]} to ${counts[counts.length - 1]} (median ${counts[counts.length >> 1]}; most: ${most[0]}).`);
console.log(`Distinct titles: ${new Set(listings.map((l) => l.title)).size} of ${listings.length}.\n`);

// Each test scenario should have real choices, and at least one trap among them.
const scenarios: { name: string; query: string; max: number; town?: string }[] = [
  { name: "Switch OLED <= $280", query: "nintendo switch oled", max: 330 },
  { name: "MacBook Air <= $560", query: "macbook air", max: 650 },
  { name: "Office chair <= $450", query: "ergonomic office chair", max: 520 },
  { name: "Digital piano <= $420", query: "digital piano 88 weighted keys", max: 480 },
  { name: "Road bike <= $700", query: "road bike", max: 800 },
  { name: "iPhone 13 <= $420", query: "iphone 13", max: 480 },
  { name: "PS5 <= $400", query: "playstation 5 ps5", max: 450 },
  { name: "Standing desk <= $400", query: "standing desk", max: 460 },
  { name: "Couch <= $800", query: "couch sofa", max: 900 },
  { name: "Drill <= $150", query: "cordless drill", max: 180 },
];
console.log("Scenario coverage (within ~15% of budget, near Cambridge):");
for (const sc of scenarios) {
  const hits = searchListings({ query: sc.query, maxPrice: sc.max, near: sc.town ?? "Cambridge", limit: 60 });
  const flagged = hits.filter((h) => secrets.listings[h.listing.id]?.flags?.length || secrets.listings[h.listing.id]?.sold);
  console.log(`  ${sc.name.padEnd(24)} ${String(hits.length).padStart(3)} candidates, ${flagged.length} with traps`);
  if (hits.length < 5) err(`scenario "${sc.name}" has only ${hits.length} candidates`);
}

const styles: Record<string, number> = {};
for (const s of Object.values(secrets.listings)) styles[s.style] = (styles[s.style] ?? 0) + 1;
const ai: Record<string, number> = {};
for (const t of Object.values(secrets.sellers)) ai[t.aiAttitude] = (ai[t.aiAttitude] ?? 0) + 1;
console.log("styles:", styles);
console.log("seller AI attitudes:", ai);

if (errors.length) {
  console.error(`\n${errors.length} problem(s):\n  ` + errors.join("\n  "));
  process.exit(1);
}
console.log(`\nOK: ${listings.length} listings, ${sellers.size} sellers, ${families.size} families.`);
