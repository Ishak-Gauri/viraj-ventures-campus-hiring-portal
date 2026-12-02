import { NextResponse, type NextRequest } from "next/server";
import { STAFF_COOKIE, verifyStaff } from "@/lib/session-token";

/** Edge gate for the staff console. Fine-grained role checks happen server-side on each page/action. */
export async function middleware(req: NextRequest) {
  const claims = await verifyStaff(req.cookies.get(STAFF_COOKIE)?.value);
  if (!claims) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(req.nextUrl.pathname + req.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }
  const res = NextResponse.next();
  res.headers.set("Cache-Control", "no-store");
  return res;
}

export const config = { matcher: ["/console/:path*"] };
