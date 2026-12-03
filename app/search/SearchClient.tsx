"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { ItemImage } from "@/components/ItemImage";
import { useTown } from "@/components/store";
import { SELLERS } from "@/lib/data/sellers";
import { searchListings, type SearchFilters } from "@/lib/search";
import { CATEGORIES, CONDITION_LABEL, CONDITIONS, type Category, type Condition, money } from "@/lib/types";

export function SearchClient() {
  const params = useSearchParams();
  const router = useRouter();
  const [town] = useTown();

  const f: SearchFilters = {
    query: params.get("q") ?? "",
    category: (params.get("category") as Category) || null,
    minPrice: params.get("min") ? Number(params.get("min")) : null,
    maxPrice: params.get("max") ? Number(params.get("max")) : null,
    minCondition: (params.get("cond") as Condition) || null,
    fulfillment: (params.get("ful") as SearchFilters["fulfillment"]) || "any",
    maxDistance: params.get("dist") ? Number(params.get("dist")) : null,
    sort: (params.get("sort") as SearchFilters["sort"]) || undefined,
    near: town,
  };
  const hits = useMemo(() => searchListings(f), [params.toString(), town]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k: string, v: string | null) => {
    const sp = new URLSearchParams(params.toString());
    if (v == null || v === "") sp.delete(k);
    else sp.set(k, v);
    router.push(`/search?${sp.toString()}`);
  };

  const catLabel = CATEGORIES.find((c) => c.id === f.category)?.label;

  return (
    <div className="searchlayout">
      <aside className="filters">
        <h3>Category</h3>
        <div className="stack small">
          <a onClick={() => set("category", null)} style={{ cursor: "pointer", fontWeight: !f.category ? 700 : 400 }}>
            All
          </a>
          {CATEGORIES.map((c) => (
            <a key={c.id} onClick={() => set("category", c.id)} style={{ cursor: "pointer", fontWeight: f.category === c.id ? 700 : 400 }}>
              {c.label}
            </a>
          ))}
        </div>
        <h3>Condition (at least)</h3>
        <select className="select" value={f.minCondition ?? ""} onChange={(e) => set("cond", e.target.value)}>
          <option value="">Any</option>
          {[...CONDITIONS].reverse().map((c) => (
            <option key={c} value={c}>
              {CONDITION_LABEL[c]}
            </option>
          ))}
        </select>
        <h3>Price</h3>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const sp = new URLSearchParams(params.toString());
            for (const k of ["min", "max"]) {
              const v = String(fd.get(k) ?? "");
              if (v) sp.set(k, v);
              else sp.delete(k);
            }
            router.push(`/search?${sp.toString()}`);
          }}
        >
          <input className="input" name="min" placeholder="$ Min" defaultValue={f.minPrice ?? ""} inputMode="numeric" />
          <input className="input" name="max" placeholder="$ Max" defaultValue={f.maxPrice ?? ""} inputMode="numeric" />
          <button className="btn small ghost">Go</button>
        </form>
        <h3>Delivery</h3>
        <div className="stack small">
          {(["any", "pickup", "ship"] as const).map((v) => (
            <label key={v} className="check">
              <input type="radio" checked={f.fulfillment === v} onChange={() => set("ful", v === "any" ? null : v)} />
              {v === "any" ? "Any" : v === "pickup" ? "Local pickup" : "Ships to me"}
            </label>
          ))}
        </div>
        <h3>Pickup distance from {town}</h3>
        <select className="select" value={f.maxDistance ?? ""} onChange={(e) => set("dist", e.target.value)}>
          <option value="">Any distance</option>
          {[5, 10, 25, 50].map((d) => (
            <option key={d} value={d}>
              Within {d} mi
            </option>
          ))}
        </select>
      </aside>

      <section>
        <div className="spread" style={{ marginBottom: 6 }}>
          <div>
            <h2 style={{ marginBottom: 2 }}>
              {f.query ? `"${f.query}"` : catLabel ?? "All listings"}
            </h2>
            <span className="muted small">
              {hits.length} result{hits.length === 1 ? "" : "s"}
              {f.query && catLabel ? ` in ${catLabel}` : ""}
            </span>
          </div>
          <select className="select" style={{ width: 200 }} value={f.sort ?? ""} onChange={(e) => set("sort", e.target.value)}>
            <option value="">Best match</option>
            <option value="price_asc">Price: lowest first</option>
            <option value="price_desc">Price: highest first</option>
            <option value="newest">Newly listed</option>
            <option value="distance">Nearest first</option>
          </select>
        </div>
        {hits.map(({ listing: l, distance }) => {
          const s = SELLERS.find((x) => x.id === l.sellerId)!;
          return (
            <Link key={l.id} href={`/item/${l.id}`} className="resultrow">
              <ItemImage listing={l} size={180} />
              <div className="stack" style={{ gap: 4 }}>
                <div className="rtitle">{l.title}</div>
                <div className="small muted">{CONDITION_LABEL[l.condition]}</div>
                <div className="lprice" style={{ fontSize: 22 }}>
                  {money(l.price)}
                </div>
                <div className="small muted">or Best Offer</div>
                <div className="small">
                  {l.ship ? (l.shipCost ? `+${money(l.shipCost)} shipping` : "Free shipping") : ""}
                  {l.ship && l.pickup ? " · " : ""}
                  {l.pickup ? `Pickup in ${l.town} (${distance} mi)` : ""}
                </div>
                <div className="small muted">
                  {s.name} {s.badge ? <span className="pill info">{s.badge}</span> : null} ·{" "}
                  {s.rating ? `★ ${s.rating} (${s.sales})` : "No ratings yet"} · listed {l.postedDaysAgo}d ago
                </div>
              </div>
            </Link>
          );
        })}
        {!hits.length && <p className="muted">No listings match. Try fewer filters or other words.</p>}
      </section>
    </div>
  );
}
