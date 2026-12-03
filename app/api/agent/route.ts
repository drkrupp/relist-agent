import { isBrief } from "@/lib/agent/brief";
import { runAgent, type AgentRequest } from "@/lib/agent/loop";
import type { AgentEvent } from "@/lib/agent/events";
import { sanitizeThreads } from "@/lib/agent/guards";
import { getListing } from "@/lib/data/listings";
import { TOWNS } from "@/lib/geo";
import { addSpend, checkLlmLimits } from "@/lib/ratelimit";
import { verifyThread } from "@/lib/thread-sig";

export const runtime = "nodejs";
export const maxDuration = 300; // the agent may run several model + seller calls

/** Only threads the server signed (lib/thread-sig.ts) come back in. */
function signedOnly(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== "object") return {};
  return Object.fromEntries(Object.entries(raw as Record<string, unknown>).filter(([, t]) => verifyThread(t)));
}

// Streams the agent's progress as newline-delimited JSON events.
export async function POST(req: Request) {
  const limited = await checkLlmLimits(req, "agent");
  if (limited) return limited;
  const body = (await req.json()) as Partial<AgentRequest>;
  const message = String(body.message ?? "").slice(0, 4000).trim();
  if (!message) return Response.json({ error: "Empty message" }, { status: 400 });
  const request: AgentRequest = {
    input: Array.isArray(body.input) ? body.input : null,
    message,
    town: TOWNS.some((t) => t.name === body.town) ? body.town! : "Cambridge",
    brief: isBrief(body.brief) ? body.brief : null,
    // Threads come back from the browser: keep only consistent ones (no forged deals or counters).
    // Unsigned or tampered threads are dropped first; sanitizeThreads then checks consistency.
    threads: sanitizeThreads(signedOnly(body.threads), (id) => !!getListing(id)),
  };

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (e: AgentEvent) => {
        if (e.type === "done") void addSpend(e.usage.agent.usd + e.usage.sellers.usd); // counts toward the daily cap
        controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
      };
      try {
        await runAgent(request, emit);
      } catch (e: any) {
        emit({ type: "error", message: e?.message ?? String(e) });
      }
      controller.close();
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-cache, no-transform" },
  });
}
