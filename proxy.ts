import { type NextRequest, NextResponse } from "next/server";
import { LAB_COOKIE, labUnlocked } from "@/lib/auth";

// Runs before /lab requests (Next 16's replacement for middleware): the Seller
// lab needs the lab passcode. The rest of the site is open.
export async function proxy(req: NextRequest) {
  if (req.nextUrl.pathname !== "/lab/unlock" && !(await labUnlocked(req.cookies.get(LAB_COOKIE)?.value))) {
    const url = req.nextUrl.clone();
    url.pathname = "/lab/unlock";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/lab", "/lab/:path*"],
};
