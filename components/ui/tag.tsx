import type { LucideIcon } from "lucide-react";
import { cn } from "./cn";

export type TagTone = "mint" | "sand" | "outline";

const tones: Record<TagTone, string> = {
  mint: "bg-mint",
  sand: "bg-sand",
  outline: "border border-line-soft",
};

type TagProps = {
  tone?: TagTone;
  /** sm is the tighter tag, like AI ENHANCED and GENERATED. */
  size?: "md" | "sm";
  icon?: LucideIcon;
  /** A teal status dot before the label, like AI ENHANCED. */
  dot?: boolean;
  className?: string;
  children: React.ReactNode;
};

/** A static label. Not interactive: use ChoiceChips for a choice. */
export function Tag({ tone = "outline", size = "md", icon: Icon, dot, className, children }: TagProps) {
  return (
    <span
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-full font-display font-medium uppercase text-ink",
        size === "md" ? "px-4 text-label-sm" : "px-3 text-label-xs",
        tones[tone],
        className,
      )}
    >
      {dot ? <span aria-hidden className="size-3 rounded-full bg-teal" /> : null}
      {Icon ? <Icon aria-hidden className="size-4" strokeWidth={1.75} /> : null}
      {children}
    </span>
  );
}
