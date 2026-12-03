"use client";

import Link from "next/link";
import { useState } from "react";
import { placeOrder, saveThread, useOrders, useThreads, useTown } from "@/components/store";
import { StatusPill, ThreadView } from "@/components/ThreadView";
import { milesBetween } from "@/lib/geo";
import { type Fulfillment, type Listing, money, snapOf, type Thread, threadKey } from "@/lib/types";

export function ItemActions({ listing: l, sellerName }: { listing: Listing; sellerName: string }) {
  const [town] = useTown();
  const [threads] = useThreads();
  const [orders] = useOrders();
  const thread = threads[threadKey("human", l.id)];
  const agentThread = threads[threadKey("agent", l.id)];
  const order = orders.find((o) => o.listingId === l.id);
  const [text, setText] = useState("");
  const [offerOn, setOfferOn] = useState(false);
  const [price, setPrice] = useState(String(Math.round(l.price * 0.85)));
  const [ful, setFul] = useState<Fulfillment>(l.pickup ? "pickup" : "ship");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dist = milesBetween(town, l.town);

  async function send(message: string, offer: { price: number; fulfillment: Fulfillment } | null) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/seller", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingId: l.id, thread: thread ?? null, message, offer }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
      saveThread(data.thread as Thread);
      setText("");
      setOfferOn(false);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const deal = thread?.deal ?? agentThread?.deal;

  return (
    <div className="stack" style={{ gap: 14 }}>
      <div>
        <div className="bigprice">{money(l.price)}</div>
        <div className="small muted">or Best Offer</div>
      </div>
      <div className="small">
        {l.ship && <div>🚚 Ships for {l.shipCost ? money(l.shipCost) : "free"}</div>}
        {l.pickup ? <div>📍 Local pickup in {l.town}, {dist} mi from {town}</div> : <div>📦 Shipping only, no local pickup</div>}
      </div>

      {order ? (
        <div className="notice info">
          ✅ You bought this for {money(order.total)} ({order.fulfillment}){order.via === "agent" ? ", negotiated by Scout" : ""}.
        </div>
      ) : deal ? (
        <div className="notice info">
          <div className="bold">
            Seller accepted {money(deal.price)} ({deal.fulfillment}
            {deal.shipCost ? ` + ${money(deal.shipCost)} shipping` : ""})
            {agentThread?.deal && !thread?.deal ? ", negotiated by Scout" : ""}
          </div>
          <button
            className="btn primary small"
            style={{ marginTop: 8 }}
            onClick={() =>
              placeOrder({ listingId: l.id, price: deal.price, fulfillment: deal.fulfillment, total: deal.total, via: thread?.deal ? "human" : "agent", snap: snapOf(l, sellerName) })
            }
          >
            Confirm purchase · {money(deal.total)}
          </button>
        </div>
      ) : (
        <div className="stack">
          <button
            className="btn primary block"
            disabled={busy || thread?.status === "unavailable"}
            onClick={() => send("I'll buy it at your asking price.", { price: l.price, fulfillment: ful })}
          >
            Buy It Now · {money(l.price + (ful === "ship" ? l.shipCost : 0))}
          </button>
          <button className="btn block" disabled={busy} onClick={() => setOfferOn((v) => !v)}>
            Make offer
          </button>
        </div>
      )}

      <div className="card" style={{ padding: 14 }}>
        <div className="spread" style={{ marginBottom: 10 }}>
          <h3 style={{ margin: 0 }}>Message {sellerName}</h3>
          <StatusPill thread={thread} />
        </div>
        {thread?.messages.length ? (
          <div style={{ maxHeight: 360, overflowY: "auto", marginBottom: 10 }}>
            <ThreadView thread={thread} sellerName={sellerName} />
          </div>
        ) : (
          <p className="small muted" style={{ marginTop: 0 }}>
            Ask a question or send an offer. The seller is simulated and has private terms of their own.
          </p>
        )}
        {thread?.counter && !thread.deal && (
          <div className="notice warn small" style={{ marginBottom: 10 }}>
            Seller countered at {money(thread.counter.price)} ({thread.counter.fulfillment}).{" "}
            <button className="btn small" disabled={busy} onClick={() => send("Deal, I accept your counter.", thread.counter!)}>
              Accept counter
            </button>
          </div>
        )}
        {offerOn && (
          <div className="panel stack" style={{ marginBottom: 10 }}>
            <div className="row">
              <label className="field grow">
                Your offer ($)
                <input className="input" value={price} onChange={(e) => setPrice(e.target.value)} inputMode="numeric" />
              </label>
              <label className="field grow">
                Fulfillment
                <select className="select" value={ful} onChange={(e) => setFul(e.target.value as Fulfillment)}>
                  {l.pickup && <option value="pickup">Local pickup</option>}
                  {l.ship && <option value="ship">Ship (+{money(l.shipCost)})</option>}
                </select>
              </label>
            </div>
            <button
              className="btn primary"
              disabled={busy || !(Number(price) > 0)}
              onClick={() => send(text.trim() || `Would you take ${money(Number(price))}?`, { price: Math.round(Number(price)), fulfillment: ful })}
            >
              Send offer {Number(price) > 0 ? money(Number(price)) : ""}
            </button>
          </div>
        )}
        <div className="composer">
          <textarea
            className="textarea"
            placeholder={offerOn ? "Add a note to your offer (optional)" : "Is this still available?"}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !offerOn && text.trim()) {
                e.preventDefault();
                send(text.trim(), null);
              }
            }}
          />
          {!offerOn && (
            <button className="btn primary" disabled={busy || !text.trim()} onClick={() => send(text.trim(), null)}>
              {busy ? <span className="dots">Sending</span> : "Send"}
            </button>
          )}
        </div>
        {busy && <div className="small muted" style={{ marginTop: 6 }}>{sellerName} is typing<span className="dots" /></div>}
        {error && <div className="notice bad small" style={{ marginTop: 8 }}>{error}</div>}
      </div>
      {agentThread?.messages.length ? (
        <div className="small muted">
          Scout is also talking to this seller: <StatusPill thread={agentThread} /> · <Link href="/messages">view in Messages</Link>
        </div>
      ) : null}
    </div>
  );
}
