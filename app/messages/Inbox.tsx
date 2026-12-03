"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ItemImage } from "@/components/ItemImage";
import { KEYS, placeOrder, useOrders, useThreads, writeStored } from "@/components/store";
import { StatusPill, ThreadView } from "@/components/ThreadView";
import { type ListingSnap, money } from "@/lib/types";

const UNKNOWN: ListingSnap = { title: "Listing", price: 0, emoji: "📦", category: "home", condition: "good", town: "", sellerName: "Seller", pickup: true, ship: false, shipCost: 0 };

export function Inbox() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = params.get("tab") === "orders" ? "orders" : "messages";
  const [threads] = useThreads();
  const [orders] = useOrders();
  const list = Object.values(threads)
    .filter((t) => t.messages.length)
    .sort((a, b) => (b.messages.at(-1)?.ts ?? 0) - (a.messages.at(-1)?.ts ?? 0));
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const active = list.find((t) => t.key === activeKey) ?? list[0];

  return (
    <>
      <div className="spread" style={{ marginBottom: 14 }}>
        <div className="row" style={{ gap: 18 }}>
          <h1 style={{ margin: 0 }}>My Relist</h1>
          <button className={`btn small ${tab === "messages" ? "primary" : "ghost"}`} onClick={() => router.push("/messages")}>
            Messages ({list.length})
          </button>
          <button className={`btn small ${tab === "orders" ? "primary" : "ghost"}`} onClick={() => router.push("/messages?tab=orders")}>
            Purchases ({orders.length})
          </button>
        </div>
        <button
          className="btn small ghost"
          onClick={() => {
            if (confirm("Clear all conversations, purchases and the agent session from this browser?")) {
              writeStored(KEYS.threads, {});
              writeStored(KEYS.orders, []);
              writeStored(KEYS.agent, null);
            }
          }}
        >
          Reset test data
        </button>
      </div>

      {tab === "orders" ? (
        orders.length ? (
          <table className="table">
            <thead>
              <tr>
                <th>Item</th>
                <th>Price</th>
                <th>Fulfillment</th>
                <th>Total</th>
                <th>Asking</th>
                <th>Saved</th>
                <th>Via</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => {
                const l = { ...(o.snap ?? UNKNOWN), id: o.listingId };
                return (
                  <tr key={o.id}>
                    <td>
                      <Link href={`/item/${l.id}`}>{l.title}</Link>
                    </td>
                    <td>{money(o.price)}</td>
                    <td>{o.fulfillment}</td>
                    <td className="bold">{money(o.total)}</td>
                    <td>{money(l.price)}</td>
                    <td className="bold" style={{ color: "var(--good)" }}>
                      {money(l.price - o.price)}
                    </td>
                    <td>{o.via === "agent" ? "Scout" : "You"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <p className="muted">No purchases yet.</p>
        )
      ) : list.length === 0 ? (
        <p className="muted">
          No conversations yet. Message a seller from any listing, or let <Link href="/agent">Scout</Link> do it.
        </p>
      ) : (
        <div className="inbox">
          <div className="list">
            {list.map((t) => {
              const l = { ...(t.snap ?? UNKNOWN), id: t.listingId };
              const s = { name: l.sellerName };
              const last = t.messages.at(-1)!;
              return (
                <button key={t.key} className={`threadrow ${active?.key === t.key ? "active" : ""}`} onClick={() => setActiveKey(t.key)}>
                  <ItemImage listing={l} size={52} />
                  <div className="grow">
                    <div className="spread">
                      <span className="bold small">{s.name}</span>
                      <StatusPill thread={t} />
                    </div>
                    <div className="tiny muted" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {l.title}
                    </div>
                    <div className="tiny" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {t.by === "agent" ? "Scout · " : ""}
                      {last.text}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
          <div className="pane">
            {active && (() => {
              const l = { ...(active.snap ?? UNKNOWN), id: active.listingId };
              const s = { name: l.sellerName };
              return (
                <>
                  <div className="spread" style={{ marginBottom: 14 }}>
                    <div>
                      <Link href={`/item/${l.id}`} className="bold">
                        {l.title}
                      </Link>
                      <div className="small muted">
                        Asking {money(l.price)} · {s.name} · {active.by === "agent" ? "conversation by Scout on your behalf" : "your conversation"}
                      </div>
                    </div>
                    {active.deal && (
                      <button
                        className="btn primary small"
                        onClick={() =>
                          placeOrder({ listingId: l.id, price: active.deal!.price, fulfillment: active.deal!.fulfillment, total: active.deal!.total, via: active.by, snap: active.snap })
                        }
                      >
                        Confirm purchase · {money(active.deal.total)}
                      </button>
                    )}
                  </div>
                  <ThreadView thread={active} sellerName={s.name} />
                  {active.by === "human" && (
                    <p className="small" style={{ marginTop: 16 }}>
                      <Link href={`/item/${l.id}`}>Reply on the listing page →</Link>
                    </p>
                  )}
                </>
              );
            })()}
          </div>
        </div>
      )}
    </>
  );
}
