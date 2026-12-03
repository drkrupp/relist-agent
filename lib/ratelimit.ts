import "server-only";
import { clientIp } from "./auth";

// Rate limits and a daily spending cap that protect the shared LLM key.
//
// With Upstash Redis connected (Vercel → Storage / Marketplace → Upstash for Redis,
// which sets KV_REST_API_URL + KV_REST_API_TOKEN, or UPSTASH_REDIS_REST_URL +
// UPSTASH_REDIS_REST_TOKEN), counts are shared by every server instance and exact.
// Without it, counts are kept in memory per instance: fine locally, best-effort on
// Vercel (each instance counts separately, and a cold start resets them).

const num = (v: string | undefined, d: number) => (v && Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);

export const LIMITS = {
  agentRunsPerHour: num(process.env.RATE_AGENT_PER_HOUR, 15), // per user, and 2x per IP
  sellerMessagesPerHour: num(process.env.RATE_SELLER_PER_HOUR, 60), // manual buyer messages
  loginAttemptsPer15Min: 10, // per IP, for both the site and the lab passcode
  dailyBudgetUsd: num(process.env.DAILY_BUDGET_USD, 5), // all users together, resets at 00:00 UTC
};

const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
export const sharedStore = !!(REDIS_URL && REDIS_TOKEN);

async function redis(commands: (string | number)[][]): Promise<any[]> {
  const res = await fetch(`${REDIS_URL}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${REDIS_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(commands),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`redis ${res.status}`);
  return ((await res.json()) as { result?: any; error?: string }[]).map((r) => {
    if (r.error) throw new Error(r.error);
    return r.result;
  });
}

const memCounts = new Map<string, number>();
const memSpend = new Map<string, number>();

/** Count one hit in a fixed window. */
async function hit(key: string, max: number, windowSec: number): Promise<{ ok: boolean; retryAfter: number }> {
  const now = Math.floor(Date.now() / 1000);
  const bucket = Math.floor(now / windowSec);
  const k = `rl:${key}:${bucket}`;
  const retryAfter = (bucket + 1) * windowSec - now;
  let n: number | null = null;
  if (sharedStore) {
    try {
      [n] = await redis([["INCR", k], ["EXPIRE", k, windowSec + 60]]);
    } catch (e) {
      console.warn("rate limit store unavailable, using memory:", e);
    }
  }
  if (n == null) {
    if (memCounts.size > 5000) memCounts.clear();
    n = (memCounts.get(k) ?? 0) + 1;
    memCounts.set(k, n);
  }
  return { ok: n <= max, retryAfter };
}

const today = () => new Date().toISOString().slice(0, 10);

export async function spentToday(): Promise<number> {
  const k = `spend:${today()}`;
  if (sharedStore) {
    try {
      const [v] = await redis([["GET", k]]);
      return Number(v ?? 0);
    } catch {}
  }
  return memSpend.get(k) ?? 0;
}

export async function addSpend(usd: number) {
  if (!(usd > 0)) return;
  const k = `spend:${today()}`;
  if (sharedStore) {
    try {
      await redis([["INCRBYFLOAT", k, usd.toFixed(6)], ["EXPIRE", k, 3 * 86400]]);
      return;
    } catch {}
  }
  memSpend.set(k, (memSpend.get(k) ?? 0) + usd);
}

function tooMany(message: string, retryAfter: number) {
  return Response.json({ error: message }, { status: 429, headers: { "Retry-After": String(retryAfter) } });
}

const mins = (s: number) => `${Math.max(1, Math.ceil(s / 60))} minute${s > 60 ? "s" : ""}`;

/** Checks the daily cap and the per-user and per-IP limits; returns a 429 response, or null to proceed. */
export async function checkLlmLimits(req: Request, user: string, kind: "agent" | "seller"): Promise<Response | null> {
  if ((await spentToday()) >= LIMITS.dailyBudgetUsd) {
    return tooMany(`The site's daily AI budget ($${LIMITS.dailyBudgetUsd}) is used up. It resets at midnight UTC.`, 3600);
  }
  const max = kind === "agent" ? LIMITS.agentRunsPerHour : LIMITS.sellerMessagesPerHour;
  const what = kind === "agent" ? "Scout requests" : "seller messages";
  const byUser = await hit(`${kind}:u:${user.toLowerCase()}`, max, 3600);
  if (!byUser.ok) return tooMany(`You've reached ${max} ${what} this hour. Try again in ${mins(byUser.retryAfter)}.`, byUser.retryAfter);
  const byIp = await hit(`${kind}:ip:${clientIp(req)}`, max * 2, 3600);
  if (!byIp.ok) return tooMany(`Too many ${what} from your network this hour. Try again in ${mins(byIp.retryAfter)}.`, byIp.retryAfter);
  return null;
}

export async function checkLoginLimit(req: Request): Promise<Response | null> {
  const r = await hit(`login:${clientIp(req)}`, LIMITS.loginAttemptsPer15Min, 900);
  return r.ok ? null : tooMany(`Too many attempts. Try again in ${mins(r.retryAfter)}.`, r.retryAfter);
}
