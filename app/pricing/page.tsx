import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { FreePlanAction, FreePlanActionFallback, PaidPlanAction } from "@/components/pricing/plan-actions";
import { PlanCard } from "@/components/pricing/plan-card";
import { PricingFooter } from "@/components/pricing/pricing-footer";
import { PricingHeader } from "@/components/pricing/pricing-header";
import { PricingPhoto } from "@/components/pricing/pricing-photo";
import { HeaderSkeleton } from "@/components/studio/skeletons";
import { CornerFrame } from "@/components/ui/corner-frame";
import { Tag } from "@/components/ui/tag";
import { featuredPlan, planOrder, plans } from "@/lib/plans";

export const metadata: Metadata = { title: "Pricing · AdMuse" };

/**
 * Public. The plans come from lib/plans.ts and prerender; only the header and Free's
 * button read the session, each behind its own <Suspense>. Payments aren't connected
 * (plan 11), so the paid buttons say so instead of acting.
 *
 * From 1440 px (wide, the design's width): the intro and photo on the left, three cards on the right. From 1024 px
 * the intro moves above three cards. Below that it's one column, cards first, no photo.
 */
export default function PricingPage() {
  return (
    <div className="flex min-h-dvh flex-col gap-4 p-4 md:gap-8.5 md:px-5.5 md:pb-6 md:pt-5">
      <Suspense fallback={<HeaderSkeleton />}>
        <PricingHeader />
      </Suspense>

      <CornerFrame className="lg:mx-9 lg:mt-10">
        <main className="mx-auto grid w-full max-w-130 grid-cols-1 gap-5 px-5 py-8 md:px-8 lg:max-w-none lg:grid-cols-3 lg:px-6 lg:py-10 wide:grid-cols-[minmax(0,340fr)_repeat(3,minmax(0,300fr))] wide:pb-0 wide:pl-5 wide:pr-0 wide:pt-8">
          <div className="flex flex-col lg:col-span-3 wide:col-span-1">
            <Tag tone="wash" size="lg" iconEnd={ArrowRight} className="self-start">
              Pricing
            </Tag>
            <h1 className="mt-6 font-display text-h1 font-bold uppercase wide:mt-10.5 wide:text-hero-sm">
              <span className="block">Choose</span>
              <span className="block">your plan</span>
            </h1>
            <p className="mt-4 max-w-68 text-body wide:mt-7 wide:pl-3 wide:text-plan">Generate, edit, and create high{"\u2011"}impact product ads with AI.</p>
            <PricingPhoto className="mt-auto max-wide:hidden" />
          </div>

          {planOrder.map((key) => {
            const plan = plans[key];
            const featured = key === featuredPlan;
            const free = plan.priceUsd === 0;
            return (
              <PlanCard
                key={key}
                plan={plan}
                featured={featured}
                note={free ? "No card needed." : "Payments open soon."}
                className="wide:mb-16 wide:mt-5"
                action={(noteId) =>
                  free ? (
                    <Suspense fallback={<FreePlanActionFallback label={plan.cta} />}>
                      <FreePlanAction label={plan.cta} />
                    </Suspense>
                  ) : (
                    <PaidPlanAction label={plan.cta} featured={featured} noteId={noteId} />
                  )
                }
              />
            );
          })}
        </main>
      </CornerFrame>

      <PricingFooter />
    </div>
  );
}
