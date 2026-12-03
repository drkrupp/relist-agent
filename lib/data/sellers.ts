import "server-only";
import data from "@/data/sellers.json";
import type { Seller } from "../types";

export const SELLERS = data as unknown as Seller[];
const BY_ID = new Map(SELLERS.map((s) => [s.id, s]));

export function getSeller(id: string): Seller {
  const s = BY_ID.get(id);
  if (!s) throw new Error(`Unknown seller ${id}`);
  return s;
}
