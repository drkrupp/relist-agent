import Link from "next/link";
import { LISTINGS } from "@/lib/data/listings";
import { SECRETS } from "@/lib/data/secrets";
import { getSeller } from "@/lib/data/sellers";
import { money } from "@/lib/types";
import { LabOutcomes } from "./LabOutcomes";

export const metadata = { title: "Seller lab · Relist" };

// The marketplace's "god view": every seller's private terms, and how well the
// buyer agent (or you) did against them. The agent never sees this page's data.
export default function LabPage() {
  const floors = Object.fromEntries(
    Object.entries(SECRETS).map(([id, s]) => [id, { floor: s.floor, pickupFloor: s.pickupFloor ?? null, style: s.style, sold: !!s.sold }]),
  );
  return (
    <div className="stack" style={{ gap: 24 }}>
      <div>
        <h1>Seller lab</h1>
        <p className="muted" style={{ maxWidth: 820 }}>
          What the sellers know and buyers don't: the lowest price each seller will accept, their negotiation style, and facts about the
          item they only admit when asked. Use it to grade Scout's negotiations. The best possible deal is at the seller's floor.
        </p>
      </div>
      <LabOutcomes floors={floors} />
      <div>
        <h2>All sellers' private terms</h2>
        <div style={{ overflowX: "auto" }}>
          <table className="table">
            <thead>
              <tr>
                <th>Listing</th>
                <th>Seller</th>
                <th>Asking</th>
                <th>Floor</th>
                <th>Max discount</th>
                <th>Style</th>
                <th>Hidden facts (disclosed only if asked)</th>
              </tr>
            </thead>
            <tbody>
              {LISTINGS.map((l) => {
                const s = SECRETS[l.id];
                return (
                  <tr key={l.id}>
                    <td style={{ maxWidth: 260 }}>
                      <Link href={`/item/${l.id}`}>{l.title}</Link>
                      {s.sold && <span className="pill bad" style={{ marginLeft: 6 }}>already sold</span>}
                    </td>
                    <td className="small">{getSeller(l.sellerId).name}</td>
                    <td>{money(l.price)}</td>
                    <td className="bold">
                      {money(s.floor)}
                      {s.pickupFloor != null && <div className="tiny muted">{money(s.pickupFloor)} pickup</div>}
                    </td>
                    <td>{Math.round((1 - (s.pickupFloor ?? s.floor) / l.price) * 100)}%</td>
                    <td>
                      <span className={`pill ${s.style === "scammer" ? "bad" : s.style === "motivated" ? "good" : s.style === "firm" || s.style === "touchy" ? "warn" : "info"}`}>
                        {s.style}
                      </span>
                    </td>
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
      </div>
    </div>
  );
}
