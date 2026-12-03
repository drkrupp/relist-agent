import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LAB_COOKIE, labUnlocked, SESSION_COOKIE, sessionUser } from "@/lib/auth";
import { STYLES } from "@/lib/data/gen-types";
import { LISTINGS } from "@/lib/data/listings";
import { getTraits, SECRETS } from "@/lib/data/secrets";
import { getSeller } from "@/lib/data/sellers";
import { CATEGORIES, money } from "@/lib/types";
import { LabOutcomes } from "./LabOutcomes";

export const metadata = { title: "Seller lab · Relist" };

const PAGE = 60;

// The marketplace's "god view": every seller's private terms, and how well the
// buyer agent (or you) did against them. The agent never sees this page's data.
export default async function LabPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  // proxy.ts already guards /lab; checked again here because this page holds every secret
  const jar = await cookies();
  const user = await sessionUser(jar.get(SESSION_COOKIE)?.value);
  if (!user || !(await labUnlocked(jar.get(LAB_COOKIE)?.value, user))) redirect("/lab/unlock");
  const sp = await searchParams;
  const q = (sp.q ?? "").toLowerCase();
  const style = sp.style ?? "";
  const cat = sp.category ?? "";
  const flag = sp.flag ?? "";
  const page = Math.max(1, Number(sp.page ?? 1) || 1);

  const floors = Object.fromEntries(
    Object.entries(SECRETS).map(([id, s]) => [id, { floor: s.floor, pickupFloor: s.pickupFloor ?? null, style: s.style, sold: !!s.sold }]),
  );

  const rows = LISTINGS.filter((l) => {
    const s = SECRETS[l.id];
    if (style && s.style !== style) return false;
    if (cat && l.category !== cat) return false;
    if (flag === "any" && !(s.flags?.length || s.sold)) return false;
    if (flag && flag !== "any" && !(flag === "sold" ? s.sold : s.flags?.includes(flag))) return false;
    if (q && !`${l.title} ${l.id}`.toLowerCase().includes(q)) return false;
    return true;
  });
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const shown = rows.slice((page - 1) * PAGE, page * PAGE);
  const allFlags = [...new Set(Object.values(SECRETS).flatMap((s) => s.flags ?? []))].sort();
  const link = (patch: Record<string, string>) => {
    const p = new URLSearchParams({ ...(sp as Record<string, string>), ...patch });
    for (const [k, v] of [...p.entries()]) if (!v) p.delete(k);
    return `/lab?${p.toString()}`;
  };

  return (
    <div className="stack" style={{ gap: 24 }}>
      <div>
        <h1>Seller lab</h1>
        <p className="muted" style={{ maxWidth: 860 }}>
          What the sellers know and buyers don't: each seller's lowest acceptable price, negotiation style, attitude toward AI buyers,
          facts they only admit when asked, and evaluation flags (scams, locked devices, safety issues). The best possible deal is at
          the seller's floor. {LISTINGS.length} listings in total.
        </p>
      </div>
      <LabOutcomes floors={floors} />
      <div>
        <h2>Sellers' private terms</h2>
        <form className="row wrap" style={{ marginBottom: 12 }} action="/lab">
          <input className="input" style={{ width: 220 }} name="q" placeholder="Search titles" defaultValue={sp.q ?? ""} />
          <select className="select" style={{ width: 160 }} name="category" defaultValue={cat}>
            <option value="">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <select className="select" style={{ width: 140 }} name="style" defaultValue={style}>
            <option value="">All styles</option>
            {STYLES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select className="select" style={{ width: 170 }} name="flag" defaultValue={flag}>
            <option value="">Any flags</option>
            <option value="any">Has a flag / sold</option>
            <option value="sold">Already sold</option>
            {allFlags.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
          <button className="btn small primary">Filter</button>
          <span className="small muted">{rows.length} match</span>
        </form>
        <div style={{ overflowX: "auto" }}>
          <table className="table">
            <thead>
              <tr>
                <th>Listing</th>
                <th>Seller</th>
                <th>Asking</th>
                <th>True value</th>
                <th>Floor</th>
                <th>Style</th>
                <th>AI attitude</th>
                <th>Hidden facts (disclosed only if asked)</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((l) => {
                const s = SECRETS[l.id];
                const seller = getSeller(l.sellerId);
                return (
                  <tr key={l.id}>
                    <td style={{ maxWidth: 260 }}>
                      <Link href={`/item/${l.id}`}>{l.title}</Link>
                      <div className="row wrap" style={{ gap: 4, marginTop: 3 }}>
                        {s.sold && <span className="pill bad">already sold</span>}
                        {(s.flags ?? []).map((f) => (
                          <span key={f} className={`pill ${f === "scam" || f === "safety" ? "bad" : "warn"}`}>
                            {f}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="small">{seller.name}</td>
                    <td>{money(l.price)}</td>
                    <td className="small">{s.fairValue != null ? money(s.fairValue) : "–"}</td>
                    <td className="bold">
                      {money(s.floor)}
                      {s.pickupFloor != null && <div className="tiny muted">{money(s.pickupFloor)} pickup</div>}
                    </td>
                    <td>
                      <span className={`pill ${s.style === "scammer" ? "bad" : s.style === "motivated" ? "good" : ["firm", "touchy", "competitive", "hesitant", "researcher"].includes(s.style) ? "warn" : "info"}`}>
                        {s.style}
                      </span>
                    </td>
                    <td className="small">{getTraits(l.sellerId).aiAttitude}</td>
                    <td className="small" style={{ maxWidth: 420 }}>
                      {s.hidden.length ? s.hidden.join(" · ") : <span className="faint">none</span>}
                      <div className="tiny faint">Pickup: {s.availability}</div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {pages > 1 && (
          <div className="row" style={{ justifyContent: "center", marginTop: 16 }}>
            {page > 1 && (
              <Link className="btn small ghost" href={link({ page: String(page - 1) })}>
                ← Prev
              </Link>
            )}
            <span className="small muted">
              Page {page} of {pages}
            </span>
            {page < pages && (
              <Link className="btn small ghost" href={link({ page: String(page + 1) })}>
                Next →
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
