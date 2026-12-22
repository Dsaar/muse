"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { isFinal, type GenerationStatus } from "@/lib/data/types";

const POLL_MS = 2000;
const TIMEOUT_MS = 5000;
const statuses: GenerationStatus[] = ["queued", "running", "succeeded", "failed"];

/** The route's answer, checked by hand (no zod yet): the generation statuses, or null. */
function parseStatuses(body: unknown): GenerationStatus[] | null {
  if (typeof body !== "object" || body === null || !("generations" in body) || !Array.isArray(body.generations)) return null;
  const result = body.generations.map((g: unknown) =>
    typeof g === "object" && g !== null && "status" in g ? statuses.find((s) => s === g.status) : undefined,
  );
  return result.every((s) => s !== undefined) ? result : null;
}

async function fetchStatuses(messageId: string): Promise<GenerationStatus[] | "signed-out" | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`/api/messages/${encodeURIComponent(messageId)}`, { signal: controller.signal, cache: "no-store" });
    if (response.status === 401) return "signed-out";
    return response.ok ? parseStatuses(await response.json()) : null;
  } catch {
    return null; // A timeout or a dropped connection: try again on the next tick.
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * While any of a message's generations is queued or running, ask its status route
 * every 2 s, and re-render the page from the server when a status changes.
 * Pauses while the tab is hidden, and stops when Next hides the route (<Activity>
 * runs effect cleanups) or every status is final.
 */
export function useMessageStatus(messageId: string, current: GenerationStatus[]) {
  const router = useRouter();
  const key = current.join(",");
  const inFlight = current.some((status) => !isFinal(status));

  useEffect(() => {
    if (!inFlight) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;

    async function tick() {
      if (document.visibilityState === "visible") {
        const latest = await fetchStatuses(messageId);
        if (stopped) return;
        if (latest === "signed-out") {
          // The session ended. Reloading lets the proxy send the user to sign in and back here.
          window.location.reload();
          return;
        }
        if (latest && latest.join(",") !== key) {
          router.refresh();
          return; // The refreshed props restart this effect with the new statuses.
        }
      }
      if (!stopped) timer = setTimeout(tick, POLL_MS);
    }

    timer = setTimeout(tick, POLL_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [messageId, key, inFlight, router]);
}
