import "server-only";
import { kv } from "./kv";

// User accounts in Redis: key "acct:<lowercase name>" -> JSON record.
// Passwords are stored only as salted PBKDF2-SHA256 hashes.

const ITERATIONS = 150_000;
const enc = new TextEncoder();

interface AccountRecord {
  name: string; // display name, as typed at sign-up
  salt: string; // base64
  hash: string; // base64
  iter: number;
  created: string;
}

const keyFor = (name: string) => `acct:${name.toLowerCase()}`;
const b64 = (bytes: ArrayBuffer | Uint8Array) => Buffer.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)).toString("base64");

async function pbkdf2(password: string, salt: Uint8Array<ArrayBuffer>, iter: number): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, key, 256);
  return b64(bits);
}

export function passwordProblem(pw: unknown): string | null {
  const p = String(pw ?? "");
  if (p.length < 8) return "Use a password of at least 8 characters.";
  if (p.length > 200) return "That password is too long.";
  return null;
}

/** Creates the account; returns false if the name is taken (case-insensitive). */
export async function createAccount(name: string, password: string): Promise<boolean> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const rec: AccountRecord = { name, salt: b64(salt), hash: await pbkdf2(password, salt, ITERATIONS), iter: ITERATIONS, created: new Date().toISOString() };
  const [ok] = await kv([["SET", keyFor(name), JSON.stringify(rec), "NX"]]);
  return ok === "OK";
}

/** Returns the account's display name if the password is right, else null. */
export async function verifyAccount(name: string, password: string): Promise<string | null> {
  const [raw] = await kv([["GET", keyFor(name)]]);
  if (!raw) {
    await pbkdf2(password, new Uint8Array(16), ITERATIONS); // same timing whether or not the name exists
    return null;
  }
  const rec = JSON.parse(raw) as AccountRecord;
  const hash = await pbkdf2(password, new Uint8Array(Buffer.from(rec.salt, "base64")), rec.iter);
  return timingSafe(Buffer.from(hash), Buffer.from(rec.hash)) ? rec.name : null;
}

function timingSafe(a: Buffer, b: Buffer): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
