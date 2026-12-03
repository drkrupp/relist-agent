import { getSeller } from "@/lib/data/sellers";
import { TOWNS } from "@/lib/geo";
import { searchListings, type SearchFilters } from "@/lib/search";
import { CATEGORIES, CONDITIONS, type Category, type Condition } from "@/lib/types";

export const runtime = "nodejs";

const PAGE = 48;

// Marketplace search for the UI. Returns one page of compact results.
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const num = (k: string) => (p.get(k) && Number.isFinite(Number(p.get(k))) ? Number(p.get(k)) : null);
  const category = p.get("category");
  const cond = p.get("cond");
  const ful = p.get("ful");
  const sort = p.get("sort");
  const near = p.get("near");
  const f: SearchFilters = {
    query: (p.get("q") ?? "").slice(0, 200),
    category: CATEGORIES.some((c) => c.id === category) ? (category as Category) : null,
    minPrice: num("min"),
    maxPrice: num("max"),
    minCondition: CONDITIONS.includes(cond as Condition) ? (cond as Condition) : null,
    fulfillment: ful === "pickup" || ful === "ship" ? ful : "any",
    maxDistance: num("dist"),
    sort: ["relevance", "price_asc", "price_desc", "newest", "distance"].includes(sort ?? "") ? (sort as SearchFilters["sort"]) : undefined,
    near: TOWNS.some((t) => t.name === near) ? near! : "Cambridge",
  };
  const all = searchListings(f);
  const page = Math.max(0, (num("page") ?? 1) - 1);
  const hits = all.slice(page * PAGE, page * PAGE + PAGE).map(({ listing, distance }) => {
    const s = getSeller(listing.sellerId);
    return { listing, distance, seller: { name: s.name, rating: s.rating, sales: s.sales, badge: s.badge ?? null } };
  });
  return Response.json({ total: all.length, page: page + 1, pages: Math.max(1, Math.ceil(all.length / PAGE)), hits });
}
