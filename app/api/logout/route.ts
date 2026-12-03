import { NextResponse } from "next/server";
import { LAB_COOKIE, SESSION_COOKIE, USER_COOKIE } from "@/lib/auth";

export async function POST() {
  const res = NextResponse.json({ ok: true });
  for (const c of [SESSION_COOKIE, USER_COOKIE, LAB_COOKIE]) res.cookies.set(c, "", { path: "/", maxAge: 0 });
  return res;
}
