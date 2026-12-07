import { auth } from "@/src/lib/auth";
import { NextResponse } from "next/server";

// Pages anyone may visit without signing in (marketing + auth pages).
const PUBLIC_PATHS = [
  "/",
  "/login",
  "/signup",
  "/about-us",
  "/safety",
  "/privacy",
  "/community-guidelines",
  "/faq",
  "/terms",
];
// Auth pages bounce signed-in users to the feed.
const AUTH_PATHS = ["/login", "/signup"];

function matchesPath(pathname: string, paths: readonly string[]): boolean {
  return paths.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
}

export default auth(function proxy(req) {
  const { pathname } = req.nextUrl;
  const session = req.auth;

  // API routes answer for themselves (JSON 401), never a login redirect.
  if (pathname === "/api" || pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    pathname.match(/\.(ico|png|jpg|jpeg|svg|webp|css|js|woff|woff2)$/)
  ) {
    return NextResponse.next();
  }

  const isPublicPage = matchesPath(pathname, PUBLIC_PATHS);

  if (!session && !isPublicPage) {
    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (session && matchesPath(pathname, AUTH_PATHS)) {
    return NextResponse.redirect(new URL("/feed", req.url));
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico)$).*)",
  ],
};
