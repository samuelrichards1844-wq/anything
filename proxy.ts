import { NextResponse, type NextRequest } from "next/server";

// Sessions live in the backend (backend/): an httpOnly cookie it sets at sign-in. Here we only
// route on whether the cookie is present; the backend checks it on every request, and the app
// layout sends anyone whose session has ended back to /login.
const SESSION_COOKIE = "celeray_session";

export async function proxy(request: NextRequest) {
  const signedIn = Boolean(request.cookies.get(SESSION_COOKIE)?.value);
  const { pathname } = request.nextUrl;

  const isAuthRoute = pathname.startsWith("/login")
    || pathname.startsWith("/signup")
    || pathname.startsWith("/splash")
    || pathname === "/";

  const APP_PREFIXES = [
    "/dashboard", "/admin", "/home", "/market", "/community", "/wallet",
    "/profile", "/settings", "/notifications", "/chats", "/search", "/scan", "/more", "/u",
  ];
  const isAppRoute = APP_PREFIXES.some(p => pathname === p || pathname.startsWith(p + "/"));

  if (!signedIn && isAppRoute) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  if (signedIn && isAuthRoute) {
    return NextResponse.redirect(new URL("/home", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icons|manifest.json|sw.js|offline.html|backend/).*)",
  ],
};
