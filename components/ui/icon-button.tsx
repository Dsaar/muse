import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "./cn";

type IconButtonProps = Omit<ComponentProps<"button">, "children"> & {
  icon: LucideIcon;
  /** Read by screen readers, since the button has no visible text. */
  label: string;
};

export function IconButton({ icon: Icon, label, className, type = "button", ...props }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        "focus-ring inline-flex h-10 w-11.5 shrink-0 cursor-pointer items-center justify-center rounded-md",
        "border border-line-faint bg-cream text-ink shadow-raised transition",
        "hover:border-line-soft hover:bg-paper active:translate-y-px active:shadow-none",
        "disabled:pointer-events-none disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <Icon aria-hidden className="size-5" strokeWidth={1.75} />
    </button>
  );
}
