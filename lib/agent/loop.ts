import "server-only";
import { addUsage, createResponse, emptyUsage, MODELS, outputText } from "../llm";
import type { Thread } from "../types";
import type { Brief } from "./brief";
import { historyForClient, sanitizeInput, wrapForModel } from "./guards";
import { briefNote, extractBrief } from "./intake";
import { SYSTEM_PROMPT } from "./prompt";
import { type AgentEvent, runTool, TOOL_SCHEMAS, type ToolContext } from "./tools";

// The agent loop, the same shape as the homework's agent.py: call the model,
// run any tools it asks for, feed the results back, until it replies without a
// tool call. Then the turn is over and the buyer can answer.

export interface AgentRequest {
  input: any[] | null; // prior conversation items (from a previous "done" event); untrusted
  message: string; // the buyer's new message, in their own words
  town: string; // the site's location setting, used unless the buyer names a town
  brief: Brief | null; // the brief extracted so far (from a previous "brief" event)
  threads: Record<string, Thread>; // already checked by sanitizeThreads in the route
}

const MAX_TURNS = Number(process.env.MAX_AGENT_TURNS || 30);
const MAX_SELLER_MESSAGES = Number(process.env.MAX_SELLER_MESSAGES || 12);

/** Text of the last assistant message in the conversation, for the intake step. */
function lastAssistantText(input: any[]): string | null {
  for (let i = input.length - 1; i >= 0; i--) {
    const it = input[i];
    if (it?.role !== "assistant") continue;
    if (typeof it.content === "string") return it.content;
    const text = (it.content ?? []).filter((c: any) => c?.type === "output_text").map((c: any) => c.text).join("");
    if (text) return text;
  }
  return null;
}

export async function runAgent(req: AgentRequest, emit: (e: AgentEvent) => void) {
  const agentUsage = emptyUsage();
  const sellerUsage = emptyUsage();
  const finish = (input: any[], messagesLeft: number) => {
    // The history goes back to the browser so the next turn can continue it. Our own
    // instructions never do: the system prompt and mid-run platform notes are dropped
    // here (red team: the full prompt was readable in DevTools), and sanitizeInput
    // puts the system prompt back on the next request.
    emit({ type: "done", input: historyForClient(input), usage: { agent: agentUsage, sellers: sellerUsage }, messagesLeft });
  };

  // The history comes back from the browser, so it is rebuilt around our own
  // system prompt: a client can't swap the instructions or inject a developer message.
  const input: any[] = sanitizeInput(req.input, SYSTEM_PROMPT) ?? [{ role: "developer", content: SYSTEM_PROMPT }];

  // 1. Intake: read the buyer's message into a structured brief.
  emit({ type: "status", text: "Reading your request…" });
  const { brief, question } = await extractBrief(req.message, req.brief, lastAssistantText(input), agentUsage, req.town);
  emit({ type: "brief", brief });
  const town = brief.town ?? req.town;

  // Missing the item (or the budget, on a first request): ask instead of searching.
  if (question) {
    input.push({ role: "user", content: req.message }, { role: "assistant", content: question });
    emit({ type: "assistant", text: question });
    finish(input, MAX_SELLER_MESSAGES);
    return;
  }

  // 2. Hard limits come from the brief and are enforced in code by the tools.
  const messagesLeft = MAX_SELLER_MESSAGES;
  const ctx: ToolContext = {
    town,
    brief,
    maxBudget: brief.max_budget,
    threads: { ...req.threads },
    messagesLeft,
    sellerUsage,
    emit,
    presented: false,
  };
  input.push({ role: "user", content: `${req.message}

${briefNote(brief, town, messagesLeft)}` });

  let finished = false;
  for (let turn = 0; turn < MAX_TURNS; turn++) {
    emit({ type: "status", text: turn === 0 ? "Thinking…" : "Working…" });
    const res = await createResponse({
      model: MODELS.agent,
      input,
      tools: TOOL_SCHEMAS,
      parallel_tool_calls: false,
      store: false,
      include: ["reasoning.encrypted_content"],
      reasoning: { effort: MODELS.agentEffort },
    });
    addUsage(agentUsage, MODELS.agent, res.usage);
    input.push(...res.output);

    const text = outputText(res);
    if (text) emit({ type: "assistant", text });

    const calls = res.output.filter((o) => o.type === "function_call");
    if (!calls.length) {
      finished = true;
      break;
    }
    for (const call of calls) {
      let args: any = {};
      try {
        args = JSON.parse(call.arguments || "{}");
      } catch {
        /* reported below */
      }
      emit({ type: "tool_call", id: call.call_id, name: call.name, args });
      let result: any;
      try {
        result = await runTool(call.name, args, ctx);
      } catch (e: any) {
        result = { error: e?.message ?? String(e) };
      }
      emit({ type: "tool_result", id: call.call_id, name: call.name, result });
      // The UI gets the raw result; the model gets it marked as untrusted seller data.
      input.push({ type: "function_call_output", call_id: call.call_id, output: JSON.stringify(wrapForModel(call.name, result)) });
    }
  }
  if (!finished) emit({ type: "assistant", text: `(Stopped after ${MAX_TURNS} steps. Ask me to continue if needed.)` });

  finish(input, ctx.messagesLeft);
}
