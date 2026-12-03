import { NextResponse } from "next/server";
import { verifyAccount } from "@/lib/accounts";
import { normalizeName, signedIn, siteConfig } from "@/lib/auth";
import { kvRequiredButMissing } from "@/lib/kv";
import { checkAuthLimit } from "@/lib/ratelimit";

export const runtime = "nodejs";

// Sign in to an existing account: name + password.
export async function POST(req: Request) {
  if (siteConfig().siteMisconfigured) {
    return NextResponse.json({ error: "Sign-in isn't set up yet: the site owner needs to set SITE_PASSWORD in Vercel." }, { status: 503 });
  }
  if (kvRequiredButMissing) {
    return NextResponse.json({ error: "Accounts aren't set up yet: the site owner needs to connect Upstash Redis in Vercel." }, { status: 503 });
  }
  const body = (await req.json().catch(() => ({}))) as { name?: string; password?: string };
  const name = normalizeName(body.name);
  const limited = await checkAuthLimit(req, name ?? undefined);
  if (limited) return limited;
  const account = name ? await verifyAccount(name, String(body.password ?? "")).catch(() => undefined) : null;
  if (account === undefined) return NextResponse.json({ error: "Couldn't reach the account store. Try again in a minute." }, { status: 503 });
  if (!account) return NextResponse.json({ error: "That name and password don't match an account." }, { status: 401 });
  return signedIn(account);
}
