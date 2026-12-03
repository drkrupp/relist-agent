import "server-only";
import catalogData from "@/data/catalog.json";
import soldData from "@/data/sold.json";
import type { MarketFamily, SoldRecord } from "./gen-types";

// Market reference data (generated): retail, typical used prices by condition
// for the base config, value multipliers for spec variants, and recent sales.

export const FAMILIES = catalogData as unknown as MarketFamily[];
const SOLD = soldData as unknown as SoldRecord[];
const BY_KEY = new Map(FAMILIES.map((f) => [f.key, f]));

export function getFamily(key: string): MarketFamily | undefined {
  return BY_KEY.get(key);
}

export function soldFor(key: string): SoldRecord[] {
  return SOLD.filter((s) => s.family === key).sort((a, b) => a.soldDaysAgo - b.soldDaysAgo);
}
