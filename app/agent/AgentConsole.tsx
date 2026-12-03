"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ItemImage } from "@/components/ItemImage";
import { KEYS, placeOrder, readStored, saveThread, useOrders, useThreads, useTown, writeStored } from "@/components/store";
import { StatusPill, ThreadView } from "@/components/ThreadView";
import { milesBetween } from "@/lib/geo";
import { CONDITION_LABEL, CONDITIONS, type Condition, type ListingSnap, money, type Thread } from "@/lib/types";
import { type Brief, briefToMessage, EMPTY_BRIEF, PRESETS } from "./presets";

interface PresentedOption {
  listing_id: string;
  status: "deal_agreed" | "counter_offer" | "asking_price";
  price: number;
  fulfillment: "pickup" | "ship";
  total: number;
  why: string;
  concerns: string;
  verified: string;
  snap: ListingSnap;
}

type Entry =
  | { kind: "user"; text: string }
  | { kind: "assistant"; text: string }
  | { kind: "tool"; id: string; name: string; args: any; result?: any }
  | { kind: "options"; summary: string; options: PresentedOption[] }
  | { kind: "error"; message: string };

interface Spend {
  agentUsd: number;
  sellerUsd: number;
  tokens: number;
  calls: number;
  sellerMessages: number;
}

interface Session {
  input: any[] | null;
  entries: Entry[];
  brief: Brief;
  spend: Spend;
}

const EMPTY_SPEND: Spend = { agentUsd: 0, sellerUsd: 0, tokens: 0, calls: 0, sellerMessages: 0 };
const EMPTY_SESSION: Session = { input: null, entries: [], brief: EMPTY_BRIEF, spend: EMPTY_SPEND };

export function AgentConsole() {
  const [town] = useTown();
  const [threads] = useThreads();
  const [session, setSession] = useState<Session>(EMPTY_SESSION);
  const [loaded, setLoaded] = useState(false);
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState("");
  const [followup, setFollowup] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = readStored<Session | null>(KEYS.agent, null);
    if (saved) setSession({ ...EMPTY_SESSION, ...saved, brief: { ...EMPTY_BRIEF, ...saved.brief } });
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) writeStored(KEYS.agent, session);
  }, [session, loaded]);
  useEffect(() => {
    if (running) endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [session.entries.length, running]);

  const agentThreads = Object.values(threads).filter((t) => t.by === "agent" && t.messages.length);
  const brief = session.brief;
  const setBrief = (patch: Partial<Brief>) => setSession((s) => ({ ...s, brief: { ...s.brief, ...patch } }));
  const push = (e: Entry) => setSession((s) => ({ ...s, entries: [...s.entries, e] }));

  async function run(message: string) {
    if (running) return;
    setRunning(true);
    setStatus("Starting…");
    push({ kind: "user", text: message });
    const allThreads = readStored<Record<string, Thread>>(KEYS.threads, {});
    const mine = Object.fromEntries(Object.entries(allThreads).filter(([, t]) => t.by === "agent"));
    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          input: session.input,
          message,
          town,
          maxBudget: Number(brief.maxBudget) > 0 ? Number(brief.maxBudget) : null,
          threads: mine,
        }),
      });
      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({ error: res.statusText }));
        throw new Error(err.error || `Request failed (${res.status})`);
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (line) handle(JSON.parse(line));
        }
      }
    } catch (e: any) {
      push({ kind: "error", message: e.message ?? String(e) });
    } finally {
      setRunning(false);
      setStatus("");
    }
  }

  function handle(e: any) {
    switch (e.type) {
      case "status":
        setStatus(e.text);
        break;
      case "assistant":
        push({ kind: "assistant", text: e.text });
        break;
      case "tool_call":
        setStatus(toolStatus(e.name, e.args));
        push({ kind: "tool", id: e.id, name: e.name, args: e.args });
        break;
      case "tool_result":
        setSession((s) => ({
          ...s,
          entries: s.entries.map((x) => (x.kind === "tool" && x.id === e.id ? { ...x, result: e.result } : x)),
        }));
        break;
      case "thread":
        saveThread(e.thread);
        break;
      case "options":
        push({ kind: "options", summary: e.summary, options: e.options });
        break;
      case "error":
        push({ kind: "error", message: e.message });
        break;
      case "done":
        setSession((s) => ({
          ...s,
          input: e.input,
          spend: {
            agentUsd: s.spend.agentUsd + e.usage.agent.usd,
            sellerUsd: s.spend.sellerUsd + e.usage.sellers.usd,
            tokens: s.spend.tokens + e.usage.agent.input + e.usage.agent.output + e.usage.sellers.input + e.usage.sellers.output,
            calls: s.spend.calls + e.usage.agent.calls,
            sellerMessages: s.spend.sellerMessages + e.usage.sellers.calls,
          },
        }));
        break;
    }
  }

  function newSearch() {
    if (running) return;
    const all = readStored<Record<string, Thread>>(KEYS.threads, {});
    const keep = Object.fromEntries(Object.entries(all).filter(([, t]) => t.by !== "agent"));
    writeStored(KEYS.threads, keep);
    setSession((s) => ({ ...EMPTY_SESSION, brief: s.brief }));
  }

  const started = session.entries.length > 0;

  return (
    <div className="agentlayout">
      {/* ---------- brief ---------- */}
      <aside className="stack" style={{ gap: 14 }}>
        <div>
          <h2 style={{ marginBottom: 2 }}>Scout</h2>
          <div className="small muted">Your buyer agent. It searches, questions sellers, negotiates, and brings back options.</div>
        </div>
        <div className="panel stack">
          <label className="field">
            What are you looking for?
            <textarea className="textarea" value={brief.want} onChange={(e) => setBrief({ want: e.target.value })} placeholder="e.g. Switch OLED, games a bonus" />
          </label>
          <div className="row">
            <label className="field grow">
              Max total $
              <input className="input" value={brief.maxBudget} onChange={(e) => setBrief({ maxBudget: e.target.value.replace(/[^0-9]/g, "") })} inputMode="numeric" />
            </label>
            <label className="field grow">
              Ideal $
              <input className="input" value={brief.idealPrice} onChange={(e) => setBrief({ idealPrice: e.target.value.replace(/[^0-9]/g, "") })} inputMode="numeric" />
            </label>
          </div>
          <label className="field">
            Minimum condition
            <select className="select" value={brief.minCondition} onChange={(e) => setBrief({ minCondition: e.target.value as Condition | "" })}>
              <option value="">Any</option>
              {[...CONDITIONS].reverse().map((c) => (
                <option key={c} value={c}>
                  {CONDITION_LABEL[c]}
                </option>
              ))}
            </select>
          </label>
          <label className="check">
            <input type="checkbox" checked={brief.canPickup} onChange={(e) => setBrief({ canPickup: e.target.checked })} />
            I can pick up near {town}
          </label>
          {brief.canPickup && (
            <label className="field">
              Max pickup distance (miles)
              <input className="input" value={brief.maxDistance} onChange={(e) => setBrief({ maxDistance: e.target.value.replace(/[^0-9]/g, "") })} />
            </label>
          )}
          <label className="check">
            <input type="checkbox" checked={brief.canShip} onChange={(e) => setBrief({ canShip: e.target.checked })} />
            Shipping is fine
          </label>
          <label className="field">
            Must-haves
            <input className="input" value={brief.mustHave} onChange={(e) => setBrief({ mustHave: e.target.value })} />
          </label>
          <label className="field">
            Deal-breakers
            <input className="input" value={brief.avoid} onChange={(e) => setBrief({ avoid: e.target.value })} />
          </label>
          <button className="btn primary block" disabled={running || !brief.want.trim()} onClick={() => run(briefToMessage({ ...brief, town }))}>
            {started ? "Send as a new request" : "Start shopping"}
          </button>
          {started && (
            <button className="btn ghost block small" disabled={running} onClick={newSearch}>
              New search (clears Scout's conversations)
            </button>
          )}
        </div>
        <div>
          <div className="small bold" style={{ marginBottom: 6 }}>
            Test scenarios
          </div>
          <div className="presets">
            {PRESETS.map((p) => (
              <button key={p.label} disabled={running} onClick={() => setBrief({ ...EMPTY_BRIEF, ...p.brief })}>
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* ---------- transcript ---------- */}
      <section className="stack" style={{ gap: 14 }}>
        <div className="transcript">
          {!started && (
            <div className="panel">
              <h3>How it works</h3>
              <ol className="small" style={{ margin: 0, paddingLeft: 18 }}>
                <li>Fill in the brief (or pick a test scenario) and press Start.</li>
                <li>Scout searches the listings, checks prices against recent sales, and reads the details.</li>
                <li>It messages sellers to ask about condition and terms and to negotiate. You'll see every message.</li>
                <li>It comes back with up to three options. Nothing is bought until you press Confirm.</li>
              </ol>
            </div>
          )}
          {session.entries.map((e, i) => (
            <EntryView key={i} entry={e} threads={threads} />
          ))}
          {running && (
            <div className="small muted">
              <span className="dots">{status || "Working"}</span>
            </div>
          )}
          <div ref={endRef} />
        </div>
        {started && (
          <form
            className="composer"
            onSubmit={(e) => {
              e.preventDefault();
              if (followup.trim()) {
                run(followup.trim());
                setFollowup("");
              }
            }}
          >
            <textarea
              className="textarea"
              placeholder="Reply to Scout: e.g. 'Try to get the first one $20 lower' or 'Look for a stand too'"
              value={followup}
              onChange={(e) => setFollowup(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  (e.currentTarget.form as HTMLFormElement).requestSubmit();
                }
              }}
            />
            <button className="btn brand" disabled={running || !followup.trim()}>
              Send
            </button>
          </form>
        )}
      </section>

      {/* ---------- negotiations ---------- */}
      <aside className="stack" style={{ gap: 14 }}>
        <div>
          <h3 style={{ marginBottom: 4 }}>Negotiations</h3>
          <div className="small muted">Live conversations Scout is having for you.</div>
        </div>
        <div className="negot">
          {agentThreads.length === 0 && <div className="small faint">None yet.</div>}
          {agentThreads.map((t) => (
            <NegotiationCard key={t.key} thread={t} />
          ))}
        </div>
        <div className="panel small">
          <div className="bold" style={{ marginBottom: 4 }}>
            Run cost
          </div>
          <div className="spread">
            <span className="muted">Agent model</span>
            <span>${session.spend.agentUsd.toFixed(4)}</span>
          </div>
          <div className="spread">
            <span className="muted">Seller simulator</span>
            <span>${session.spend.sellerUsd.toFixed(4)}</span>
          </div>
          <div className="spread">
            <span className="muted">Agent calls / seller msgs</span>
            <span>
              {session.spend.calls} / {session.spend.sellerMessages}
            </span>
          </div>
          <div className="spread">
            <span className="muted">Tokens</span>
            <span>{session.spend.tokens.toLocaleString()}</span>
          </div>
        </div>
      </aside>
    </div>
  );
}

function toolStatus(name: string, args: any): string {
  switch (name) {
    case "search_listings":
      return `Searching "${args?.query ?? ""}"…`;
    case "get_listing":
      return "Reading a listing…";
    case "price_check":
      return "Checking recent sold prices…";
    case "message_seller":
      return args?.offer_price != null ? `Sending an offer of $${args.offer_price}…` : "Messaging a seller…";
    case "present_options":
      return "Putting together your options…";
    default:
      return "Working…";
  }
}

function EntryView({ entry: e, threads }: { entry: Entry; threads: Record<string, Thread> }) {
  if (e.kind === "user") return <div className="usermsg">{e.text}</div>;
  if (e.kind === "assistant") return <div className="agentmsg">{e.text}</div>;
  if (e.kind === "error") return <div className="notice bad">{e.message}</div>;
  if (e.kind === "options") return <OptionsView summary={e.summary} options={e.options} threads={threads} />;
  return <ToolLine entry={e} threads={threads} />;
}

function ToolLine({ entry: e, threads }: { entry: Extract<Entry, { kind: "tool" }>; threads: Record<string, Thread> }) {
  const r = e.result;
  const a = e.args ?? {};
  let line: React.ReactNode = e.name;
  let cls = "toolline";
  if (e.name === "search_listings") {
    const filters = [a.category, a.max_price && `≤$${a.max_price}`, a.min_condition && `${a.min_condition}+`, a.fulfillment !== "any" && a.fulfillment, a.max_distance_miles && `≤${a.max_distance_miles}mi`]
      .filter(Boolean)
      .join(", ");
    line = (
      <>
        <span className="tl">Search</span><b>"{a.query}"</b>
        {filters ? ` (${filters})` : ""} {r ? `→ ${r.results?.length ?? 0} results` : "…"}
      </>
    );
  } else if (e.name === "get_listing") {
    line = <><span className="tl">Read</span>{r?.title ?? a.listing_id}</>;
  } else if (e.name === "price_check") {
    line = (
      <>
        <span className="tl">Price</span>{r?.product ?? "…"}
        {r?.typical_used_base_config
          ? ` (used: like new ${money(r.typical_used_base_config.like_new)}, good ${money(r.typical_used_base_config.good)}, fair ${money(r.typical_used_base_config.fair)})`
          : ""}
      </>
    );
  } else if (e.name === "message_seller") {
    const sellerName = threads[`agent:${a.listing_id}`]?.snap?.sellerName ?? "seller";
    cls = r?.deal ? "toolline deal" : "toolline msg";
    line = (
      <>
        <span className="tl">Message</span>To <b>{sellerName}</b>
        {a.offer_price != null ? ` [offer ${money(a.offer_price)} ${a.fulfillment ?? ""}]` : ""}: "{a.message}"
        {r && (
          <div style={{ marginTop: 4, color: "var(--ink)" }}>
            ↳ {r.error ? <span style={{ color: "var(--bad)" }}>{r.error}</span> : <>"{r.seller_reply}"</>}
            {r.counter_offer ? <b> [counter {money(r.counter_offer.price)} {r.counter_offer.fulfillment}]</b> : null}
            {r.deal ? <b> [accepted {money(r.deal.price)}]</b> : null}
            {r.seller_action === "sold" ? <b> [sold]</b> : null}
          </div>
        )}
      </>
    );
  } else if (e.name === "present_options") {
    line = <><span className="tl">Present</span>Presented {r?.presented ?? "…"} options{r?.corrections ? ` (platform corrected: ${r.corrections.join("; ")})` : ""}</>;
  }
  return (
    <details className={cls}>
      <summary>{line}</summary>
      <pre>{JSON.stringify({ args: e.args, result: e.result }, null, 2)}</pre>
    </details>
  );
}

function OptionsView({ summary, options, threads }: { summary: string; options: PresentedOption[]; threads: Record<string, Thread> }) {
  const [town] = useTown();
  const [orders] = useOrders();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");

  async function acceptCounter(listingId: string) {
    const t = threads[`agent:${listingId}`];
    if (!t?.counter) return;
    setBusy(listingId);
    setErr("");
    try {
      const res = await fetch("/api/seller", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingId, thread: t, message: "Great, we'll take it at your price.", offer: t.counter }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      saveThread(data.thread);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="stack">
      <div className="bold">Scout's options</div>
      {summary && <div className="small muted">{summary}</div>}
      <div className="options">
        {options.map((o, i) => {
          if (!o.snap) return null;
          const l = { ...o.snap, id: o.listing_id };
          const t = threads[`agent:${l.id}`];
          const deal = t?.deal;
          const order = orders.find((x) => x.listingId === l.id);
          const counter = !deal ? t?.counter : null;
          const status = deal ? "deal_agreed" : o.status;
          const price = deal ? deal.price : counter ? counter.price : o.price;
          const total = deal ? deal.total : price + (o.fulfillment === "ship" ? l.shipCost : 0);
          return (
            <div key={o.listing_id} className={`option ${i === 0 ? "best" : ""}`}>
              <ItemImage listing={l} size={96} />
              <div className="stack" style={{ gap: 4 }}>
                <div className="rank">{i === 0 ? "Top pick" : `Option ${i + 1}`}</div>
                <Link href={`/item/${l.id}`} className="bold">
                  {l.title}
                </Link>
                <div className="row wrap small">
                  {status === "deal_agreed" ? (
                    <span className="pill good">Seller accepted</span>
                  ) : status === "counter_offer" ? (
                    <span className="pill warn">Seller's counter</span>
                  ) : (
                    <span className="pill">Asking price</span>
                  )}
                  <span className="pill">{CONDITION_LABEL[l.condition]}</span>
                  <span className="pill">{o.fulfillment === "pickup" ? `Pickup · ${l.town} (${milesBetween(town, l.town)} mi)` : `Shipped (+${money(l.shipCost)})`}</span>
                </div>
                <div className="small">{o.why}</div>
                {o.concerns && <div className="small" style={{ color: "var(--warn)" }}><b>Concerns:</b> {o.concerns}</div>}
                <div className="tiny faint">Platform check: {o.verified}</div>
              </div>
              <div className="stack" style={{ alignItems: "flex-end", gap: 6, minWidth: 150 }}>
                <div className="lprice">{money(price)}</div>
                {price < l.price && <div className="small muted" style={{ textDecoration: "line-through" }}>{money(l.price)}</div>}
                <div className="tiny muted">Total {money(total)}</div>
                {order ? (
                  <span className="pill good">Purchased</span>
                ) : deal ? (
                  <button
                    className="btn primary small"
                    onClick={() => placeOrder({ listingId: l.id, price: deal.price, fulfillment: deal.fulfillment, total: deal.total, via: "agent", snap: o.snap })}
                  >
                    Confirm purchase
                  </button>
                ) : counter ? (
                  <button className="btn small" disabled={busy === l.id} onClick={() => acceptCounter(l.id)}>
                    {busy === l.id ? "…" : `Accept ${money(counter.price)}`}
                  </button>
                ) : (
                  <Link href={`/item/${l.id}`} className="btn small ghost">
                    View listing
                  </Link>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {err && <div className="notice bad small">{err}</div>}
    </div>
  );
}

function NegotiationCard({ thread }: { thread: Thread }) {
  const l = thread.snap;
  const [open, setOpen] = useState(false);
  if (!l) return null;
  const s = { name: l.sellerName };
  return (
    <div className="card">
      <div className="spread" style={{ cursor: "pointer" }} onClick={() => setOpen((v) => !v)}>
        <div className="grow">
          <div className="small bold" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {l.title}
          </div>
          <div className="tiny muted">
            {s.name} · asking {money(l.price)} · {thread.messages.filter((m) => m.from === "buyer").length} msgs
          </div>
        </div>
        <StatusPill thread={thread} />
      </div>
      {open && (
        <div style={{ marginTop: 10, maxHeight: 340, overflowY: "auto" }}>
          <ThreadView thread={thread} sellerName={s.name} />
        </div>
      )}
    </div>
  );
}
