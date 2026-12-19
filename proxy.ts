import { NextResponse, type NextRequest } from "next/server";

// Must match SESSION_COOKIE in backend/src/lib/config.ts.
const SESSION_COOKIE = "celeray_session";

/**
 * Cheap gate on the session cookie. The backend still checks every request; pages that need
 * the user call /backend/me and send people back to sign-in or to their next sign-up step.
 */
export function proxy(request: NextRequest) {
  const hasSession = Boolean(request.cookies.get(SESSION_COOKIE)?.value);
  const { pathname } = request.nextUrl;

  const isProtected = pathname.startsWith("/dashboard") || pathname.startsWith("/admin") || pathname.startsWith("/community") || pathname.startsWith("/wishlist") || pathname.startsWith("/market");
  if (!hasSession && isProtected) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|backend|api|favicon.ico|icons|manifest.json|sw.js|offline.html).*)",
  ],
};
