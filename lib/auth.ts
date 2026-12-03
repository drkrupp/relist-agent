import { NextResponse } from "next/server";

// Sessions: an HMAC-signed cookie naming the signed-in account (accounts live in
// Redis, see lib/accounts.ts). The site passcode is the invite code needed to
// create an account. The Seller lab has its own passcode on top.
//
// Env: SITE_PASSWORD (required on Vercel), LAB_PASSWORD (required on Vercel for
// /lab), SESSION_SECRET (optional; defaults to one derived from SITE_PASSWORD, so
// changing the site passcode signs everyone out).
//
// Uses Web Crypto only, so it runs in proxy.ts as well as in route handlers.

export const SESSION_COOKIE = "relist_session"; // signed, httpOnly: the real credential
export const USER_COOKIE = "relist_user"; // readable by the page: display + storage namespace only
export const LAB_COOKIE = "relist_lab"; // signed, httpOnly: lab unlocked for this user

const SESSION_DAYS = 30;
const LAB_HOURS = 8;
const enc = new TextEncoder();

/** On Vercel a missing passcode locks the site (fail closed); locally it means "name only". */
export function siteConfig() {
  const onVercel = !!process.env.VERCEL;
  const site = process.env.SITE_PASSWORD?.trim() || "";
  const lab = process.env.LAB_PASSWORD?.trim() || "";
  return {
    sitePassword: site,
    labPassword: lab,
    siteMisconfigured: onVercel && !site,
    labMisconfigured: onVercel && !lab,
  };
}

function secret() {
  return process.env.SESSION_SECRET?.trim() || `relist:${process.env.SITE_PASSWORD?.trim() || "local-dev"}`;
}

function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(s: string): string {
  const pad = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(pad);
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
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

async function sign(payload: Record<string, unknown>): Promise<string> {
  const body = b64url(enc.encode(JSON.stringify(payload)));
  return `${body}.${await hmac(body)}`;
}

async function verify<T extends { exp: number }>(token: string | undefined): Promise<T | null> {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig || !(await safeEqual(sig, await hmac(body)))) return null;
  try {
    const data = JSON.parse(fromB64url(body)) as T;
    return typeof data.exp === "number" && data.exp > Date.now() ? data : null;
  } catch {
    return null;
  }
}

/** Display names: 2-24 chars of letters, digits, space, dot, dash, underscore. */
export function normalizeName(raw: unknown): string | null {
  const name = String(raw ?? "").trim().replace(/\s+/g, " ");
  return /^[\p{L}\p{N} ._-]{2,24}$/u.test(name) ? name : null;
}

// v2 = account-backed sessions; v1 (name-only, before accounts) is no longer accepted
const SESSION_VERSION = 2;

export async function sessionToken(user: string) {
  return sign({ u: user, v: SESSION_VERSION, exp: Date.now() + SESSION_DAYS * 864e5 });
}

export async function sessionUser(token: string | undefined): Promise<string | null> {
  if (siteConfig().siteMisconfigured) return null;
  const s = await verify<{ u: string; v?: number; exp: number }>(token);
  return s?.v === SESSION_VERSION ? s.u : null;
}

export async function labToken(user: string) {
  return sign({ lab: 1, u: user, exp: Date.now() + LAB_HOURS * 36e5 });
}

export async function labUnlocked(token: string | undefined, user: string): Promise<boolean> {
  const cfg = siteConfig();
  if (cfg.labMisconfigured) return false;
  if (!cfg.labPassword) return true; // local dev without LAB_PASSWORD
  return (await verify<{ u: string; exp: number }>(token))?.u === user;
}

export const cookieOptions = (maxAgeSec: number, httpOnly = true) => ({
  httpOnly,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: maxAgeSec,
});
export const SESSION_MAX_AGE = SESSION_DAYS * 86400;
export const LAB_MAX_AGE = LAB_HOURS * 3600;

/** A safe same-site redirect target from a ?next= value. */
export function safeNext(next: unknown): string {
  const n = String(next ?? "");
  return n.startsWith("/") && !n.startsWith("//") && !n.startsWith("/\\") ? n : "/";
}

/** Best-effort client IP (Vercel sets x-forwarded-for). */
export function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "local";
}

/** The signed-in user for a route handler, or null. */
export async function requestUser(req: Request): Promise<string | null> {
  const m = (req.headers.get("cookie") ?? "").match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`));
  return sessionUser(m ? decodeURIComponent(m[1]) : undefined);
}

/** A JSON response that signs the user in (session + display-name cookies). */
export async function signedIn(name: string) {
  const res = NextResponse.json({ ok: true, name });
  res.cookies.set(SESSION_COOKIE, await sessionToken(name), cookieOptions(SESSION_MAX_AGE));
  res.cookies.set(USER_COOKIE, name, cookieOptions(SESSION_MAX_AGE, false));
  return res;
}
