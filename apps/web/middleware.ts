// Single-user gate. Protects the dashboard UI behind a session cookie.
// API routes carry their own secrets (Telegram header, CRON_SECRET) and are
// excluded here so bots/cron can reach them without the browser cookie.

import { NextResponse, type NextRequest } from "next/server";

const COOKIE = "pa_session";

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Public paths: login page, auth endpoint, all API routes, static assets.
  if (
    pathname.startsWith("/login") ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/manifest") ||
    pathname === "/favicon.ico"
  ) {
    return NextResponse.next();
  }

  const session = req.cookies.get(COOKIE)?.value;
  if (session && session === process.env.APP_SESSION_SECRET) {
    return NextResponse.next();
  }

  const url = req.nextUrl.clone();
  url.pathname = "/login";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
