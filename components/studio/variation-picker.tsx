"use client";

import { ChoiceChips } from "@/components/ui/choice-chips";
import { Tag } from "@/components/ui/tag";
import { cn } from "@/components/ui/cn";
import { DEFAULT_VARIATIONS, plans, variationChoices } from "@/lib/plans";

type VariationPickerProps = {
  value: number;
  onChange: (count: number) => void;
  /** The plan's most variations per prompt. */
  max: number;
  /** Generations left: counts above it are disabled too, while at least the default fits. */
  left: number;
  /** Narrow chips, for the composer's Generate line. Default: the ratio chips' width, as in the new chat panel. */
  compact?: boolean;
  className?: string;
};

/**
 * How many variations Generate makes (plan 12): 2, 3 or 4, each costing 1 generation.
 * Counts above the plan's maximum are disabled with the Pro tag beside them; counts above
 * what's left are disabled too. The server checks both again.
 */
export function VariationPicker({ value, onChange, max, left, compact = false, className }: VariationPickerProps) {
  const upTo = Math.min(max, left >= DEFAULT_VARIATIONS ? left : max);
  const why = max === 0 ? undefined : max < plans.pro.maxVariations ? `${plans.pro.maxVariations} variations come with ${plans.pro.name}` : left < max ? `${left} generations left` : undefined;
  const options = variationChoices.map((count) => ({ value: String(count), label: String(count), disabled: count !== DEFAULT_VARIATIONS && count > upTo }));
  return (
    <span className={cn("flex flex-wrap items-center gap-x-3 gap-y-2", className)}>
      {/* Disabled chips let the pointer through, so the wrapper's title shows on them. */}
      <span title={why}>
        <ChoiceChips label={why ? `Variations. ${why}.` : "Variations"} options={options} value={String(value)} onValueChange={(next) => onChange(Number(next))} fit={compact} className={compact ? "gap-2" : undefined} />
      </span>
      {/* The Pro hint is for Free; a team without a plan is told to subscribe instead. */}
      {max > 0 && max < plans.pro.maxVariations ? (
        <Tag tone="mint" size="sm">
          {plans.pro.name}
        </Tag>
      ) : null}
    </span>
  );
}
