import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "./cn";

const tones = {
  /** The raised square button from the board. */
  raised: "h-10 w-11.5 rounded-md border border-line-faint bg-cream shadow-raised hover:border-line-soft hover:bg-paper active:shadow-none",
  /** Just the icon, with a round hover, like the "…" on a chat row. */
  bare: "size-9 rounded-full hover:bg-sand",
};

type IconButtonProps = Omit<ComponentProps<"button">, "children"> & {
  icon: LucideIcon;
  /** Read by screen readers, since the button has no visible text. */
  label: string;
  tone?: keyof typeof tones;
};

export function IconButton({ icon: Icon, label, tone = "raised", className, title, type = "button", ...props }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={title ?? label}
      className={cn(
        "focus-ring inline-flex shrink-0 cursor-pointer items-center justify-center text-ink transition",
        "active:translate-y-px disabled:pointer-events-none disabled:opacity-50",
        tones[tone],
        className,
      )}
      {...props}
    >
      <Icon aria-hidden className="size-5" strokeWidth={1.75} />
    </button>
  );
}
