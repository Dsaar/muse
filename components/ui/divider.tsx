import { cn } from "./cn";

const tones = {
  faint: "bg-line-faint",
  /** Lighter, inside a card, like between a plan's price and its list (plan 11). */
  soft: "bg-sand",
};

export function Divider({ tone = "faint", className }: { tone?: keyof typeof tones; className?: string }) {
  return <hr className={cn("h-px border-0", tones[tone], className)} />;
}
