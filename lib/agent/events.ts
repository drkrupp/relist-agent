// The contract between the agent (server) and the UI: the NDJSON events that
// /api/agent streams. Types only, so client components can import it.
// Changing a shape here is a cross-team change (agent + UI): see CONTRIBUTING.md.
import type { Usage } from "../llm";
import type { ListingSnap, Thread } from "../types";
import type { Brief } from "./brief";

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
