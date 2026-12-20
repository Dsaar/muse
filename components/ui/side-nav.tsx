import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "./cn";

function itemClasses(active: boolean, className?: string) {
  return cn(
    "focus-ring flex h-8 w-full cursor-pointer items-center gap-6 rounded-full px-5 text-sm font-medium text-ink transition",
    "active:translate-y-px disabled:pointer-events-none disabled:opacity-50",
    active ? "bg-yellow" : "border border-line-soft hover:border-ink hover:bg-mint-soft",
    className,
  );
}

export function SideNav({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <nav aria-label={label} className={className}>
      <ul className="flex flex-col gap-2">{children}</ul>
    </nav>
  );
}

type SideNavLinkProps = ComponentProps<typeof Link> & { icon: LucideIcon; active?: boolean };

export function SideNavLink({ icon: Icon, active = false, className, children, ...props }: SideNavLinkProps) {
  return (
    <li>
      <Link aria-current={active ? "page" : undefined} className={itemClasses(active, className)} {...props}>
        <Icon aria-hidden className="size-4.5 shrink-0" strokeWidth={1.75} />
        {children}
      </Link>
    </li>
  );
}

type SideNavButtonProps = ComponentProps<"button"> & { icon: LucideIcon };

/** A nav row that acts rather than navigates, like Sign Out. */
export function SideNavButton({ icon: Icon, className, children, type = "button", ...props }: SideNavButtonProps) {
  return (
    <li>
      <button type={type} className={itemClasses(false, className)} {...props}>
        <Icon aria-hidden className="size-4.5 shrink-0" strokeWidth={1.75} />
        {children}
      </button>
    </li>
  );
}
