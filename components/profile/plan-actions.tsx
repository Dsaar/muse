"use client";

import { useSubscription } from "@clerk/nextjs/experimental";
import { ArrowRight } from "lucide-react";
import { Block } from "@/components/studio/skeletons";
import { Button } from "@/components/ui/button";
import { useClerkScreens } from "./clerk-screens";

const longDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

/**
 * The open workspace's next payment, from Clerk's subscription (plan 13). Read in the
 * browser, so a change in Clerk's drawer shows at once. On Free, or in a team without a
 * plan, nothing is billed. While loading it's a bar; if Clerk can't answer, a dash.
 */
export function BillingDate({ paid, isTeam }: { paid: boolean; isTeam: boolean }) {
  const { data, isLoading, error } = useSubscription({ for: isTeam ? "organization" : "user" });
  if (!paid) return <>No payments</>;
  if (isLoading) return <Block className="mt-1 h-7 w-36" />;
  const next = data?.nextPayment?.date;
  if (error || !next) return <>—</>;
  return <>{longDate.format(next)}</>;
}

/** Manage Plan: Clerk's billing screen for the open workspace (plan 13). */
export function ManagePlanButton() {
  const screens = useClerkScreens();
  return (
    <Button variant="action" size="pill" iconEnd={ArrowRight} onClick={screens.billing}>
      Manage Plan
    </Button>
  );
}
