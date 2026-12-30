import { CalendarDays, Hourglass, Layers, Zap } from "lucide-react";
import { UpgradeButton } from "@/components/billing/upgrade-button";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { Tag } from "@/components/ui/tag";
import type { PlanView } from "@/lib/data/types";
import { plans } from "@/lib/plans";
import { BillingDate, ManagePlanButton } from "./plan-actions";

/** Who the numbers belong to: the open workspace (plan 13, the user's choice). */
export type WorkspaceView = { view: PlanView; isTeam: boolean; isAdmin: boolean };

const resetDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** Three cells in a row from 1024 px, split by thin rules; stacked below, split by lines. */
const cells = "grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)] lg:items-center lg:gap-6";
function Rule() {
  return <span aria-hidden className="h-px w-full bg-line-soft lg:h-18 lg:w-px" />;
}

function PlanButton({ view, isTeam, isAdmin }: WorkspaceView) {
  if (view.canBuy) {
    return (
      <UpgradeButton plan={view.canBuy} planId={view.checkoutPlanId} size="pill" bolt={false} arrow>
        {view.canBuy === "team" ? "Subscribe" : "Upgrade"}
      </UpgradeButton>
    );
  }
  // Clerk lets only a team's admins manage its subscription.
  if (isTeam && !isAdmin) {
    return (
      <Button variant="outline" size="pill" disabled>
        {view.plan === "none" ? "Ask a team admin" : "Managed by a team admin"}
      </Button>
    );
  }
  return <ManagePlanButton />;
}

/** The open workspace's plan, next billing date and the button that changes it (plan 13). */
export function PlanPanel({ view, isTeam, isAdmin }: WorkspaceView) {
  const paid = view.plan === "pro" || view.plan === "team";
  const name = view.plan === "none" ? "No plan" : plans[view.plan].name;
  return (
    <Panel label="Plan" inset="lg" rounded="2xl">
      <div className={cells}>
        <div className="flex flex-col items-start gap-3">
          <Tag tone="mint" size="xl" icon={Zap}>
            {name}
          </Tag>
          <p className="text-plan">{isTeam ? "This team's plan" : "Your current plan"}</p>
        </div>
        <Rule />
        <div className="flex items-center gap-6">
          <CalendarDays aria-hidden className="size-10 shrink-0" strokeWidth={1.5} />
          <div className="flex flex-col gap-1">
            <p className="text-body">Next billing date</p>
            {/* A div, not a p: while it loads, BillingDate shows a skeleton block. */}
            <div className="whitespace-nowrap font-display text-h2 font-bold">
              <BillingDate paid={paid} isTeam={isTeam} />
            </div>
          </div>
        </div>
        <Rule />
        <div className="lg:justify-self-end">
          <PlanButton view={view} isTeam={isTeam} isAdmin={isAdmin} />
        </div>
      </div>
    </Panel>
  );
}

/** Generations used and left this month in the open workspace's pool, and when it resets (plan 13). */
export function UsagePanel({ view, isTeam }: Pick<WorkspaceView, "view" | "isTeam">) {
  return (
    <Panel label="Usage" inset="lg" rounded="2xl">
      <div className={cells}>
        <div className="flex flex-col gap-1">
          <p className="font-display text-name font-bold">Usage</p>
          <p className="text-body">{isTeam ? "This team's monthly usage" : "Your monthly generation usage"}</p>
        </div>
        <Rule />
        <div className="flex items-center gap-6">
          <Layers aria-hidden className="size-10 shrink-0" strokeWidth={1.5} />
          <div className="flex flex-col gap-1">
            <p className="font-display text-name font-bold">{view.used}</p>
            <p className="text-body">Generations used</p>
          </div>
        </div>
        <Rule />
        <div className="flex items-center gap-6">
          <Hourglass aria-hidden className="size-10 shrink-0" strokeWidth={1.5} />
          <div className="flex flex-col gap-1">
            <p className="font-display text-name font-bold">{view.left}</p>
            <p className="text-body">{view.plan === "none" ? "No plan yet" : "Remaining generations"}</p>
            <p className="font-mono text-code text-ink-muted">Resets on {resetDate.format(view.resetsOn)}</p>
          </div>
        </div>
      </div>
    </Panel>
  );
}

/** While the session and the pool load. */
export function PlanPanelsSkeleton() {
  return (
    <div role="status" aria-label="Loading your plan" className="flex flex-col gap-4">
      <div aria-hidden className="h-32 rounded-2xl border border-line bg-paper" />
      <div aria-hidden className="h-33 rounded-2xl border border-line bg-paper" />
    </div>
  );
}
