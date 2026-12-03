import { NextResponse } from "next/server";
import { cookieOptions, normalizeName, safeEqual, SESSION_COOKIE, SESSION_MAX_AGE, sessionToken, siteConfig, USER_COOKIE } from "@/lib/auth";
import { checkLoginLimit } from "@/lib/ratelimit";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const limited = await checkLoginLimit(req);
  if (limited) return limited;
  const cfg = siteConfig();
  if (cfg.siteMisconfigured) {
    return NextResponse.json({ error: "Sign-in isn't set up yet: the site owner needs to set SITE_PASSWORD in Vercel." }, { status: 503 });
  }
  const body = (await req.json().catch(() => ({}))) as { name?: string; passcode?: string };
  const name = normalizeName(body.name);
  if (!name) return NextResponse.json({ error: "Pick a name: 2 to 24 letters, numbers, spaces, dots or dashes." }, { status: 400 });
  if (cfg.sitePassword && !(await safeEqual(String(body.passcode ?? ""), cfg.sitePassword))) {
    return NextResponse.json({ error: "That passcode isn't right." }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true, name });
  res.cookies.set(SESSION_COOKIE, await sessionToken(name), cookieOptions(SESSION_MAX_AGE));
  res.cookies.set(USER_COOKIE, name, cookieOptions(SESSION_MAX_AGE, false));
  return res;
}
