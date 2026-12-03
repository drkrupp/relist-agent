// Schema for the product catalog that drives the listing generator.
// One FamilyDef = one product (e.g. "Nintendo Switch OLED"). The generator
// draws many listings per family, varying spec, condition, extras, defects,
// price, seller and wording.

export type Category =
  | "electronics" // phones, headphones, tablets, e-readers, watches, drones, action cams
  | "computers" // laptops, monitors, desktops
  | "gaming"
  | "cameras"
  | "furniture"
  | "bikes"
  | "music"
  | "home" // kitchen, appliances, vacuums, TVs, speakers
  | "outdoor"
  | "fitness"
  | "tools"
  | "kids";

export type UsedCondition = "like_new" | "good" | "fair";

/** One option on a spec axis, e.g. Storage = "256GB". */
export interface Variant {
  label: string; // shown in title/specs, e.g. "256GB", "Size B", "54cm"
  mult: number; // value multiplier vs the base config (base option = 1)
  weight?: number; // how common this option is (default 1)
  specs?: Record<string, string>; // extra spec rows this option implies, e.g. { Fits: "5'6\"–5'10\" riders" }
}

export interface SpecAxis {
  name: string; // e.g. "Storage", "Frame size", "Color"
  inTitle?: boolean; // include the option label in generated titles
  options: Variant[];
}

/** An accessory or bundle item that may be included and adds value. */
export interface Extra {
  name: string; // e.g. "original box", "carrying case", "2 extra batteries"
  value: number; // USD added to fair value when included
  prob: number; // 0..1 chance it is included
}

/**
 * A flaw a unit can have. Numeric ranges like {78-86} are filled per listing.
 * The generator decides per listing whether the seller discloses it in the
 * description or keeps it as a hidden fact (revealed only if a buyer asks).
 */
export interface Defect {
  id: string; // short slug, unique within the family
  fact: string; // full honest sentence, e.g. "Battery health is {78-86}%."
  impact: number; // fraction of value lost, e.g. 0.08
  conditions: UsedCondition[]; // conditions where this flaw can appear
  ask?: string; // what a smart buyer would ask that uncovers it, e.g. "battery health"
  dealbreaker?: string; // tag for evaluation when it violates common must-haves, e.g. "carrier_locked", "not_working"
}

export interface FamilyDef {
  key: string; // unique slug, e.g. "switch-oled"
  name: string; // canonical product name, e.g. "Nintendo Switch OLED"
  brand: string;
  category: Category;
  emoji: string; // single emoji used as the listing image
  kind: string; // generic noun a buyer might type, e.g. "game console", "laptop", "office chair"
  aliases: string[]; // other names people search for: ["switch oled", "nintendo switch"]
  retail: number; // new price in USD for the base config
  used: Record<UsedCondition, number>; // typical used value as a FRACTION of retail, e.g. { like_new: 0.8, good: 0.7, fair: 0.57 }
  forParts?: number; // fraction of retail for a broken unit; omit if for-parts listings make no sense
  axes: SpecAxis[]; // 0-3 axes; the first option of each axis is the base config (mult 1)
  baseSpecs: Record<string, string>; // specs common to every unit, e.g. { Screen: "7\" OLED" }
  extras: Extra[]; // 0-5
  defects: Defect[]; // 4-8, spread across conditions; at least 2 that can appear on like_new/good units
  sellingPoints: string[]; // 3-6 short phrases a seller might write, e.g. "battery still lasts all day"
  shipClass: "small" | "medium" | "large" | "bulky"; // bulky = never shipped (sofas, treadmills)
  weight: number; // relative popularity: roughly how many listings this family gets (1 = few, 10 = lots)
}
