"use client";

import { useAuth, useClerk } from "@clerk/nextjs";

/*
 * Clerk's own screens, opened as Clerk's modals (plan 13). Clerk owns identity and
 * subscriptions, so every Edit, Change and Manage on the profile page opens one of these.
 * The start paths are experimental and undocumented (checked in the browser in plan 13).
 * An unknown path opens the modal on its first page.
 */
export function useClerkScreens() {
  const clerk = useClerk();
  const { orgId } = useAuth();
  return {
    /** Name, photo, email addresses and connected accounts. */
    account: () => clerk.openUserProfile(),
    /** Password, two-step verification and devices. */
    security: () => clerk.openUserProfile({ __experimental_startPath: "/security" }),
    /** The open workspace's subscription: the person's in Personal, the team's in a team. */
    billing: () =>
      orgId ? clerk.openOrganizationProfile({ __experimental_startPath: "/organization-billing" }) : clerk.openUserProfile({ __experimental_startPath: "/billing" }),
    signOut: () => clerk.signOut({ redirectUrl: "/sign-in" }),
  };
}
