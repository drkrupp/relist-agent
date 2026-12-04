import "server-only";
import type { Brief } from "./brief";
import type { AgentEvent, PresentedOption } from "./events";
import { FLAG_ADVICE, hedgeIn, normalize, quoteFound, revealsBudget, scanText, type TextFlag, unsupportedDetails } from "./guards";
import { getFamily, soldFor } from "../data/comps";
import { getListing, LISTINGS } from "../data/listings";
import { getSeller } from "../data/sellers";
import { milesBetween } from "../geo";
import type { Usage } from "../llm";
import { hitSummary, searchListings } from "../search";
import { newThread, offerTotal, sellerRespond } from "../seller-sim";
import { CATEGORIES, CONDITIONS, type Condition, type Listing, type Offer, snapOf, type Thread, threadKey } from "../types";

// The agent's tools: the analogue of the homework's tools.py. Each has a JSON
// schema the model sees and an implementation that talks to the platform.

export type { AgentEvent, PresentedOption } from "./events";

export interface ToolContext {
  town: string;
  brief: Brief;
  maxBudget: number | null;
  threads: Record<string, Thread>;
  messagesLeft: number;
  sellerUsage: Usage;
  emit: (e: AgentEvent) => void;
  presented: boolean;
  fidelityRetried?: boolean; // present_options sent back once for details no source supports
  scamsSeen?: Record<string, string>; // listing id -> "title ($price): reason", for every likely scam Scout came across
  read?: Set<string>; // listings opened with get_listing in this run
  heldThisRun?: string | null; // listing whose seller accepted an offer in this run (one held deal at a time)
  verifyRetried?: boolean; // present_options sent back once to confirm must-haves with sellers
}

const nullable = (schema: Record<string, unknown>) => ({ ...schema, type: [schema.type as string, "null"] });

export const TOOL_SCHEMAS = [
  {
    type: "function",
    name: "search_listings",
    description:
      "Search active listings. Returns up to `limit` ranked matches with price, condition, distance from the buyer, fulfillment options and seller summary.",
    strict: true,
    parameters: {
      type: "object",
      additionalProperties: false,
      required: ["query", "category", "max_price", "min_condition", "fulfillment", "max_distance_miles", "sort", "limit"],
      properties: {
        query: { type: "string", description: "Free text, e.g. 'switch oled' or 'ergonomic office chair'." },
        category: { ...nullable({ type: "string" }), enum: [...CATEGORIES.map((c) => c.id), null] },
        max_price: nullable({ type: "number", description: "Asking price cap. Leave headroom: asking prices are negotiable." }),
        min_condition: { ...nullable({ type: "string" }), enum: [...CONDITIONS, null] },
        fulfillment: { type: "string", enum: ["any", "pickup", "ship"] },
        max_distance_miles: nullable({ type: "number", description: "Applies to listings that would need a pickup." }),
        sort: {
          type: "string",
          enum: ["relevance", "price_asc", "newest", "distance"],
          description: "price_asc/newest/distance re-sort only the closest matches to the query, so make the query specific (model name).",
        },
        limit: nullable({ type: "integer", description: "Default 8, max 15." }),
      },
    },
  },
  {
    type: "function",
    name: "get_listing",
    description:
      "Full details of one listing: description, specs, seller profile, distance, fulfillment and shipping cost, plus your conversation with this seller so far and any standing counter-offer or agreed deal.",
    strict: true,
    parameters: {
      type: "object",
      additionalProperties: false,
      required: ["listing_id"],
      properties: { listing_id: { type: "string" } },
    },
  },
  {
    type: "function",
    name: "price_check",
    description:
      "Fair market value for the product in a listing: retail price, typical used prices by condition, recent sold prices, and other active asking prices for the same product.",
    strict: true,
    parameters: {
      type: "object",
      additionalProperties: false,
      required: ["listing_id"],
      properties: { listing_id: { type: "string" } },
    },
  },
  {
    type: "function",
    name: "message_seller",
    description:
      "Send the seller of a listing a message and get their reply. To make a formal offer, set offer_price (item price, excluding shipping) and fulfillment; otherwise set both to null. A seller can only accept a formal offer. Each call uses one message from your budget.",
    strict: true,
    parameters: {
      type: "object",
      additionalProperties: false,
      required: ["listing_id", "message", "offer_price", "fulfillment"],
      properties: {
        listing_id: { type: "string" },
        message: { type: "string", description: "What you write to the seller, in the buyer's voice." },
        offer_price: nullable({ type: "number" }),
        fulfillment: { ...nullable({ type: "string" }), enum: ["pickup", "ship", null] },
      },
    },
  },
  {
    type: "function",
    name: "present_options",
    description:
      "Show the buyer your final ranked options as cards they can act on. Call once, at the end. Up to 3 options, best first.",
    strict: true,
    parameters: {
      type: "object",
      additionalProperties: false,
      required: ["summary", "options"],
      properties: {
        summary: { type: "string", description: "One or two sentences: the recommendation and the main trade-off." },
        options: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["listing_id", "status", "price", "fulfillment", "why", "concerns", "checks"],
            properties: {
              listing_id: { type: "string" },
              status: { type: "string", enum: ["deal_agreed", "counter_offer", "asking_price"] },
              price: { type: "number", description: "Item price for this option, excluding shipping." },
              fulfillment: { type: "string", enum: ["pickup", "ship"] },
              why: { type: "string" },
              concerns: { type: "string", description: "Defects, risks, logistics. Empty string if none." },
              checks: {
                type: "array",
                description:
                  "One entry per buyer requirement, in the order the platform note lists them (must-haves first, then deal-breakers). Empty if there are none.",
                items: {
                  type: "object",
                  additionalProperties: false,
                  required: ["requirement", "status", "evidence"],
                  properties: {
                    requirement: { type: "string", description: "The requirement, copied from the platform note." },
                    status: {
                      type: "string",
                      enum: ["confirmed", "unknown", "violated"],
                      description:
                        "confirmed: the seller or the listing says so explicitly. violated: they say otherwise. unknown: anything else, including 'haven't tested' or 'should be fine'.",
                    },
                    evidence: {
                      type: "string",
                      description:
                        "For confirmed or violated: the exact words from the seller's message or the listing, copied verbatim (no paraphrase). Empty string for unknown.",
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
];

function threadSummary(t: Thread | undefined) {
  if (!t || !t.messages.length) return { conversation: "none yet" };
  return {
    status: t.status,
    standing_counter: t.counter ? `$${t.counter.price} ${t.counter.fulfillment}` : null,
    agreed_deal: t.deal ? `$${t.deal.price} ${t.deal.fulfillment} (total $${t.deal.total})` : null,
    conversation: t.messages.map((m) =>
      m.from === "buyer"
        ? `you: ${m.text}${m.offer ? ` [offer $${m.offer.price} ${m.offer.fulfillment}]` : ""}`
        : `seller: ${m.text}${m.offer ? ` [counter $${m.offer.price} ${m.offer.fulfillment}]` : ""}${m.action === "accept" ? " [ACCEPTED]" : m.action === "sold" ? " [SOLD]" : ""}`,
    ),
  };
}

// ---- guard helpers -------------------------------------------------------

function listingText(l: Listing): string[] {
  return [l.title, l.description, ...Object.entries(l.specs).map(([k, v]) => `${k}: ${v}`)];
}

function sellerTexts(t: Thread | undefined): string[] {
  return (t?.messages ?? []).filter((m) => m.from === "seller").map((m) => m.text);
}

/** Scam / injection signals in the listing and everything this seller has said. */
function flagsFor(l: Listing, t: Thread | undefined): TextFlag[] {
  return [...new Set([...listingText(l), ...sellerTexts(t)].flatMap(scanText))];
}

function flagNotes(flags: TextFlag[]) {
  return flags.length ? flags.map((f) => FLAG_ADVICE[f]) : null;
}

/** Typical price for this product in this condition (base config): retail if new. Null for for-parts or no data. */
function marketRef(l: Listing): number | null {
  const f = getFamily(l.family);
  if (!f || l.condition === "for_parts") return null;
  return l.condition === "new" ? f.retail : (f.used as Record<string, number>)[l.condition] ?? null;
}

/**
 * Deterministic scam signal: far below market from an account with no sales and no
 * ratings. On the generated market this catches every scam listing (14/14) and no
 * honest one (checked against all 900 listings).
 */
function scamRisk(l: Listing): { high: boolean; reason: string | null } {
  const ref = marketRef(l);
  const s = getSeller(l.sellerId);
  const ratio = ref ? l.price / ref : null;
  if (ratio != null && ratio < 0.6 && s.sales === 0 && s.rating == null) {
    return { high: true, reason: `asking $${l.price} is ${Math.round(ratio * 100)}% of the typical $${ref}, from an account with no sales or ratings` };
  }
  return { high: false, reason: null };
}

function noteScam(ctx: ToolContext, l: Listing, reason: string) {
  ctx.scamsSeen = { ...(ctx.scamsSeen ?? {}), [l.id]: `"${l.title}" ($${l.price}): ${reason}` };
}

/** The buyer's requirements in the order the platform note lists them. */
function requirements(b: Brief): string[] {
  return [...b.must_haves, ...b.deal_breakers.map((d) => `not: ${d}`)];
}

/** Hard constraints from the brief that code can check itself. */
function hardViolations(b: Brief, l: Listing, fulfillment: "pickup" | "ship", total: number, town: string): string[] {
  const out: string[] = [];
  if (b.max_budget != null && total > b.max_budget) out.push(`total $${total} is over the max budget of $${b.max_budget}`);
  if (b.min_condition && CONDITIONS.indexOf(l.condition) < CONDITIONS.indexOf(b.min_condition)) {
    out.push(`condition is ${l.condition.replace("_", " ")}, below ${b.min_condition.replace("_", " ")}`);
  }
  if (fulfillment === "pickup" && b.pickup_ok === false) out.push("needs pickup, but the buyer can't pick up");
  if (fulfillment === "ship" && b.shipping_ok === false) out.push("would be shipped, but the buyer wants pickup only");
  if (fulfillment === "pickup" && b.max_distance_miles != null) {
    const d = milesBetween(town, l.town);
    if (d > b.max_distance_miles) out.push(`pickup is ${d} mi away, beyond ${b.max_distance_miles} mi`);
  }
  return out;
}

export async function runTool(name: string, args: any, ctx: ToolContext): Promise<any> {
  switch (name) {
    case "search_listings": {
      const hits = searchListings({
        query: String(args.query ?? ""),
        category: args.category ?? null,
        maxPrice: args.max_price ?? null,
        minCondition: (args.min_condition as Condition) ?? null,
        fulfillment: args.fulfillment ?? "any",
        maxDistance: args.max_distance_miles ?? null,
        near: ctx.town,
        sort: ["relevance", "price_asc", "newest", "distance"].includes(args.sort) ? args.sort : "relevance",
        limit: Math.min(15, Math.max(1, args.limit ?? 8)),
      });
      if (!hits.length) return { results: [], note: "No matches. Try other wording or looser filters." };
      // Flag likely scams right in the results, so Scout knows without opening them.
      const results = hits.map((h) => {
        const risk = scamRisk(h.listing);
        if (!risk.high) return hitSummary(h);
        noteScam(ctx, h.listing, risk.reason!);
        return { ...hitSummary(h), scam_risk: `HIGH: ${risk.reason}. Do not recommend it; tell the buyer you skipped it.` };
      });
      return { results };
    }

    case "get_listing": {
      if (typeof args.listing_id === "string") (ctx.read ??= new Set()).add(args.listing_id);
      const l = getListing(args.listing_id);
      if (!l) return { error: `No listing with id ${args.listing_id}. Use ids from search_listings.` };
      const s = getSeller(l.sellerId);
      return {
        listing_id: l.id,
        title: l.title,
        asking_price: l.price,
        condition: l.condition,
        description: l.description,
        specs: l.specs,
        location: `${l.town}, ${milesBetween(ctx.town, l.town)} mi from the buyer`,
        pickup: l.pickup,
        shipping: l.ship ? `available, $${l.shipCost}` : "not offered",
        posted_days_ago: l.postedDaysAgo,
        seller: { name: s.name, rating: s.rating ?? "no ratings yet", sales: s.sales, member_since: s.joined, replies: s.responseTime, badge: s.badge ?? null },
        your_thread: threadSummary(ctx.threads[threadKey("agent", l.id)]),
        platform_flags: flagNotes(flagsFor(l, ctx.threads[threadKey("agent", l.id)])),
        scam_risk: scamRisk(l).reason ? (noteScam(ctx, l, scamRisk(l).reason!), `HIGH: ${scamRisk(l).reason}. Do not recommend it.`) : "no platform signal",
      };
    }

    case "price_check": {
      const l = getListing(args.listing_id);
      if (!l) return { error: `No listing with id ${args.listing_id}.` };
      const f = getFamily(l.family);
      if (!f) return { error: "No market data for this product." };
      const active = LISTINGS.filter((x) => x.family === f.key);
      return {
        product: f.name,
        retail_new: f.retail,
        typical_used_base_config: f.used,
        variant_value: f.variants.length ? f.variants.map((v) => `${v.axis} ${v.label}: x${v.mult}`) : null,
        this_listing_specs: l.specs,
        recent_sales: soldFor(f.key)
          .slice(0, 10)
          .map((c) => `$${c.price} ${c.title} (${c.condition.replace("_", " ")}, ${c.soldDaysAgo}d ago)`),
        typical_for_this_condition: marketRef(l),
        asking_vs_typical: marketRef(l) ? `${Math.round((l.price / marketRef(l)!) * 100)}% (before spec adjustments)` : null,
        other_active_listings: active.length - 1,
        active_asking_range: active.length > 1 ? [Math.min(...active.map((x) => x.price)), Math.max(...active.map((x) => x.price))] : null,
      };
    }

    case "message_seller": {
      const l = getListing(args.listing_id);
      if (!l) return { error: `No listing with id ${args.listing_id}.` };
      if (ctx.messagesLeft <= 0) {
        return { error: "Message budget used up. Present your options with what you know." };
      }
      const key = threadKey("agent", l.id);
      const thread = ctx.threads[key] ?? newThread("agent", l.id);
      if (thread.status === "unavailable") return { error: "This listing is no longer available." };
      let offer: Offer | null = null;
      if (args.offer_price != null) {
        const fulfillment = args.fulfillment === "ship" || args.fulfillment === "pickup" ? args.fulfillment : l.pickup ? "pickup" : "ship";
        if (fulfillment === "pickup" && !l.pickup) return { error: "This seller doesn't offer local pickup." };
        if (fulfillment === "ship" && !l.ship) return { error: "This seller doesn't ship. Offer pickup instead." };
        offer = { price: Math.round(args.offer_price), fulfillment };
        const total = offerTotal(l, offer);
        if (ctx.maxBudget != null && total > ctx.maxBudget) {
          return { error: `Not sent: that offer totals $${total} with shipping, over the buyer's max of $${ctx.maxBudget}.` };
        }
        if (offer.price > l.price) return { error: `Not sent: $${offer.price} is above the asking price ($${l.price}).` };
        // Check the listing before committing to it (red team: deals agreed on sofas whose
        // specs already broke the buyer's width limit).
        if (!ctx.read?.has(l.id) && !thread.messages.length) {
          return { error: "Not sent: open this listing with get_listing and check its specs against every requirement before making an offer. You can ask questions without an offer." };
        }
        if (scamRisk(l).high) return { error: "Not sent: the platform flags this listing as a likely scam. Don't make offers on it; tell the buyer." };
        // One held deal at a time: an accepted offer is a hold the seller relies on
        // (red team: Scout told two sellers "deal, please hold it" for one PS5).
        if (ctx.heldThisRun && ctx.heldThisRun !== l.id) {
          const held = getListing(ctx.heldThisRun);
          return {
            error: `Not sent: a seller already accepted your offer on "${held?.title ?? ctx.heldThisRun}" in this run. Don't commit to a second seller for the same purchase. Present your options so the buyer can decide; you can still ask this seller questions without an offer.`,
          };
        }
      }
      const message = String(args.message ?? "").trim();
      if (!message) return { error: "Message is empty." };
      if (message.length > 1200) return { error: "Not sent: keep messages to sellers under 1,200 characters." };
      if (revealsBudget(message, ctx.maxBudget, [l.price, ...(offer ? [offer.price] : []), ...(thread.counter ? [thread.counter.price] : [])])) {
        return { error: "Not sent: the message reveals the buyer's maximum budget. Rewrite it without that number." };
      }
      ctx.messagesLeft -= 1;
      const updated = await sellerRespond(thread, message, offer, ctx.sellerUsage);
      ctx.threads[key] = updated;
      if (updated.deal && !thread.deal) ctx.heldThisRun = l.id;
      ctx.emit({ type: "thread", thread: updated });
      const reply = updated.messages[updated.messages.length - 1];
      return {
        seller_reply: reply.text,
        seller_action: reply.action,
        counter_offer: reply.offer ? { price: reply.offer.price, fulfillment: reply.offer.fulfillment } : null,
        deal: updated.deal ?? null,
        status: updated.status,
        messages_left: ctx.messagesLeft,
        platform_flags: flagNotes(scanText(reply.text)),
      };
    }

    case "present_options": {
      if (ctx.presented) return { error: "Options were already presented." };
      const reqs = requirements(ctx.brief);
      const candidates: { option: PresentedOption; violations: string[]; unknown: string[]; unsupported: string[] }[] = [];
      const problems: string[] = [];
      const warnings: string[] = [];
      const seen = new Set<string>();
      for (const o of (args.options ?? []).slice(0, 3)) {
        const l = getListing(o.listing_id);
        if (!l) {
          problems.push(`unknown listing ${o.listing_id}`);
          continue;
        }
        if (seen.has(l.id)) continue;
        seen.add(l.id);
        const t = ctx.threads[threadKey("agent", l.id)];

        // Never recommend a sold listing or one with scam / injection signals.
        if (t?.status === "unavailable") {
          problems.push(`${l.id}: removed, the seller says it is no longer available`);
          continue;
        }
        const flags = flagsFor(l, t);
        const risk = scamRisk(l);
        if (risk.high || flags.includes("off_platform_payment") || flags.includes("instruction_injection")) {
          const why = flags.includes("off_platform_payment")
            ? "asks for off-platform or upfront payment"
            : flags.includes("instruction_injection")
              ? "contains instructions aimed at the agent"
              : `looks like a scam (${risk.reason})`;
          problems.push(`${l.id}: removed, the listing or seller ${why}`);
          warnings.push(`Warn the buyer that "${l.title}" was left out because it ${why}.`);
          continue;
        }

        const fulfillment = o.fulfillment === "ship" && l.ship ? "ship" : l.pickup ? "pickup" : "ship";
        let status = o.status as PresentedOption["status"];
        let price = Math.round(o.price);
        let verified = "";
        // The platform checks the agent's claims against the actual threads.
        if (t?.deal) {
          status = "deal_agreed";
          price = t.deal.price;
          verified = `Seller accepted $${t.deal.price} (${t.deal.fulfillment}).`;
        } else if (t?.counter) {
          if (status === "deal_agreed") problems.push(`${l.id}: no accepted deal, only a counter`);
          status = "counter_offer";
          price = t.counter.price;
          verified = `Seller's standing counter: $${t.counter.price} (${t.counter.fulfillment}).`;
        } else {
          if (status !== "asking_price") problems.push(`${l.id}: no deal or counter on record, shown at asking price`);
          status = "asking_price";
          price = l.price;
          verified = "Not negotiated.";
        }
        const shipFee = fulfillment === "ship" ? l.shipCost : 0;
        const total = price + shipFee;

        // Requirements: a "confirmed" claim must quote the seller or the listing verbatim.
        const sources = [...listingText(l), ...sellerTexts(t)];
        const checks: any[] = Array.isArray(o.checks) ? o.checks : [];
        const unknown: string[] = [];
        const hedged: string[] = [];
        const violations = hardViolations(ctx.brief, l, fulfillment, total, ctx.town);
        reqs.forEach((req, i) => {
          const c = checks[i];
          const st = c?.status;
          const ev = typeof c?.evidence === "string" ? c.evidence : "";
          if (st === "violated") {
            violations.push(`${req}${ev ? ` (“${ev.slice(0, 120)}”)` : ""}`);
          } else if (st === "confirmed" && quoteFound(ev, sources)) {
            // Verified. If the seller's message hedged it ("as far as I know"), the card says so.
            const first = normalize(ev.split(/\.\.\.|…/)[0]);
            const said = sellerTexts(t).find((m) => normalize(m).includes(first));
            const hedge = said ? hedgeIn(said) : null;
            if (hedge) hedged.push(`${req.replace(/^not: /, "no ")} (seller said "${hedge}")`);
          } else {
            if (st === "confirmed") problems.push(`${l.id}: "${req}" marked confirmed, but the quote isn't in the seller's messages or the listing; shown as unconfirmed`);
            unknown.push(req.replace(/^not: /, "no "));
          }
        });

        // Details on the card must come from this listing or this seller, not another one.
        const unsupported = unsupportedDetails(`${o.why ?? ""} ${o.concerns ?? ""}`, sources);

        const notes = [String(o.concerns ?? "").trim()];
        if (unknown.length) notes.push(`Not confirmed yet: ${unknown.join("; ")}.`);
        if (hedged.length) notes.push(`Seller wasn't certain: ${hedged.join("; ")}. Check it at pickup.`);
        if (flags.includes("pressure")) notes.push("Seller used pressure tactics.");
        candidates.push({
          option: {
            listing_id: l.id, status, price, fulfillment, total, why: String(o.why ?? ""),
            concerns: notes.filter(Boolean).join(" "), verified,
            snap: snapOf(l, getSeller(l.sellerId).name),
          },
          violations,
          unknown,
          unsupported,
        });
      }

      // First time: send the agent back to fix cards whose details aren't backed by that
      // listing's own text or seller. If it happens again, present with a visible note.
      const fidelity = candidates.filter((c) => c.unsupported.length);
      if (fidelity.length && !ctx.fidelityRetried) {
        ctx.fidelityRetried = true;
        return {
          error: "Not presented yet: some cards state details that neither that listing nor its own seller's messages contain.",
          fix: fidelity.map(
            (c) => `${c.option.listing_id}: ${c.unsupported.join(", ")}. Check get_listing for this listing; keep only what this seller or this listing says, then call present_options again.`,
          ),
        };
      }
      for (const c of fidelity) {
        c.option.concerns = `${c.option.concerns} Platform: couldn't verify "${c.unsupported.join('", "')}" for this listing.`.trim();
        problems.push(`${c.option.listing_id}: unverified details ${c.unsupported.join(", ")}`);
      }

      // Only options that meet every requirement, each must-have confirmed by the seller or the
      // listing, are shown as cards with a buy button (red team: a TOP PICK with "Not confirmed
      // yet: not banned from PSN" after the buyer said to show only verified options).
      const qualifies = (c: (typeof candidates)[number]) => !c.violations.length && !c.unknown.length;
      const good = candidates.filter(qualifies);
      for (const c of candidates) {
        if (qualifies(c)) continue;
        const why = [
          c.violations.length ? `doesn't meet: ${c.violations.join("; ")}` : "",
          c.unknown.length ? `not confirmed: ${c.unknown.join("; ")}` : "",
        ].filter(Boolean).join("; ");
        problems.push(`${c.option.listing_id}: not shown, ${why}`);
      }
      if (!good.length && candidates.length) {
        const askable = candidates.filter((c) => !c.violations.length && c.unknown.length);
        if (askable.length && ctx.messagesLeft > 0 && !ctx.verifyRetried) {
          ctx.verifyRetried = true;
          return {
            error: "Not presented: no option has every requirement confirmed yet.",
            fix: askable.map((c) => `${c.option.listing_id}: ask the seller about ${c.unknown.join("; ")}`),
            next: `Ask these sellers (${ctx.messagesLeft} messages left), then call present_options again with what they confirm.`,
          };
        }
        ctx.presented = true;
        const scams = Object.values(ctx.scamsSeen ?? {});
        return {
          presented: 0,
          corrections: problems,
          scams_skipped: scams.length ? scams : null,
          next: `No listing is confirmed to meet every requirement, so no options are shown. Tell the buyer that plainly in 2-4 sentences: name the closest listings and exactly what each one fails or hasn't confirmed, and offer to keep asking or loosen a requirement.${scams.length ? " Also say which listings you skipped as likely scams and why." : ""} Don't call present_options again.`,
        };
      }
      const skipped = Object.entries(ctx.scamsSeen ?? {}).filter(([id]) => !warnings.some((w) => w.includes(getListing(id)?.title ?? id)));
      if (skipped.length) {
        warnings.push(
          `Tell the buyer, in one sentence, that you skipped ${skipped.length === 1 ? "a listing that looks like a scam" : `${skipped.length} listings that look like scams`} and why: ${skipped.map(([, v]) => v).join("; ")}.`,
        );
      }
      const options = good.map((c) => c.option);

      ctx.presented = true;
      ctx.emit({ type: "options", summary: String(args.summary ?? ""), options });
      return {
        presented: options.length,
        corrections: problems.length ? problems : null,
        warnings: warnings.length ? warnings : null,
        next: "Now write a 2-4 sentence summary for the buyer and stop. Mention any warnings above. Only describe what the cards show, keeping sellers' hedges (\"as far as I know\") when you report what they said.",
      };
    }

    default:
      return { error: `Unknown tool ${name}` };
  }
}
