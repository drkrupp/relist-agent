import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { Msg, Thread } from "./types";

// Threads live in the browser (localStorage) and come back with every request,
// so the server signs each thread it returns and accepts only threads with a
// valid signature. Without this a client could forge a seller's counter, an
// earlier "my lowest is $300" message or an accepted deal, and steer the
// seller simulator (red-team findings S2/S3, A1-A3 in docs/redteam.md).
//
// Key: THREAD_SECRET, else SESSION_SECRET, else derived from the server's LLM
// key (never sent anywhere). Rotating it invalidates threads already stored in
// browsers; those conversations then have to start over.

function key(): Buffer {
  const k = process.env.THREAD_SECRET?.trim() || process.env.SESSION_SECRET?.trim();
  if (k) return Buffer.from(k);
  return createHash("sha256")
    .update(`relist-thread:${process.env.PARLEY_API_KEY ?? "local-dev"}`)
    .digest();
}

const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** The parts of a thread that matter, in a fixed order. `snap` is excluded: the server rebuilds it. */
function canonical(t: Thread): string {
  const offer = (o: Msg["offer"] | Thread["counter"]) => (o ? [n(o.price), o.fulfillment] : null);
  return JSON.stringify([
    t.key,
    t.listingId,
    t.by,
    t.status,
    offer(t.counter),
    t.deal ? [n(t.deal.price), t.deal.fulfillment, n(t.deal.shipCost), n(t.deal.total)] : null,
    t.messages.map((m) => [m.from, m.text, offer(m.offer), m.action ?? null, n(m.ts)]),
  ]);
}

function mac(t: Thread): string {
  return createHmac("sha256", key()).update(canonical(t)).digest("base64url");
}

export function signThread(t: Thread): Thread {
  const { sig: _old, ...rest } = t;
  return { ...rest, sig: mac(rest as Thread) };
}

/** True if the thread has the expected shape and an untampered signature. Never throws. */
export function verifyThread(raw: unknown): raw is Thread {
  try {
    const t = raw as Thread;
    if (!t || typeof t !== "object" || typeof t.sig !== "string" || !Array.isArray(t.messages)) return false;
    if (typeof t.key !== "string" || typeof t.listingId !== "string" || (t.by !== "human" && t.by !== "agent")) return false;
    if (!t.messages.every((m) => m && (m.from === "buyer" || m.from === "seller") && typeof m.text === "string")) return false;
    const want = Buffer.from(mac(t));
    const got = Buffer.from(t.sig);
    return want.length === got.length && timingSafeEqual(want, got);
  } catch {
    return false;
  }
}
