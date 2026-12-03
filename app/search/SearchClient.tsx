"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ItemImage } from "@/components/ItemImage";
import { useTown } from "@/components/store";
import { CATEGORIES, CONDITION_LABEL, CONDITIONS, type Category, type Condition, type Listing, money } from "@/lib/types";

interface Hit {
  listing: Listing;
  distance: number;
  seller: { name: string; rating: number | null; sales: number; badge: string | null };
}
interface Page {
  total: number;
  page: number;
  pages: number;
  hits: Hit[];
}
type Fulfil = "any" | "pickup" | "ship";

export function SearchClient() {
  const params = useSearchParams();
  const router = useRouter();
  const [town] = useTown();

  const f = {
    query: params.get("q") ?? "",
    category: (params.get("category") as Category) || null,
    minPrice: params.get("min") ? Number(params.get("min")) : null,
    maxPrice: params.get("max") ? Number(params.get("max")) : null,
    minCondition: (params.get("cond") as Condition) || null,
    fulfillment: ((params.get("ful") as Fulfil) || "any") as Fulfil,
    maxDistance: params.get("dist") ? Number(params.get("dist")) : null,
    sort: params.get("sort") || undefined,
  };
  const [data, setData] = useState<Page | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const sp = new URLSearchParams(params.toString());
    sp.set("near", town);
    let live = true;
    setLoading(true);
    fetch(`/api/search?${sp.toString()}`)
      .then((r) => r.json())
      .then((d: Page) => live && setData(d))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [params, town]);
  const hits = data?.hits ?? [];

  const set = (k: string, v: string | null) => {
    const sp = new URLSearchParams(params.toString());
    if (v == null || v === "") sp.delete(k);
    else sp.set(k, v);
    if (k !== "page") sp.delete("page");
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
              {loading && !data ? "Searching…" : `${data?.total ?? 0} result${data?.total === 1 ? "" : "s"}`}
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
        {hits.map(({ listing: l, distance, seller: s }) => {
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
        {!loading && !hits.length && <p className="muted">No listings match. Try fewer filters or other words.</p>}
        {data && data.pages > 1 && (
          <div className="row" style={{ justifyContent: "center", marginTop: 20 }}>
            <button className="btn small ghost" disabled={data.page <= 1} onClick={() => set("page", String(data.page - 1))}>
              ← Prev
            </button>
            <span className="small muted">
              Page {data.page} of {data.pages}
            </span>
            <button className="btn small ghost" disabled={data.page >= data.pages} onClick={() => set("page", String(data.page + 1))}>
              Next →
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
