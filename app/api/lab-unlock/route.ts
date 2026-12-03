import { NextResponse } from "next/server";
import { LAB_COOKIE, labConfig, labCookieOptions, labToken, safeEqual } from "@/lib/auth";
import { checkUnlockLimit } from "@/lib/ratelimit";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const limited = await checkUnlockLimit(req);
  if (limited) return limited;
  const cfg = labConfig();
  if (cfg.misconfigured) {
    return NextResponse.json({ error: "The Seller lab is locked: the site owner needs to set LAB_PASSWORD in Vercel." }, { status: 503 });
  }
  const body = (await req.json().catch(() => ({}))) as { passcode?: string };
  if (cfg.password && !(await safeEqual(String(body.passcode ?? ""), cfg.password))) {
    return NextResponse.json({ error: "That lab passcode isn't right." }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(LAB_COOKIE, await labToken(), labCookieOptions());
  return res;
}
