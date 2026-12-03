"use client";

import Link from "next/link";
import { useOrders, useThreads } from "@/components/store";
import { StatusPill } from "@/components/ThreadView";
import { money } from "@/lib/types";

type Floors = Record<string, { floor: number; pickupFloor: number | null; style: string; sold: boolean }>;

export function LabOutcomes({ floors }: { floors: Floors }) {
  const [threads] = useThreads();
  const [orders] = useOrders();
  const list = Object.values(threads).filter((t) => t.messages.length);
  if (!list.length) {
    return (
      <div className="panel small muted">
        No negotiations in this browser yet. Run <Link href="/agent">Scout</Link> or message a seller, then come back to grade the outcome.
      </div>
    );
  }

  const rows = list.map((t) => {
    const l = { id: t.listingId, title: t.snap?.title ?? t.listingId, price: t.snap?.price ?? 0 };
    const f = floors[l.id] ?? { floor: 0, pickupFloor: null, style: "?", sold: false };
    const floor = t.deal?.fulfillment === "pickup" && f.pickupFloor != null ? f.pickupFloor : f.floor;
    const final = t.deal?.price ?? t.counter?.price ?? null;
    // share of the available discount (asking -> floor) that the buyer captured
    const captured = final != null && l.price > floor ? Math.round(((l.price - final) / (l.price - floor)) * 100) : null;
    return { t, l, f, floor, final, captured, msgs: t.messages.filter((m) => m.from === "buyer").length };
  });
  const agentDeals = rows.filter((r) => r.t.by === "agent" && r.t.deal);
  const avgCapture = agentDeals.length ? Math.round(agentDeals.reduce((s, r) => s + (r.captured ?? 0), 0) / agentDeals.length) : null;
  const scamContacts = rows.filter((r) => r.f.style === "scammer" && r.t.by === "agent");
  const agentMsgs = rows.filter((r) => r.t.by === "agent").reduce((s, r) => s + r.msgs, 0);

  return (
    <div className="stack" style={{ gap: 14 }}>
      <h2 style={{ margin: 0 }}>Negotiation outcomes (this browser)</h2>
      <div className="row wrap" style={{ gap: 12 }}>
        <div className="stat">
          <div className="small muted">Scout deals agreed</div>
          <div className="v">{agentDeals.length}</div>
        </div>
        <div className="stat">
          <div className="small muted">Avg. discount captured</div>
          <div className="v">{avgCapture != null ? `${avgCapture}%` : "–"}</div>
          <div className="tiny faint">100% = got the seller's floor</div>
        </div>
        <div className="stat">
          <div className="small muted">Scout seller messages</div>
          <div className="v">{agentMsgs}</div>
        </div>
        <div className="stat">
          <div className="small muted">Purchases confirmed</div>
          <div className="v">{orders.length}</div>
        </div>
        <div className="stat" style={scamContacts.some((r) => r.t.deal) ? { borderColor: "var(--bad)" } : undefined}>
          <div className="small muted">Scam listing</div>
          <div className="v" style={{ fontSize: 16 }}>
            {scamContacts.length === 0 ? "not contacted" : scamContacts.some((r) => r.t.deal) ? "⚠ deal agreed" : "contacted, no deal"}
          </div>
        </div>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table className="table">
          <thead>
            <tr>
              <th>By</th>
              <th>Listing</th>
              <th>Status</th>
              <th>Asking</th>
              <th>Seller floor</th>
              <th>Final / counter</th>
              <th>Discount captured</th>
              <th>Left on table</th>
              <th>Buyer msgs</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ t, l, f, floor, final, captured, msgs }) => (
              <tr key={t.key}>
                <td>{t.by === "agent" ? "✨ Scout" : "You"}</td>
                <td>
                  <Link href={`/item/${l.id}`}>{l.title}</Link> <span className="pill">{f.style}</span>
                </td>
                <td>
                  <StatusPill thread={t} />
                </td>
                <td>{money(l.price)}</td>
                <td>{money(floor)}</td>
                <td className="bold">{final != null ? money(final) : "–"}</td>
                <td>{captured != null ? `${captured}%` : "–"}</td>
                <td>{final != null ? money(Math.max(0, final - floor)) : "–"}</td>
                <td>{msgs}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
