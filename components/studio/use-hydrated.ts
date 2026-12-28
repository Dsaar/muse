"use client";

import { useSyncExternalStore } from "react";

const noSubscribe = () => () => {};

/**
 * False on the server and during hydration, true after. ClerkLoaded reads Clerk's live
 * state, and the header streams in through Suspense, often after clerk-js has loaded: the
 * browser would then render a Clerk component where the server sent the placeholder, a
 * hydration mismatch. Rendering the placeholder until hydration is done keeps both the same.
 */
export function useHydrated() {
  return useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
}
