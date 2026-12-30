import { auth } from "@clerk/nextjs/server";

/**
 * The signed in user's Clerk id. For callers that only need the person, like signing
 * an upload into their own folder.
 *
 * Signed out, auth.protect() redirects a page to sign in, answers a server action
 * with 401 and a route handler with 404. The proxy normally stops the request first;
 * this is the check that holds when it doesn't.
 */
export async function requireUserId(): Promise<string> {
  const { userId } = await auth.protect();
  return userId;
}

/** Who is asking, and which workspace is open in their session (plan 09). */
export type Session = {
  /** The person: the Clerk user id. Recorded as who sent, pressed or uploaded. */
  userId: string;
  /** Where their data lives: the open team's Clerk organization id, or their own user id for Personal. */
  workspaceId: string;
  isTeam: boolean;
  /** A team admin (Clerk's default org:admin role). False in Personal (plan 13). */
  isAdmin: boolean;
};

/**
 * The session check for every route handler, server action and session component that
 * reads or writes chats. Every query then filters by workspaceId (invariant 1).
 *
 * The workspace comes only from Clerk's signed session token: orgId is there only while
 * the user is an active member of that organization, and is absent in Personal. It never
 * comes from the browser, a URL or a form.
 */
export async function requireWorkspace(): Promise<Session> {
  const { userId, orgId, orgRole } = await auth.protect();
  return { userId, workspaceId: orgId ?? userId, isTeam: Boolean(orgId), isAdmin: Boolean(orgId) && orgRole === "org:admin" };
}
