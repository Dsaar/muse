import { cn } from "@/components/ui/cn";
import { Tag } from "@/components/ui/tag";

const tints = [
  { name: "Paper", fill: "bg-paper" },
  { name: "Sand", fill: "bg-sand" },
  { name: "Mint soft", fill: "bg-mint-soft" },
  { name: "Mint wash", fill: "bg-mint-wash" },
  { name: "Teal deep", fill: "bg-teal-deep" },
  { name: "Ink muted", fill: "bg-ink-muted" },
  { name: "Ink subtle", fill: "bg-ink-subtle" },
  { name: "Line", fill: "bg-line" },
  { name: "Line soft", fill: "bg-line-soft" },
  { name: "Line faint", fill: "bg-line-faint" },
];

const radii = [
  { name: "sm 6", className: "rounded-sm" },
  { name: "md 10", className: "rounded-md" },
  { name: "lg 14", className: "rounded-lg" },
  { name: "xl 16", className: "rounded-xl" },
  { name: "2xl 24", className: "rounded-2xl" },
  { name: "full", className: "rounded-full" },
];

/** Tokens sampled from the board but not shown on it, so they can be inspected too. */
export function ExtraTokens() {
  return (
    <div className="grid gap-8 md:grid-cols-[3fr_2fr]">
      <div className="flex flex-col gap-3">
        <p className="text-sm font-semibold">Sampled tints</p>
        <ul className="grid grid-cols-5 gap-3">
          {tints.map((tint) => (
            <li key={tint.name} className="flex flex-col gap-1.5">
              <span aria-hidden className={cn("h-10 rounded-md border border-line-faint", tint.fill)} />
              <span className="text-xs text-ink-muted">{tint.name}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <p className="text-sm font-semibold">Label face</p>
          <p className="font-mono text-nav uppercase">Share Tech Mono · Studio · 240 credits</p>
        </div>
        <div className="flex flex-col gap-3">
          <p className="text-sm font-semibold">Auth page (plan 03)</p>
          <Tag tone="mint" size="lg" className="self-start">
            Sign in
          </Tag>
          <p className="font-display text-title font-bold">Title 66</p>
          <p className="font-mono text-lede text-ink-muted">Lede 21, mono</p>
        </div>
        <div className="flex flex-col gap-3">
          <p className="text-sm font-semibold">Pricing page (plan 11)</p>
          <p className="text-plan">Plan 19, card copy and its buttons</p>
          <p className="text-sm text-ink-muted">Breakpoint wide, 1440 px: the intro beside three cards</p>
        </div>
        <div className="flex flex-col gap-3">
          <p className="text-sm font-semibold">Profile page (plan 13)</p>
          <p className="font-display text-name font-bold">Name 34</p>
        </div>
        <div className="flex flex-col gap-3">
          <p className="text-sm font-semibold">Radii and glow</p>
          <ul className="flex flex-wrap items-end gap-4">
            {radii.map((radius) => (
              <li key={radius.name} className="flex flex-col items-center gap-1.5">
                <span aria-hidden className={cn("size-12 border border-line bg-mint-soft", radius.className)} />
                <span className="text-xs text-ink-muted">{radius.name}</span>
              </li>
            ))}
            <li className="flex flex-col items-center gap-1.5">
              <span aria-hidden className="size-12 rounded-lg bg-teal shadow-glow" />
              <span className="text-xs text-ink-muted">glow</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
