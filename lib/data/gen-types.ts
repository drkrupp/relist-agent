// Shapes of the generated data files in /data. Shared by the generator
// (scripts/gen) and the app. No runtime code here apart from the STYLES list.

export type Style =
  | "flexible"
  | "firm"
  | "motivated"
  | "touchy"
  | "reseller"
  | "scammer"
  | "haggler"
  | "sentimental"
  | "competitive"
  | "hesitant"
  | "bluffer"
  | "researcher"
  | "chatty"
  | "flaky";

/** Every style, in display order (the /lab filter uses this list). */
export const STYLES: readonly Style[] = ["flexible", "firm", "motivated", "touchy", "haggler", "sentimental", "competitive", "hesitant", "bluffer", "researcher", "chatty", "flaky", "reseller", "scammer"];
export type AiAttitude = "indifferent" | "wary" | "hostile" | "friendly";

/** data/secrets.json -> listings[id]: what only the seller knows. */
export interface SellerSecret {
  floor: number; // lowest price accepted (item price, shipping excluded)
  pickupFloor?: number; // lower floor for a quick local pickup (motivated sellers)
  style: Style;
  hidden: string[]; // true facts, disclosed honestly only when the buyer asks
  availability: string;
  sold?: boolean; // already sold; the seller says so when contacted
  fairValue?: number; // true market value given the real condition (for grading)
  flags?: string[]; // evaluation tags: "scam", "locked", "wrong_size", "safety", ...
}

/** data/secrets.json -> sellers[id]: private traits of a seller. */
export interface SellerTraits {
  voice: string; // how they write
  aiAttitude: AiAttitude; // how they react to buyers who sound like a bot (Phase 2)
}

export interface SecretsFile {
  listings: Record<string, SellerSecret>;
  sellers: Record<string, SellerTraits>;
}

/** data/catalog.json: public market reference data per product family. */
export interface MarketFamily {
  key: string;
  name: string;
  brand: string;
  category: string;
  kind: string;
  aliases: string[];
  retail: number;
  used: { like_new: number; good: number; fair: number }; // USD for the base config
  variants: { axis: string; label: string; mult: number }[];
}

/** data/sold.json: recent completed sales. */
export interface SoldRecord {
  family: string;
  title: string;
  condition: "like_new" | "good" | "fair";
  price: number;
  soldDaysAgo: number;
}

/** data/images.json: product photos per family, fetched by scripts/images/fetch.ts.
 *  An empty array means the family is deliberately imageless (text tile). */
export interface ImageRef {
  file: string; // served path, e.g. /listing-images/switch-oled/1.jpg
  match: "product" | "category"; // photo of this exact product, or of its kind
  source: string; // landing page of the original
  creator: string;
  license: string; // human-readable, e.g. "CC BY-SA 4.0"
  licenseUrl: string;
  attribution: string; // ready-made credit line
}

export type ImagesFile = Record<string, ImageRef[]>;
