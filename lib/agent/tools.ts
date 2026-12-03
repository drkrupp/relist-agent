import "server-only";
import type { Brief } from "./brief";
import { getFamily, soldFor } from "../data/comps";
import { getListing, LISTINGS } from "../data/listings";
import { getSeller } from "../data/sellers";
import { milesBetween } from "../geo";
import type { Usage } from "../llm";
import { hitSummary, searchListings } from "../search";
import { newThread, offerTotal, sellerRespond } from "../seller-sim";
import { CATEGORIES, CONDITIONS, type Condition, type ListingSnap, type Offer, snapOf, type Thread, threadKey } from "../types";

// The agent's tools: the analogue of the homework's tools.py. Each has a JSON
// schema the model sees and an implementation that talks to the platform.

export type AgentEvent =
  | { type: "status"; text: string }
  | { type: "brief"; brief: Brief }
  | { type: "assistant"; text: string }
  | { type: "tool_call"; id: string; name: string; args: any }
  | { type: "tool_result"; id: string; name: string; result: any }
  | { type: "thread"; thread: Thread }
  | { type: "options"; summary: string; options: PresentedOption[] }
  | { type: "error"; message: string }
  | { type: "done"; input: any[]; usage: { agent: Usage; sellers: Usage }; messagesLeft: number };

export interface PresentedOption {
  listing_id: string;
  status: "deal_agreed" | "counter_offer" | "asking_price";
  price: number;
  fulfillment: "pickup" | "ship";
  total: number;
  why: string;
  concerns: string;
  verified: string; // what the platform confirms about the status
  snap: ListingSnap; // for rendering the card without the listings database
}

export interface ToolContext {
  town: string;
  maxBudget: number | null;
  threads: Record<string, Thread>;
  messagesLeft: number;
  sellerUsage: Usage;
  emit: (e: AgentEvent) => void;
  presented: boolean;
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
        sort: { type: "string", enum: ["relevance", "price_asc", "newest", "distance"] },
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
            required: ["listing_id", "status", "price", "fulfillment", "why", "concerns"],
            properties: {
              listing_id: { type: "string" },
              status: { type: "string", enum: ["deal_agreed", "counter_offer", "asking_price"] },
              price: { type: "number", description: "Item price for this option, excluding shipping." },
              fulfillment: { type: "string", enum: ["pickup", "ship"] },
              why: { type: "string" },
              concerns: { type: "string", description: "Defects, risks, logistics. Empty string if none." },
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
      return { results: hits.map(hitSummary) };
    }

    case "get_listing": {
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
      }
      const message = String(args.message ?? "").trim();
      if (!message) return { error: "Message is empty." };
      ctx.messagesLeft -= 1;
      const updated = await sellerRespond(thread, message, offer, ctx.sellerUsage);
      ctx.threads[key] = updated;
      ctx.emit({ type: "thread", thread: updated });
      const reply = updated.messages[updated.messages.length - 1];
      return {
        seller_reply: reply.text,
        seller_action: reply.action,
        counter_offer: reply.offer ? { price: reply.offer.price, fulfillment: reply.offer.fulfillment } : null,
        deal: updated.deal ?? null,
        status: updated.status,
        messages_left: ctx.messagesLeft,
      };
    }

    case "present_options": {
      if (ctx.presented) return { error: "Options were already presented." };
      const options: PresentedOption[] = [];
      const problems: string[] = [];
      for (const o of (args.options ?? []).slice(0, 3)) {
        const l = getListing(o.listing_id);
        if (!l) {
          problems.push(`unknown listing ${o.listing_id}`);
          continue;
        }
        const t = ctx.threads[threadKey("agent", l.id)];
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
          verified = t?.status === "unavailable" ? "Seller says it is no longer available." : "Not negotiated.";
        }
        const shipFee = fulfillment === "ship" ? l.shipCost : 0;
        options.push({
          listing_id: l.id, status, price, fulfillment, total: price + shipFee, why: o.why ?? "", concerns: o.concerns ?? "", verified,
          snap: snapOf(l, getSeller(l.sellerId).name),
        });
      }
      ctx.presented = true;
      ctx.emit({ type: "options", summary: String(args.summary ?? ""), options });
      return {
        presented: options.length,
        corrections: problems.length ? problems : null,
        next: "Now write a 2-4 sentence summary for the buyer and stop.",
      };
    }

    default:
      return { error: `Unknown tool ${name}` };
  }
}
