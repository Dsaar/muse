import Link from "next/link";
import { ArrowRight, type LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "./cn";

type ActionCardProps = Omit<ComponentProps<typeof Link>, "children"> & {
  icon: LucideIcon;
  title: string;
  description: string;
};

/** A card that leads somewhere: icon tile, title, description and an arrow. */
export function ActionCard({ icon: Icon, title, description, className, ...props }: ActionCardProps) {
  return (
    <Link
      className={cn(
        "focus-ring group flex items-center gap-4 rounded-lg border border-line py-6 pl-3.5 pr-3 transition",
        "hover:border-ink hover:bg-cream active:translate-y-px",
        className,
      )}
      {...props}
    >
      <span className="flex size-14 shrink-0 items-center justify-center rounded-lg bg-mint">
        <Icon aria-hidden className="size-7" strokeWidth={1.5} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-body font-semibold leading-tight">{title}</span>
        <span className="text-xs tracking-tight text-ink-muted">{description}</span>
      </span>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-line transition group-hover:bg-ink group-hover:text-cream">
        <ArrowRight aria-hidden className="size-4.5 transition group-hover:translate-x-0.5" strokeWidth={1.75} />
      </span>
    </Link>
  );
}
