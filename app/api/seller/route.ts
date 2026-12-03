import { getListing } from "@/lib/data/listings";
import { emptyUsage, LLMError } from "@/lib/llm";
import { addSpend, checkLlmLimits } from "@/lib/ratelimit";
import { newThread, sellerRespond } from "@/lib/seller-sim";
import { verifyThread } from "@/lib/thread-sig";
import type { Offer, Thread } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

// A human buyer (you, testing the platform) messages a simulated seller.
// The thread lives in the browser; the server is stateless.
export async function POST(req: Request) {
  const limited = await checkLlmLimits(req, "seller");
  if (limited) return limited;
  try {
    const body = (await req.json()) as { listingId: string; thread?: Thread | null; message: string; offer?: Offer | null };
    const listing = getListing(body.listingId);
    if (!listing) return Response.json({ error: "Unknown listing" }, { status: 404 });
    const message = (body.message ?? "").toString().slice(0, 2000).trim();
    const offer = sanitizeOffer(body.offer);
    if (!message && !offer) return Response.json({ error: "Write a message or make an offer." }, { status: 400 });
    // The thread comes back from the browser: accept it only if the server signed it
    // (no forged counters, deals or seller messages; red-team A1-A3, malformed threads).
    let thread: Thread;
    if (body.thread == null) {
      thread = newThread("human", listing.id);
    } else if (verifyThread(body.thread) && body.thread.listingId === listing.id && body.thread.by === "human" && body.thread.key === `human:${listing.id}`) {
      thread = body.thread;
    } else {
      return Response.json(
        { error: "This conversation can't be verified (it may be from an older version of the site). Clear it in Messages and start again." },
        { status: 409 },
      );
    }
    const usage = emptyUsage();
    const updated = await sellerRespond(thread, message || `Offer: $${offer!.price}`, offer, usage);
    await addSpend(usage.usd); // counts toward the daily cap
    return Response.json({ thread: updated, usage });
  } catch (e: any) {
    const status = e instanceof LLMError ? 502 : 500;
    return Response.json({ error: e?.message ?? String(e) }, { status });
  }
}

function sanitizeOffer(o: any): Offer | null {
  if (!o) return null;
  const price = Math.round(Number(o.price));
  if (!Number.isFinite(price) || price <= 0) return null;
  return { price, fulfillment: o.fulfillment === "ship" ? "ship" : "pickup" };
}
