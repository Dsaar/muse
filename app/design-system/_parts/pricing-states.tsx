import { ArrowRight } from "lucide-react";
import { PlanActionFallback } from "@/components/pricing/plan-actions";
import { PlanCard } from "@/components/pricing/plan-card";
import { Button } from "@/components/ui/button";
import { Divider } from "@/components/ui/divider";
import { Tag } from "@/components/ui/tag";
import { featuredPlan, planOrder, plans } from "@/lib/plans";

/*
 * Plan 11: the pieces the pricing page added. The page tag (wash, lg, an arrow after),
 * the plan tags (xl), the tall sentence case buttons (xl, the outline variant, an icon
 * after, and unavailable), the soft divider, and the three cards from the catalog.
 */
export function PricingStates() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-4">
        <Tag tone="wash" size="lg" iconEnd={ArrowRight}>
          Pricing
        </Tag>
        <Tag tone="wash" size="xl">
          Free
        </Tag>
        <Tag tone="mint" size="xl">
          Pro
        </Tag>
        <Button variant="outline" size="xl">
          Get started
        </Button>
        <Button variant="action" size="xl" iconEnd={ArrowRight}>
          Upgrade to Pro
        </Button>
        <Button variant="action" size="xl" iconEnd={ArrowRight} aria-disabled>
          Unavailable
        </Button>
      </div>
      <Divider tone="soft" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {planOrder.map((key) => {
          const plan = plans[key];
          const free = plan.priceUsd === 0;
          return (
            <PlanCard
              key={key}
              plan={plan}
              featured={key === featuredPlan}
              note={free ? "No card needed." : plan.payer === "organization" ? "Billed to the team." : "Cancel anytime."}
              // Signed out, every card's button is sign up (plan 12); the signed in states are in the Billing panel.
              action={() => <PlanActionFallback label={plan.cta} featured={key === featuredPlan} />}
            />
          );
        })}
      </div>
    </div>
  );
}
