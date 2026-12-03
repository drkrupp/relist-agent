import { NextResponse } from "next/server";
import { cookieOptions, LAB_COOKIE, LAB_MAX_AGE, labToken, requestUser, safeEqual, siteConfig } from "@/lib/auth";
import { checkLoginLimit } from "@/lib/ratelimit";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const user = await requestUser(req);
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const limited = await checkLoginLimit(req);
  if (limited) return limited;
  const cfg = siteConfig();
  if (cfg.labMisconfigured) {
    return NextResponse.json({ error: "The Seller lab is locked: the site owner needs to set LAB_PASSWORD in Vercel." }, { status: 503 });
  }
  const body = (await req.json().catch(() => ({}))) as { passcode?: string };
  if (cfg.labPassword && !(await safeEqual(String(body.passcode ?? ""), cfg.labPassword))) {
    return NextResponse.json({ error: "That lab passcode isn't right." }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(LAB_COOKIE, await labToken(user), cookieOptions(LAB_MAX_AGE));
  return res;
}
