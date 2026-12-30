import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "./cn";

/** md: the board's compact rows. lg: the profile page's rows, 50 px tall with an ink outline (plan 13). */
export type SideNavSize = "md" | "lg";

const sizes: Record<SideNavSize, { row: string; idle: string; icon: string }> = {
  md: {
    row: "h-8 gap-6 rounded-full px-5 text-sm",
    idle: "border border-line-soft hover:border-ink hover:bg-mint-soft",
    icon: "size-4.5",
  },
  lg: {
    row: "h-12.5 gap-7.5 rounded-lg px-6 text-plan",
    idle: "border-[1.5px] border-ink hover:bg-mint-soft",
    icon: "size-5.5",
  },
};

function itemClasses(active: boolean, size: SideNavSize, className?: string) {
  return cn(
    "focus-ring flex w-full cursor-pointer items-center font-medium text-ink transition",
    "active:translate-y-px disabled:pointer-events-none disabled:opacity-50",
    sizes[size].row,
    active ? "bg-yellow" : sizes[size].idle,
    className,
  );
}

export function SideNav({ label, size = "md", className, children }: { label: string; size?: SideNavSize; className?: string; children: React.ReactNode }) {
  return (
    <nav aria-label={label} className={className}>
      <ul className={cn("flex flex-col", size === "lg" ? "gap-3" : "gap-2")}>{children}</ul>
    </nav>
  );
}

type SideNavLinkProps = ComponentProps<typeof Link> & { icon: LucideIcon; active?: boolean; size?: SideNavSize };

export function SideNavLink({ icon: Icon, active = false, size = "md", className, children, ...props }: SideNavLinkProps) {
  return (
    <li>
      <Link aria-current={active ? "page" : undefined} className={itemClasses(active, size, className)} {...props}>
        <Icon aria-hidden className={cn("shrink-0", sizes[size].icon)} strokeWidth={1.75} />
        {children}
      </Link>
    </li>
  );
}

type SideNavButtonProps = ComponentProps<"button"> & { icon: LucideIcon; size?: SideNavSize };

/** A nav row that acts rather than navigates, like Sign Out. */
export function SideNavButton({ icon: Icon, size = "md", className, children, type = "button", ...props }: SideNavButtonProps) {
  return (
    <li>
      <button type={type} className={itemClasses(false, size, className)} {...props}>
        <Icon aria-hidden className={cn("shrink-0", sizes[size].icon)} strokeWidth={1.75} />
        {children}
      </button>
    </li>
  );
}
