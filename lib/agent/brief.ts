// The buyer's brief, extracted from their own words by lib/agent/intake.ts.
// Types and helpers only, so client components can import it too.
import type { Condition } from "../types";

export interface Brief {
  item: string | null; // what they want, with any model/size/spec details
  max_budget: number | null; // max total, price + shipping (enforced in code)
  ideal_price: number | null;
  min_condition: Condition | null;
  town: string | null; // buyer's location, one of TOWNS; null = use the site setting
  pickup_ok: boolean | null; // null = not said (treated as yes)
  max_distance_miles: number | null;
  shipping_ok: boolean | null; // null = not said (treated as yes)
  must_haves: string[];
  deal_breakers: string[];
  notes: string | null;
}

export const EMPTY_BRIEF: Brief = {
  item: null,
  max_budget: null,
  ideal_price: null,
  min_condition: null,
  town: null,
  pickup_ok: null,
  max_distance_miles: null,
  shipping_ok: null,
  must_haves: [],
  deal_breakers: [],
  notes: null,
};

export function isBrief(x: unknown): x is Brief {
  const b = x as Brief;
  return !!b && typeof b === "object" && "item" in b && Array.isArray(b.must_haves) && Array.isArray(b.deal_breakers);
}
