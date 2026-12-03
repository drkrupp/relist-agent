import { NextResponse } from "next/server";
import { createAccount, passwordProblem } from "@/lib/accounts";
import { normalizeName, safeEqual, signedIn, siteConfig } from "@/lib/auth";
import { kvRequiredButMissing } from "@/lib/kv";
import { checkAuthLimit } from "@/lib/ratelimit";

export const runtime = "nodejs";

// Create an account: name + password, plus the site passcode as an invite code.
export async function POST(req: Request) {
  const cfg = siteConfig();
  if (cfg.siteMisconfigured) {
    return NextResponse.json({ error: "Sign-up isn't set up yet: the site owner needs to set SITE_PASSWORD in Vercel." }, { status: 503 });
  }
  if (kvRequiredButMissing) {
    return NextResponse.json({ error: "Accounts aren't set up yet: the site owner needs to connect Upstash Redis in Vercel." }, { status: 503 });
  }
  const limited = await checkAuthLimit(req);
  if (limited) return limited;
  const body = (await req.json().catch(() => ({}))) as { name?: string; password?: string; passcode?: string };
  if (cfg.sitePassword && !(await safeEqual(String(body.passcode ?? ""), cfg.sitePassword))) {
    return NextResponse.json({ error: "That site passcode isn't right. Ask your team for it." }, { status: 401 });
  }
  const name = normalizeName(body.name);
  if (!name) return NextResponse.json({ error: "Pick a name: 2 to 24 letters, numbers, spaces, dots or dashes." }, { status: 400 });
  const problem = passwordProblem(body.password);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  let created: boolean;
  try {
    created = await createAccount(name, String(body.password));
  } catch {
    return NextResponse.json({ error: "Couldn't reach the account store. Try again in a minute." }, { status: 503 });
  }
  if (!created) return NextResponse.json({ error: "That name is taken. Pick another, or sign in." }, { status: 409 });
  return signedIn(name);
}
