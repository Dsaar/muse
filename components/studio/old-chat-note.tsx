import { Plus } from "lucide-react";
import { UpgradeButton } from "@/components/billing/upgrade-button";
import { ButtonLink } from "@/components/ui/button";
import { CornerFrame } from "@/components/ui/corner-frame";
import { Panel } from "@/components/ui/panel";
import type { PlanView } from "@/lib/data/types";
import { HISTORY_DAYS, plans } from "@/lib/plans";

/**
 * A chat of this workspace older than the plan's history (plan 12). It's kept, and comes
 * back on upgrade. Only shown after the workspace check found the chat, so another
 * workspace's chat is still "Chat not found".
 */
export function OldChatNote({ plan }: { plan: PlanView }) {
  const upgrade = plan.canBuy === "team" ? `Subscribe to ${plans.team.name}` : `Upgrade to ${plans.pro.name}`;
  return (
    <Panel label="Older chat" inset="frame" className="md:col-span-2 md:min-h-0">
      <CornerFrame className="flex h-full min-h-80 flex-col items-center justify-center gap-4 p-8 text-center">
        <h1 className="font-mono text-nav uppercase">Older than {HISTORY_DAYS} days</h1>
        <p className="max-w-80 text-sm text-ink-muted">
          This chat is saved. {plan.canBuy ? `${upgrade} to open it again.` : plan.plan === "none" ? "Ask a team admin to subscribe to open it again." : null}
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          {plan.canBuy ? (
            <UpgradeButton plan={plan.canBuy} planId={plan.checkoutPlanId}>
              {upgrade}
            </UpgradeButton>
          ) : null}
          <ButtonLink href="/studio" variant="ghost" icon={Plus}>
            New chat
          </ButtonLink>
        </div>
      </CornerFrame>
    </Panel>
  );
}
