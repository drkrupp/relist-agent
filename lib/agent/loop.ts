import "server-only";
import { addUsage, createResponse, emptyUsage, MODELS, outputText } from "../llm";
import type { Thread } from "../types";
import { SYSTEM_PROMPT } from "./prompt";
import { type AgentEvent, runTool, TOOL_SCHEMAS, type ToolContext } from "./tools";

// The agent loop, the same shape as the homework's agent.py: call the model,
// run any tools it asks for, feed the results back, until it replies without a
// tool call. Then the turn is over and the buyer can answer.

export interface AgentRequest {
  input: any[] | null; // prior conversation items (from a previous "done" event)
  message: string; // the buyer's new message
  town: string;
  maxBudget: number | null;
  threads: Record<string, Thread>;
}

const MAX_TURNS = Number(process.env.MAX_AGENT_TURNS || 30);
const MAX_SELLER_MESSAGES = Number(process.env.MAX_SELLER_MESSAGES || 12);

export async function runAgent(req: AgentRequest, emit: (e: AgentEvent) => void) {
  const agentUsage = emptyUsage();
  const ctx: ToolContext = {
    town: req.town,
    maxBudget: req.maxBudget,
    threads: { ...req.threads },
    messagesLeft: MAX_SELLER_MESSAGES,
    sellerUsage: emptyUsage(),
    emit,
    presented: false,
  };

  const input: any[] = req.input?.length ? [...req.input] : [{ role: "developer", content: SYSTEM_PROMPT }];
  input.push({
    role: "user",
    content: `${req.message}\n\n[Platform note: buyer is located in ${req.town}. Max total budget: ${
      req.maxBudget != null ? `$${req.maxBudget}` : "not given"
    }. You can send up to ${MAX_SELLER_MESSAGES} seller messages this turn.]`,
  });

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
      input.push({ type: "function_call_output", call_id: call.call_id, output: JSON.stringify(result) });
    }
  }
  if (!finished) emit({ type: "assistant", text: `(Stopped after ${MAX_TURNS} steps. Ask me to continue if needed.)` });

  emit({ type: "done", input, usage: { agent: agentUsage, sellers: ctx.sellerUsage }, messagesLeft: ctx.messagesLeft });
}
