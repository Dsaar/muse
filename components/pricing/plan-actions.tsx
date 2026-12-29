import { auth } from "@clerk/nextjs/server";
import { ArrowRight } from "lucide-react";
import { StartTeamButton } from "@/components/billing/start-team-button";
import { UpgradeButton } from "@/components/billing/upgrade-button";
import { Button, ButtonLink } from "@/components/ui/button";
import { checkoutPlanIds } from "@/lib/clerk/checkout";
import { getEntitlements } from "@/lib/entitlements";
import type { PlanName } from "@/lib/plans";

type PlanActionProps = { planKey: PlanName; label: string; featured?: boolean; noteId: string };

/** A card button's look. `arrow` is for the client buttons (plain values only); `iconEnd` for ours rendered here. */
function look(featured: boolean) {
  return { variant: featured ? ("action" as const) : ("outline" as const), size: "xl" as const, className: "w-full" };
}
const arrowIf = (featured: boolean) => (featured ? ArrowRight : undefined);

/**
 * A button that can't act here, with why in its own label. Always the outline: yellow is
 * only for the main action (AGENTS.md: Brand). It stays focusable (aria-disabled, not
 * disabled) so a screen reader finds it.
 */
function Unavailable({ children, noteId }: { children: React.ReactNode; featured?: boolean; noteId: string }) {
  return (
    <Button {...look(false)} aria-disabled aria-describedby={noteId}>
      {children}
    </Button>
  );
}

/** Before the session is read: sign up is right for anyone who isn't signed in. */
export function PlanActionFallback({ label, featured = false }: { label: string; featured?: boolean }) {
  return (
    <ButtonLink href="/sign-up" {...look(featured)} iconEnd={arrowIf(featured)}>
      {label}
    </ButtonLink>
  );
}

/**
 * Each card's button, from the session and the open workspace's plan (plan 12). Reads the
 * session, so it sits inside <Suspense>. The page is public, so it uses auth(), not
 * requireWorkspace().
 *
 *   signed out          every card: sign up
 *   Free                Get started (the studio); Current plan when it's yours
 *   Pro                 checkout from Free in Personal; Current plan; in a team, open Personal first
 *   Team                in Personal, Start a team (Clerk's Create organization, back here);
 *                       an admin of a team without a plan, checkout; a member, ask an admin; Current plan
 */
export async function PlanAction({ planKey, label, featured = false, noteId }: PlanActionProps) {
  const { userId } = await auth();
  if (!userId) return <PlanActionFallback label={label} featured={featured} />;

  const entitlements = await getEntitlements();
  if (entitlements.plan === planKey) {
    return (
      <Unavailable featured={featured} noteId={noteId}>
        Current plan
      </Unavailable>
    );
  }

  if (planKey === "free") {
    return (
      <ButtonLink href="/studio" {...look(featured)} iconEnd={arrowIf(featured)}>
        {label}
      </ButtonLink>
    );
  }

  const ids = await checkoutPlanIds();
  if (planKey === "pro") {
    if (entitlements.isTeam) {
      return (
        <Unavailable featured={featured} noteId={noteId}>
          Open Personal to upgrade
        </Unavailable>
      );
    }
    return (
      <UpgradeButton plan="pro" planId={ids.pro} {...look(featured)} bolt={false} arrow={featured}>
        {label}
      </UpgradeButton>
    );
  }

  // Team.
  if (!entitlements.isTeam) {
    return (
      <StartTeamButton {...look(featured)} arrow={featured}>
        {label}
      </StartTeamButton>
    );
  }
  if (entitlements.canBuy === "team") {
    return (
      <UpgradeButton plan="team" planId={ids.team} {...look(featured)} bolt={false} arrow={featured}>
        Subscribe this team
      </UpgradeButton>
    );
  }
  return (
    <Unavailable featured={featured} noteId={noteId}>
      Ask your team admin
    </Unavailable>
  );
}
