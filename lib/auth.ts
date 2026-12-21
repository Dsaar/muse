import { cookies } from "next/headers";

/*
 * STUB until the auth plan. Clerk replaces both bodies; the signatures stay.
 * requireUserId() reads the request like Clerk's auth() will, so every caller is
 * already dynamic and already sits behind a <Suspense> boundary.
 */

export const SAMPLE_USER_ID = "user_sample";

/** The signed in user's id. Goes on the first line of every page, layout, route handler and server action. */
export async function requireUserId(): Promise<string> {
  await cookies();
  return SAMPLE_USER_ID;
}

export type Viewer = { name: string; avatar?: string };

/** What the header shows about the user. Clerk owns this; it is never copied into our database. */
export async function getViewer(userId: string): Promise<Viewer> {
  void userId;
  // placeholder: cropped from design board
  return { name: "Sample user", avatar: "/design-system/avatar.jpg" };
}
