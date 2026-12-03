import { type NextRequest, NextResponse } from "next/server";
import { LAB_COOKIE, labUnlocked, SESSION_COOKIE, sessionUser } from "@/lib/auth";

// Runs before every page and API request (Next 16's replacement for middleware).
// Signed-out visitors go to /login (APIs get a 401); /lab also needs the lab passcode.
export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const user = await sessionUser(req.cookies.get(SESSION_COOKIE)?.value);

  if (!user) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }

  const isLab = pathname === "/lab" || pathname.startsWith("/lab/");
  if (isLab && pathname !== "/lab/unlock" && !(await labUnlocked(req.cookies.get(LAB_COOKIE)?.value, user))) {
    const url = req.nextUrl.clone();
    url.pathname = "/lab/unlock";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  // everything except static assets, the login page and the login/logout endpoints
  matcher: ["/((?!_next/static|_next/image|favicon\\.ico|login$|api/login$|api/signup$|api/logout$|.*\\.(?:png|jpe?g|gif|svg|webp|ico|txt)$).*)"],
};
