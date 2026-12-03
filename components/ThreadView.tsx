import type { Msg, Thread } from "@/lib/types";
import { money } from "@/lib/types";

function OfferChip({ m }: { m: Msg }) {
  if (m.from === "buyer" && m.offer) {
    return (
      <div className="offerchip">
        🏷️ Offer {money(m.offer.price)} · {m.offer.fulfillment}
      </div>
    );
  }
  if (m.from === "seller" && m.offer) {
    return (
      <div className="offerchip">
        ↩️ Counter {money(m.offer.price)} · {m.offer.fulfillment}
      </div>
    );
  }
  if (m.action === "accept") return <div className="offerchip" style={{ color: "var(--good)" }}>✅ Offer accepted</div>;
  if (m.action === "decline") return <div className="offerchip" style={{ color: "var(--bad)" }}>✖ Offer declined</div>;
  if (m.action === "sold") return <div className="offerchip" style={{ color: "var(--bad)" }}>Item no longer available</div>;
  return null;
}

export function ThreadView({ thread, sellerName, buyerLabel }: { thread: Thread; sellerName: string; buyerLabel?: string }) {
  return (
    <div className="chat">
      {thread.messages.map((m, i) => (
        <div key={i} className={`bubble ${m.from === "buyer" ? "me" : "them"}`}>
          <div className="who">{m.from === "buyer" ? buyerLabel ?? (thread.by === "agent" ? "Scout (for you)" : "You") : sellerName}</div>
          {m.text}
          <div>
            <OfferChip m={m} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function StatusPill({ thread }: { thread?: Thread | null }) {
  if (!thread || !thread.messages.length) return null;
  if (thread.status === "agreed" && thread.deal) return <span className="pill good">Deal {money(thread.deal.price)}</span>;
  if (thread.status === "unavailable") return <span className="pill bad">Unavailable</span>;
  if (thread.counter) return <span className="pill warn">Counter {money(thread.counter.price)}</span>;
  return <span className="pill">Open</span>;
}
