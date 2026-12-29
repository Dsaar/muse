import type { LucideIcon } from "lucide-react";
import { cn } from "./cn";

export type TagTone = "mint" | "sand" | "outline" | "wash";

const tones: Record<TagTone, string> = {
  mint: "bg-mint",
  sand: "bg-sand",
  outline: "border border-line-soft",
  /** The credits pill look at md and sm: mint wash, mono type, a teal filled icon. */
  wash: "bg-mint-wash",
};

type TagProps = {
  tone?: TagTone;
  /** sm is the tighter tag, like AI ENHANCED and GENERATED. lg is the mono page tag, like SIGN IN. xl names a plan, like PRO. */
  size?: "md" | "sm" | "lg" | "xl";
  icon?: LucideIcon;
  /** An outline icon after the label, like the arrow on PRICING. */
  iconEnd?: LucideIcon;
  /** A teal status dot before the label, like AI ENHANCED. */
  dot?: boolean;
  className?: string;
  children: React.ReactNode;
};

/** A static label. Not interactive: use ChoiceChips for a choice. */
export function Tag({ tone = "outline", size = "md", icon: Icon, iconEnd: IconEnd, dot, className, children }: TagProps) {
  // Wash at md or sm is the credits pill look. At lg and xl it's only the color (plan 11: PRICING, FREE).
  const creditsLook = tone === "wash" && (size === "md" || size === "sm");
  return (
    <span
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-full uppercase text-ink",
        creditsLook
          ? "px-4 font-mono text-nav tracking-normal max-md:text-code"
          : size === "lg"
            ? "h-11 px-5 font-mono text-nav"
            : size === "xl"
              ? "h-11 px-5 font-display text-h2 font-bold"
              : cn("font-display font-medium", size === "md" ? "px-4 text-label-sm" : "px-3 text-label-xs"),
        tones[tone],
        className,
      )}
    >
      {dot ? <span aria-hidden className="size-3 rounded-full bg-teal" /> : null}
      {Icon ? (
        <Icon
          aria-hidden
          className={cn("shrink-0", creditsLook ? "size-5 text-teal" : "size-4")}
          fill={creditsLook ? "currentColor" : "none"}
          strokeWidth={creditsLook ? 1.5 : 1.75}
        />
      ) : null}
      {children}
      {IconEnd ? <IconEnd aria-hidden className="size-5 shrink-0" strokeWidth={1.75} /> : null}
    </span>
  );
}
