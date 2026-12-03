// Seller lab protection: /lab shows every seller's private terms, so it needs a
// passcode (LAB_PASSWORD). Unlocking sets an HMAC-signed cookie for 8 hours.
// The rest of the site is open.
//
// Env: LAB_PASSWORD (required on Vercel; without it the lab stays locked),
// SESSION_SECRET (optional; defaults to one derived from LAB_PASSWORD, so changing
// the passcode re-locks the lab for everyone).
//
// Uses Web Crypto only, so it runs in proxy.ts as well as in route handlers.

export const LAB_COOKIE = "relist_lab";
export const LAB_MAX_AGE = 8 * 3600; // seconds

const enc = new TextEncoder();

/** On Vercel a missing LAB_PASSWORD keeps the lab locked (fail closed); locally it means "open". */
export function labConfig() {
  const password = process.env.LAB_PASSWORD?.trim() || "";
  return { password, misconfigured: !!process.env.VERCEL && !password };
}

function secret() {
  return process.env.SESSION_SECRET?.trim() || `relist-lab:${process.env.LAB_PASSWORD?.trim() || "local-dev"}`;
}

function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function hmac(data: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data))));
}

/** Constant-time string comparison (both sides are first hashed to equal length). */
export async function safeEqual(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([hmac(`cmp:${a}`), hmac(`cmp:${b}`)]);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.min(x.length, y.length); i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

/** A signed "lab unlocked until <time>" token. */
export async function labToken(): Promise<string> {
  const exp = String(Date.now() + LAB_MAX_AGE * 1000);
  return `${exp}.${await hmac(`lab:${exp}`)}`;
}

export async function labUnlocked(token: string | undefined): Promise<boolean> {
  const cfg = labConfig();
  if (cfg.misconfigured) return false;
  if (!cfg.password) return true; // local dev without LAB_PASSWORD
  const [exp, sig] = (token ?? "").split(".");
  if (!exp || !sig || !(Number(exp) > Date.now())) return false;
  return safeEqual(sig, await hmac(`lab:${exp}`));
}

export const labCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: LAB_MAX_AGE,
});

/** Best-effort client IP (Vercel sets x-forwarded-for). */
export function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "local";
}
