import "server-only";

// Minimal client for an OpenAI-compatible Responses API. Defaults to MIT Parley,
// the same gateway and request shape the sales-agent homework harness uses.

const PARLEY_BASE_URL = "https://parley.api.mit.edu/v1";

export class LLMError extends Error {}

function credentials() {
  const parley = process.env.PARLEY_API_KEY?.trim();
  if (parley) {
    return { key: parley, base: process.env.PARLEY_BASE_URL?.trim() || PARLEY_BASE_URL, provider: "parley" };
  }
  const openai = process.env.OPENAI_API_KEY?.trim();
  if (openai) {
    return { key: openai, base: process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1", provider: "openai" };
  }
  throw new LLMError(
    "No API key configured. Set PARLEY_API_KEY in your Vercel project's Environment Variables (or .env.local for local dev), then redeploy.",
  );
}

export const MODELS = {
  agent: process.env.AGENT_MODEL || "gpt-5.4-mini",
  agentEffort: process.env.AGENT_REASONING_EFFORT || "low",
  seller: process.env.SELLER_MODEL || "gpt-6-luna",
  intake: process.env.INTAKE_MODEL || "gpt-5.4-mini", // extracts the brief from the buyer's message
};

// USD per million tokens, from the homework's course.json (prices checked 2026-10-26).
const PRICES: Record<string, { input: number; cached: number; output: number }> = {
  "gpt-5.4-mini": { input: 0.75, cached: 0.075, output: 4.5 },
  "gpt-6-luna": { input: 0.1, cached: 0.01, output: 0.5 },
  "gpt-6-sol": { input: 2.0, cached: 0.2, output: 10.0 },
};

export interface Usage {
  input: number;
  cached: number;
  output: number;
  usd: number;
  calls: number;
}

export function emptyUsage(): Usage {
  return { input: 0, cached: 0, output: 0, usd: 0, calls: 0 };
}

export function addUsage(into: Usage, model: string, u: any) {
  if (!u) return;
  const input = u.input_tokens ?? 0;
  const cached = u.input_tokens_details?.cached_tokens ?? 0;
  const output = u.output_tokens ?? 0;
  const p = PRICES[model];
  into.input += input;
  into.cached += cached;
  into.output += output;
  into.calls += 1;
  if (p) into.usd += ((input - cached) * p.input + cached * p.cached + output * p.output) / 1e6;
}

export interface ResponseItem {
  type: string;
  [k: string]: any;
}

export interface LLMResponse {
  output: ResponseItem[];
  usage?: any;
  model: string;
}

const RETRY_DELAYS = [2000, 5000, 10000];

export async function createResponse(body: Record<string, unknown>): Promise<LLMResponse> {
  const { key, base } = credentials();
  let lastErr = "";
  for (let attempt = 0; attempt <= RETRY_DELAYS.length; attempt++) {
    let res: Response;
    try {
      res = await fetch(`${base}/responses`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    } catch (e: any) {
      lastErr = `network error: ${e?.message ?? e}`;
      if (attempt < RETRY_DELAYS.length) {
        await sleep(RETRY_DELAYS[attempt]);
        continue;
      }
      throw new LLMError(lastErr);
    }
    if (res.ok) return (await res.json()) as LLMResponse;
    const text = await res.text();
    lastErr = `${res.status}: ${text.slice(0, 500)}`;
    if ((res.status === 429 || res.status >= 500) && attempt < RETRY_DELAYS.length) {
      await sleep(RETRY_DELAYS[attempt]);
      continue;
    }
    if (res.status === 401 || res.status === 403) {
      throw new LLMError(`The API rejected the key (${res.status}). Check PARLEY_API_KEY. ${text.slice(0, 200)}`);
    }
    throw new LLMError(`LLM request failed ${lastErr}`);
  }
  throw new LLMError(`LLM request failed ${lastErr}`);
}

export function outputText(r: LLMResponse): string {
  return r.output
    .filter((o) => o.type === "message")
    .flatMap((o) => (o.content ?? []) as any[])
    .filter((c) => c.type === "output_text")
    .map((c) => c.text)
    .join("")
    .trim();
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
