/**
 * The Clerk plan ids the checkout drawer needs, by our catalog key (plan 12). Looked up
 * from the Backend API, not kept in .env, so recreating a plan in Clerk can't leave a
 * stale id. Cached for hours: plan ids don't change. A failed lookup is cached only for
 * seconds and answered as null, so the paid buttons say payments are unavailable instead
 * of breaking the page (the cache would hide an error's class anyway).
 */
import { cacheLife } from "next/cache";
import { plans } from "@/lib/plans";
import { fetchBillingPlans } from "./billing-plans";

export type CheckoutIds = { pro: string | null; team: string | null };

export async function checkoutPlanIds(): Promise<CheckoutIds> {
  "use cache";
  try {
    const clerkPlans = await fetchBillingPlans();
    const idOf = (key: "pro" | "team") => {
      const payer = plans[key].payer === "organization" ? "org" : "user";
      return clerkPlans.find((p) => p.slug === key && p.for_payer_type === payer)?.id ?? null;
    };
    const ids = { pro: idOf("pro"), team: idOf("team") };
    if (ids.pro && ids.team) cacheLife("hours");
    else cacheLife("seconds");
    return ids;
  } catch (error) {
    console.error("checkoutPlanIds: couldn't read Clerk's plans", error);
    cacheLife("seconds");
    return { pro: null, team: null };
  }
}
