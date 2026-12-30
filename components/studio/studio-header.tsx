import { UpgradeButton } from "@/components/billing/upgrade-button";
import { AppHeader } from "@/components/ui/app-header";
import { requireWorkspace } from "@/lib/auth";
import { getPlanView } from "@/lib/data/plan-view";
import { plans } from "@/lib/plans";
import { AccountMenu } from "./account-menu";
import { TeamSwitcher } from "./team-switcher";

/**
 * The app header with the open workspace's plan and generations left: a team's are its own pool (plans 09, 12).
 * On Free, or in a team without a plan for its admin, Upgrade opens Clerk's checkout from 1280 px (where the switcher has left the header), and the pill links to /pricing.
 * Reads the session, so it sits inside <Suspense>. The pricing page shows it too, signed in (plan 11).
 * If the plan or usage can't be read, the header shows without the pill, so the page's error state can show.
 */
export async function StudioHeader({ active = "studio" }: { active?: "studio" | "pricing" | null }) {
  const { workspaceId } = await requireWorkspace();
  const view = await getPlanView(workspaceId).catch((error) => {
    console.error("StudioHeader: couldn't read the plan", error);
    return null;
  });
  return (
    <AppHeader
      active={active ?? undefined}
      plan={
        view
          ? {
              planName: view.plan === "none" ? plans.team.name : plans[view.plan].name,
              left: view.plan === "none" ? null : view.left,
              // The pill opens Pricing wherever something can be bought here; Upgrade beside it goes straight to checkout.
              href: view.canBuy ? "/pricing" : undefined,
            }
          : undefined
      }
      upgrade={view?.canBuy ? <UpgradeButton plan={view.canBuy} planId={view.checkoutPlanId} size="snug">{view.canBuy === "team" ? "Subscribe" : "Upgrade"}</UpgradeButton> : undefined}
      account={
        <>
          {/* From 1280 px the switcher sits in the sidebar, above the account row. */}
          <TeamSwitcher variant="header" className="xl:hidden" />
          <AccountMenu variant="header" />
        </>
      }
      className="shrink-0"
    />
  );
}
