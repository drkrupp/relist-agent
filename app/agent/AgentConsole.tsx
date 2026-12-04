"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ItemImage } from "@/components/ItemImage";
import { KEYS, placeOrder, readStored, saveThread, useOrders, useThreads, useTown, writeStored } from "@/components/store";
import { StatusPill, ThreadView } from "@/components/ThreadView";
import { type Brief, isBrief } from "@/lib/agent/brief";
import type { PresentedOption } from "@/lib/agent/events";
import { milesBetween } from "@/lib/geo";
import { CONDITION_LABEL, money, type Thread } from "@/lib/types";
import { EXAMPLES } from "./presets";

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
  brief: Brief | null;
  spend: Spend;
}

const EMPTY_SPEND: Spend = { agentUsd: 0, sellerUsd: 0, tokens: 0, calls: 0, sellerMessages: 0 };
const EMPTY_SESSION: Session = { input: null, entries: [], brief: null, spend: EMPTY_SPEND };

export function AgentConsole() {
  const [town, setTown, townLoaded] = useTown();
  const [threads] = useThreads();
  const [session, setSession] = useState<Session>(EMPTY_SESSION);
  const [loaded, setLoaded] = useState(false);
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState("");
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const saved = readStored<Session | null>(KEYS.agent, null);
    if (saved) setSession({ ...EMPTY_SESSION, ...saved, brief: isBrief(saved.brief) ? saved.brief : null });
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) writeStored(KEYS.agent, session);
  }, [session, loaded]);
  // One location on screen (red team: the "Buying near" picker said Cambridge while Scout
  // searched near Somerville). When Scout reads a town from the buyer's words, the picker
  // follows it (see the "brief" event below); when the buyer changes the picker, Scout's
  // brief follows the picker, and the next request uses it.
  useEffect(() => {
    if (!loaded || !townLoaded) return;
    setSession((s) => (s.brief?.town && s.brief.town !== town ? { ...s, brief: { ...s.brief, town } } : s));
  }, [town, loaded, townLoaded]);
  useEffect(() => {
    if (running) endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [session.entries.length, running]);

  const agentThreads = Object.values(threads).filter((t) => t.by === "agent" && t.messages.length);
  const push = (e: Entry) => setSession((s) => ({ ...s, entries: [...s.entries, e] }));

  async function run(message: string) {
    if (running || !message.trim()) return;
    setRunning(true);
    setStatus("Starting…");
    setDraft("");
    push({ kind: "user", text: message });
    const allThreads = readStored<Record<string, Thread>>(KEYS.threads, {});
    const mine = Object.fromEntries(Object.entries(allThreads).filter(([, t]) => t.by === "agent"));
    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: session.input, message, town, brief: session.brief, threads: mine }),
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
      case "brief":
        setSession((s) => ({ ...s, brief: e.brief }));
        if (e.brief?.town) setTown(e.brief.town); // the "Buying near" picker shows where Scout is searching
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
    setSession(EMPTY_SESSION);
    setDraft("");
  }

  const started = session.entries.length > 0;

  return (
    <div className="agentlayout">
      {/* ---------- brief ---------- */}
      <aside className="stack" style={{ gap: 14 }}>
        <div>
          <h2 style={{ marginBottom: 2 }}>Scout</h2>
          <div className="small muted">Your buyer agent. Tell it what you want in your own words. It searches, questions sellers, negotiates, and brings back options.</div>
        </div>
        {session.brief ? (
          <BriefCard brief={session.brief} town={town} />
        ) : (
          <div className="panel small muted">
            Describe what you want in one message: the item, your budget, where you are, and anything that matters (condition, size, must-haves). Scout works out the rest and shows you what it understood.
          </div>
        )}
        {started && (
          <button className="btn ghost block small" disabled={running} onClick={newSearch}>
            New search (clears Scout's conversations)
          </button>
        )}
        <div>
          <div className="small bold" style={{ marginBottom: 6 }}>
            Try an example
          </div>
          <div className="presets">
            {EXAMPLES.map((p) => (
              <button
                key={p.label}
                disabled={running}
                title={p.prompt}
                onClick={() => {
                  setDraft(p.prompt);
                  boxRef.current?.focus();
                }}
              >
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
                <li>Tell Scout what you're looking for below, or pick an example. One message is enough.</li>
                <li>Scout reads it into a brief (shown on the left) and asks if something essential is missing.</li>
                <li>It searches the listings, checks prices against recent sales, and messages sellers to ask questions and negotiate. You'll see every message.</li>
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
        <form
          className="composer"
          onSubmit={(e) => {
            e.preventDefault();
            run(draft.trim());
          }}
        >
          <textarea
            ref={boxRef}
            className="textarea"
            style={started ? undefined : { minHeight: 96 }}
            placeholder={
              started
                ? "Reply to Scout: e.g. 'actually I can go up to $300' or 'try to get the first one $20 lower'"
                : "e.g. Looking for a Switch OLED for my kid, under $280. I'm in Somerville and can drive 10 miles. Both Joy-Cons have to work."
            }
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                (e.currentTarget.form as HTMLFormElement).requestSubmit();
              }
            }}
          />
          <button className="btn brand" disabled={running || !draft.trim()}>
            {started ? "Send" : "Start"}
          </button>
        </form>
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

/** "What I understood": the extracted brief. Faded chips are defaults the buyer didn't state. */
function BriefCard({ brief: b, town }: { brief: Brief; town: string }) {
  const chips: { text: string; assumed: boolean }[] = [];
  chips.push(b.max_budget != null ? { text: `Up to ${money(b.max_budget)} total`, assumed: false } : { text: "No max budget", assumed: true });
  if (b.ideal_price != null) chips.push({ text: `Ideally ${money(b.ideal_price)}`, assumed: false });
  chips.push(b.min_condition ? { text: `${CONDITION_LABEL[b.min_condition]} or better`, assumed: false } : { text: "Any working condition", assumed: true });
  chips.push({ text: `Near ${b.town ?? town}`, assumed: !b.town });
  const dist = b.max_distance_miles != null ? ` ≤ ${b.max_distance_miles} mi` : "";
  if (b.pickup_ok === false) chips.push({ text: "Shipping only", assumed: false });
  else if (b.shipping_ok === false) chips.push({ text: `Pickup only${dist}`, assumed: false });
  else chips.push({ text: `Pickup${dist} or shipping`, assumed: b.pickup_ok == null && b.shipping_ok == null && !dist });

  return (
    <div className="panel stack" style={{ gap: 8 }}>
      <div className="tiny muted bold">WHAT I UNDERSTOOD</div>
      <div className="bold">{b.item ?? <span className="faint">Item not given yet</span>}</div>
      <div className="row wrap" style={{ gap: 6 }}>
        {chips.map((c) => (
          <span
            key={c.text}
            className={c.assumed ? "pill" : "pill info"}
            style={c.assumed ? { opacity: 0.6 } : undefined}
            title={c.assumed ? "Not stated: assumed" : undefined}
          >
            {c.text}
          </span>
        ))}
      </div>
      {b.must_haves.length > 0 && (
        <div className="small">
          <span className="bold" style={{ color: "var(--good)" }}>Must have: </span>
          {b.must_haves.join(" · ")}
        </div>
      )}
      {b.deal_breakers.length > 0 && (
        <div className="small">
          <span className="bold" style={{ color: "var(--bad)" }}>Avoid: </span>
          {b.deal_breakers.join(" · ")}
        </div>
      )}
      {b.notes && <div className="small muted">{b.notes}</div>}
      <div className="tiny faint">Not right? Just tell Scout, e.g. "actually up to $300" or "I can't pick up".</div>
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
    line = r?.error ? (
      <><span className="tl">Present</span>Sent back to Scout: {r.error}</>
    ) : (
      <><span className="tl">Present</span>Presented {r?.presented ?? "…"} options{r?.corrections ? ` (platform corrected: ${r.corrections.join("; ")})` : ""}</>
    );
  }
  // A one-line summary only. The raw tool arguments and results are not shown to users;
  // for debugging, they are in the /api/agent response in DevTools.
  return <div className={cls}>{line}</div>;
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
