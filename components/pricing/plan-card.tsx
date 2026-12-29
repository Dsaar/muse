import { Check } from "lucide-react";
import { useId } from "react";
import { cn } from "@/components/ui/cn";
import { Divider } from "@/components/ui/divider";
import { GlowStreak } from "@/components/ui/glow-streak";
import { Tag } from "@/components/ui/tag";
import type { Plan } from "@/lib/plans";
import { planLines } from "./plan-lines";

type PlanCardProps = {
  plan: Plan;
  /** The recommended plan: a mint tag and a teal glow in the corner. */
  featured?: boolean;
  /** The button, given the id of the note under it for aria-describedby. */
  action: (noteId: string) => React.ReactNode;
  note: string;
  className?: string;
};

/** One plan on the pricing page. Every number comes from the catalog in lib/plans.ts. */
export function PlanCard({ plan, featured = false, action, note, className }: PlanCardProps) {
  const titleId = useId();
  const noteId = useId();
  return (
    <article
      aria-labelledby={titleId}
      className={cn(
        "relative isolate flex flex-col overflow-hidden rounded-2xl border border-line-soft bg-paper p-6 shadow-panel",
        "wide:px-5.5 wide:pb-7 wide:pt-10.5 2xl:px-9",
        className,
      )}
    >
      {featured ? <GlowStreak angle={42} className="-right-20 top-14 -z-10 h-14 w-80 opacity-80" /> : null}

      <h2 id={titleId} className="self-start">
        <Tag size="xl" tone={featured ? "mint" : "wash"}>
          {plan.name}
        </Tag>
      </h2>

      <p className="mt-6 flex items-baseline gap-2">
        <span className="font-display text-h1 font-bold wide:text-hero">${plan.priceUsd}</span>
        <span className="text-body wide:text-plan">/ month</span>
      </p>
      {/* Room for the longest blurb, so every card's divider and list start level: 3 lines at 1024 px and from 1440 px, 2 between. */}
      <p className="mt-4 text-body lg:min-h-[3lh] xl:min-h-[2lh] wide:mt-5 wide:min-h-[3lh] wide:text-plan">{plan.blurb}</p>

      <Divider tone="soft" className="my-6" />

      <ul className="flex flex-col gap-3.5 wide:gap-4">
        {planLines(plan).map((line) => (
          <li key={`${line.before}${line.strong}${line.after}`} className="flex items-start gap-3.5 text-body 2xl:text-plan">
            <Check aria-hidden className="size-5.5 shrink-0 2xl:mt-0.5 2xl:size-6" strokeWidth={2.25} />
            <span>
              {line.before}
              {line.strong ? <strong className="font-semibold">{line.strong}</strong> : null}
              {line.after}
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-auto flex flex-col pt-8">
        {action(noteId)}
        <p id={noteId} className="mt-3 text-center font-mono text-code text-ink-subtle">{note}</p>
      </div>
    </article>
  );
}
