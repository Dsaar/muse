import { UpgradeButton } from "@/components/billing/upgrade-button";
import type { PlanView } from "@/lib/data/types";

/**
 * Beside the composer when a press can't fit (plan 12): why, and Upgrade when something
 * can be bought here. The words come from creditBlock, the same as the server's refusal.
 */
export function CreditNote({ message, plan }: { message: string; plan: PlanView }) {
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-mint-wash px-4 py-3">
      <p className="min-w-0 flex-1 text-xs font-medium text-ink">{message}</p>
      {plan.canBuy ? (
        <UpgradeButton plan={plan.canBuy} planId={plan.checkoutPlanId} size="sm">
          {plan.canBuy === "team" ? "Subscribe" : "Upgrade"}
        </UpgradeButton>
      ) : null}
    </div>
  );
}
