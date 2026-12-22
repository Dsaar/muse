import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

/*
 * The optimistic gate. It keeps signed out visitors off private pages, but it is not
 * the security check: requireUserId() in lib/auth.ts is, at the first line of every
 * page, route handler and server action (`npm run check:auth` proves it).
 * A plain path check, because createRouteMatcher is deprecated in @clerk/nextjs 7.
 */

const publicPrefixes = ["/sign-in", "/sign-up"];
const publicPaths = ["/pricing"];

function isPublic(pathname: string): boolean {
  if (publicPaths.includes(pathname)) return true;
  if (publicPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) return true;
  // The design system page holds no user data and 404s outside development (plan 01).
  return process.env.NODE_ENV === "development" && pathname === "/design-system";
}

export default clerkMiddleware(async (auth, request) => {
  const { pathname } = request.nextUrl;
  if (isPublic(pathname)) return;

  const { isAuthenticated, redirectToSignIn } = await auth();
  if (isAuthenticated) return;

  // A poll or a download can't follow a redirect to an HTML page.
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  return redirectToSignIn({ returnBackUrl: request.url });
});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
