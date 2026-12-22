import { auth } from "@clerk/nextjs/server";

/**
 * The signed in user's Clerk id. Goes on the first line of every route handler and
 * server action, and of the async component inside <Suspense> in pages and layouts.
 *
 * Signed out, auth.protect() redirects a page to sign in, answers a server action
 * with 401 and a route handler with 404. The proxy normally stops the request first;
 * this is the check that holds when it doesn't.
 */
export async function requireUserId(): Promise<string> {
  const { userId } = await auth.protect();
  return userId;
}
