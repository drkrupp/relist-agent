import "server-only";

// A tiny key-value layer over Upstash Redis (REST API, no client library).
// Vercel's Upstash integration sets KV_REST_API_URL + KV_REST_API_TOKEN (newer
// installs: UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN); either works.
// Without them (local dev), data lives in this process's memory and is lost on
// restart. On Vercel, code that must persist (accounts) refuses to run without it.

const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

export const kvConfigured = !!(URL_ && TOKEN);
export const kvRequiredButMissing = !!process.env.VERCEL && !kvConfigured;

type Cmd = (string | number)[];

/** Runs commands in one round trip and returns their results. Throws on any error. */
export async function kv(commands: Cmd[]): Promise<any[]> {
  if (!kvConfigured) return commands.map(memory);
  const res = await fetch(`${URL_}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(commands),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Redis error ${res.status}`);
  return ((await res.json()) as { result?: any; error?: string }[]).map((r) => {
    if (r.error) throw new Error(`Redis: ${r.error}`);
    return r.result;
  });
}

// --- in-memory stand-in, implementing only the commands this app uses ---
const store = new Map<string, { v: string; exp?: number }>();

function live(key: string) {
  const e = store.get(key);
  if (e?.exp && e.exp < Date.now()) {
    store.delete(key);
    return undefined;
  }
  return e;
}

function memory([op, key, ...args]: Cmd): any {
  const k = String(key);
  switch (String(op).toUpperCase()) {
    case "GET":
      return live(k)?.v ?? null;
    case "SET": {
      if (args.map(String).includes("NX") && live(k)) return null;
      store.set(k, { v: String(args[0]) });
      return "OK";
    }
    case "DEL":
      return store.delete(k) ? 1 : 0;
    case "INCR":
    case "INCRBYFLOAT": {
      const n = Number(live(k)?.v ?? 0) + (String(op).toUpperCase() === "INCR" ? 1 : Number(args[0]));
      store.set(k, { v: String(n), exp: live(k)?.exp });
      return String(op).toUpperCase() === "INCR" ? n : String(n);
    }
    case "EXPIRE": {
      const e = live(k);
      if (!e) return 0;
      e.exp = Date.now() + Number(args[0]) * 1000;
      return 1;
    }
    default:
      throw new Error(`memory kv: unsupported command ${op}`);
  }
}
