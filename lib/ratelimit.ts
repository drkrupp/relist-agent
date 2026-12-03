import "server-only";
import { clientIp } from "./auth";
import { kv, kvConfigured } from "./kv";

// Rate limits and a daily spending cap that protect the shared LLM key.
// Counts live in Upstash Redis (lib/kv.ts), shared by every server instance.
// Without Redis (local dev) they're kept in memory.

const num = (v: string | undefined, d: number) => (v && Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);

export const LIMITS = {
  agentRunsPerHour: num(process.env.RATE_AGENT_PER_HOUR, 15), // per user, and 2x per IP
  sellerMessagesPerHour: num(process.env.RATE_SELLER_PER_HOUR, 60), // manual buyer messages
  authAttemptsPer15Min: 10, // per IP, and separately per account name
  dailyBudgetUsd: num(process.env.DAILY_BUDGET_USD, 5), // all users together, resets at 00:00 UTC
};

export const sharedStore = kvConfigured;

/** Count one hit in a fixed window. If the store is down, allow the request (and log it). */
async function hit(key: string, max: number, windowSec: number): Promise<{ ok: boolean; retryAfter: number }> {
  const now = Math.floor(Date.now() / 1000);
  const bucket = Math.floor(now / windowSec);
  const k = `rl:${key}:${bucket}`;
  const retryAfter = (bucket + 1) * windowSec - now;
  try {
    const [n] = await kv([["INCR", k], ["EXPIRE", k, windowSec + 60]]);
    return { ok: Number(n) <= max, retryAfter };
  } catch (e) {
    console.error("rate limit store unavailable:", e);
    return { ok: true, retryAfter };
  }
}

const today = () => new Date().toISOString().slice(0, 10);

export async function spentToday(): Promise<number> {
  try {
    const [v] = await kv([["GET", `spend:${today()}`]]);
    return Number(v ?? 0);
  } catch {
    return 0;
  }
}

export async function addSpend(usd: number) {
  if (!(usd > 0)) return;
  const k = `spend:${today()}`;
  try {
    await kv([["INCRBYFLOAT", k, usd.toFixed(6)], ["EXPIRE", k, 3 * 86400]]);
  } catch (e) {
    console.error("could not record spend:", e);
  }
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

/** Limits password guessing: per IP, and per account name if given. */
export async function checkAuthLimit(req: Request, accountName?: string): Promise<Response | null> {
  const ip = await hit(`auth:ip:${clientIp(req)}`, LIMITS.authAttemptsPer15Min, 900);
  if (!ip.ok) return tooMany(`Too many attempts. Try again in ${mins(ip.retryAfter)}.`, ip.retryAfter);
  if (accountName) {
    const acct = await hit(`auth:acct:${accountName.toLowerCase()}`, LIMITS.authAttemptsPer15Min, 900);
    if (!acct.ok) return tooMany(`Too many attempts for this account. Try again in ${mins(acct.retryAfter)}.`, acct.retryAfter);
  }
  return null;
}
