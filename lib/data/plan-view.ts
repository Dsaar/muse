/**
 * The open workspace's plan, pool and upgrade, for the studio header, the composer and
 * the pricing page (plan 12). Reads the session (entitlements), Postgres (Usage) and the
 * cached Clerk plan ids, so it runs inside a Suspense boundary.
 */
import { checkoutPlanIds } from "@/lib/clerk/checkout";
import { getEntitlements } from "@/lib/entitlements";
import { getUsage } from "./studio";
import type { PlanView } from "./types";

export async function getPlanView(workspaceId: string): Promise<PlanView> {
  const entitlements = await getEntitlements();
  const usage = await getUsage(workspaceId, entitlements);
  const checkoutPlanId = entitlements.canBuy ? (await checkoutPlanIds())[entitlements.canBuy] : null;
  return { ...usage, checkoutPlanId };
}
