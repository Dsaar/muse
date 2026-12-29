"use client";

import { useState } from "react";
import { CreditNote } from "@/components/billing/credit-note";
import { UpgradeButton } from "@/components/billing/upgrade-button";
import { OldChatNote } from "@/components/studio/old-chat-note";
import { VariationPicker } from "@/components/studio/variation-picker";
import { Button } from "@/components/ui/button";
import { PlanPill } from "@/components/ui/app-header";
import type { PlanView } from "@/lib/data/types";
import { creditBlock } from "@/lib/studio/credits-copy";

/*
 * Plan 12: the pieces billing added. Sample values only: no plan id is passed, so every
 * Upgrade here shows its unavailable state and no checkout opens.
 */
const resetsOn = new Date("2027-01-01T00:00:00Z");
const base: PlanView = { plan: "free", used: 3, limit: 10, left: 7, maxVariations: 2, resetsOn, canBuy: "pro", checkoutPlanId: null };
const freeOut: PlanView = { ...base, used: 10, left: 0 };
const freeOne: PlanView = { ...base, used: 9, left: 1 };
const teamNoPlanAdmin: PlanView = { ...base, plan: "none", limit: 0, left: 0, maxVariations: 0, canBuy: "team" };
const teamNoPlanMember: PlanView = { ...teamNoPlanAdmin, canBuy: null };
const proOut: PlanView = { ...base, plan: "pro", used: 200, limit: 200, left: 0, maxVariations: 4, canBuy: null };

function Label({ children }: { children: React.ReactNode }) {
  return <p className="font-mono text-code uppercase text-ink-muted">{children}</p>;
}

export function BillingStates() {
  const [freeCount, setFreeCount] = useState(2);
  const [proCount, setProCount] = useState(4);
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <Label>Plan pill: the number always, the plan from 768 px, LEFT from 1280 px</Label>
        <div className="flex flex-wrap items-center gap-4">
          <PlanPill planName="Free" left={7} href="/pricing" />
          <PlanPill planName="Free" left={0} href="/pricing" />
          <PlanPill planName="Pro" left={186} />
          <PlanPill planName="Team" left={412} />
          <PlanPill planName="Team" left={null} />
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <Label>Upgrade (opens Clerk&apos;s checkout; here without a plan id, so unavailable)</Label>
        <div className="flex flex-wrap items-center gap-4">
          <UpgradeButton plan="pro" planId={null} size="snug">
            Upgrade
          </UpgradeButton>
          <UpgradeButton plan="team" planId={null} size="snug">
            Subscribe
          </UpgradeButton>
          <UpgradeButton plan="pro" planId={null} size="xl" variant="action" bolt={false} arrow>
            Upgrade to Pro
          </UpgradeButton>
          <Button variant="outline" size="xl" aria-disabled>
            Current plan
          </Button>
          <Button variant="outline" size="xl" aria-disabled>
            Ask your team admin
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <Label>Variations: Free (2, the Pro tag), Pro with 3 left</Label>
        <VariationPicker value={freeCount} onChange={setFreeCount} max={2} left={7} />
        <VariationPicker value={proCount > 3 ? 3 : proCount} onChange={setProCount} max={4} left={3} compact />
      </div>

      <div className="flex max-w-xl flex-col gap-3">
        <Label>Composer notes</Label>
        <CreditNote message={creditBlock(freeOne, 2) ?? ""} plan={freeOne} />
        <CreditNote message={creditBlock(freeOut, 2) ?? ""} plan={freeOut} />
        <CreditNote message={creditBlock(proOut, 2) ?? ""} plan={proOut} />
        <CreditNote message={creditBlock(teamNoPlanAdmin, 2) ?? ""} plan={teamNoPlanAdmin} />
        <CreditNote message={creditBlock(teamNoPlanMember, 2) ?? ""} plan={teamNoPlanMember} />
      </div>

      <div className="flex flex-col gap-3">
        <Label>A chat older than 30 days, on Free</Label>
        <div className="grid grid-cols-1 md:grid-cols-2">
          <OldChatNote plan={base} />
        </div>
      </div>
    </div>
  );
}
