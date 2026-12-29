import Link from "next/link";
import { Bell, Box, ChevronDown, Tag, Zap, type LucideIcon } from "lucide-react";
import type { StaticImageData } from "next/image";
import { Avatar } from "./avatar";
import { cn } from "./cn";
import { Logo } from "./logo";

type TopNavLinkProps = { href: string; icon: LucideIcon; active?: boolean; children: React.ReactNode };

export function TopNavLink({ href, icon: Icon, active = false, children }: TopNavLinkProps) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "focus-ring flex h-11.5 flex-1 items-center justify-center gap-4 rounded-full px-6 font-mono text-nav uppercase transition md:flex-none md:px-5 xl:px-8",
        "active:translate-y-px",
        active ? "bg-ink text-cream" : "text-ink hover:bg-sand",
      )}
    >
      <Icon aria-hidden className="size-6" strokeWidth={1.5} />
      {children}
    </Link>
  );
}

export type PlanPillProps = {
  /** The plan's name, like "Free" or "Team". */
  planName: string;
  /** Generations left this period. Null for a team without a plan. */
  left: number | null;
  /** Makes the pill a link, like to /pricing on phones where Upgrade has no room. */
  href?: string;
  className?: string;
};

/**
 * The open workspace's plan and generations left (plan 12): FREE · 7 LEFT. Below 1280 px
 * the header also holds the team switcher (plan 09) and only the number fits (a team
 * without a plan shows 0); from 1280 px the switcher has moved to the sidebar and the pill
 * reads in full, TEAM · NO PLAN for a team without one. Screen readers hear the whole
 * sentence, and pointers get it as a tooltip, at every width.
 */
export function PlanPill({ planName, left, href, className }: PlanPillProps) {
  const spoken = left === null ? `${planName}, no plan yet` : `${planName} plan, ${left} ${left === 1 ? "generation" : "generations"} left this month`;
  const classes = cn(
    "inline-flex h-9 shrink-0 items-center gap-2.5 rounded-full bg-mint-wash px-3 font-mono text-nav uppercase tracking-normal md:px-4",
    href && "focus-ring transition hover:bg-mint",
    className,
  );
  const tooltip = left === null ? `${planName}: no plan yet` : `${planName}: ${left} left this month`;
  const content = (
    <>
      <Zap aria-hidden className="size-5 text-teal" fill="currentColor" strokeWidth={1.5} />
      <span aria-hidden className="flex items-center gap-2">
        <span className="max-xl:hidden">{planName} ·</span>
        {left === null ? (
          <>
            {/* A team without a plan: 0 below 1280 px, where the header is full, and the words from there. */}
            <span className="xl:hidden">0</span>
            <span className="max-xl:hidden">No plan</span>
          </>
        ) : (
          <>
            <span>{left}</span>
            <span className="max-xl:hidden">left</span>
          </>
        )}
      </span>
      <span className="sr-only">{spoken}</span>
    </>
  );
  return href ? (
    <Link href={href} className={classes} title={tooltip}>
      {content}
    </Link>
  ) : (
    <span className={classes} title={tooltip}>
      {content}
    </span>
  );
}

export function NotificationButton({ unread = false }: { unread?: boolean }) {
  return (
    <button
      type="button"
      aria-label={unread ? "Notifications, unread" : "Notifications"}
      className="focus-ring relative inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line transition hover:bg-sand active:translate-y-px md:size-13"
    >
      <Bell aria-hidden className="size-5.5" strokeWidth={1.75} />
      {unread ? <span aria-hidden className="absolute right-2.5 top-2.5 size-2.5 rounded-full border-2 border-paper bg-teal" /> : null}
    </button>
  );
}

type AvatarButtonProps = { src?: StaticImageData | string; name: string };

export function AvatarButton({ src, name }: AvatarButtonProps) {
  return (
    <button
      type="button"
      aria-label="Account menu"
      aria-haspopup="menu"
      className="focus-ring inline-flex shrink-0 cursor-pointer items-center gap-3 rounded-full transition hover:opacity-85"
    >
      <Avatar src={src} alt={name} className="size-11 md:size-13.5" />
      <ChevronDown aria-hidden className="size-5 max-lg:hidden" strokeWidth={1.75} />
    </button>
  );
}

export type AppHeaderProps = {
  active?: "studio" | "pricing";
  /** The plan pill. Left out when signed out, with account, so only the bell shows. */
  plan?: PlanPillProps;
  /** An Upgrade button beside the pill, when something can be bought here (plan 12). */
  upgrade?: React.ReactNode;
  /** The account menu or an AvatarButton. Left out when signed out. */
  account?: React.ReactNode;
  unreadNotifications?: boolean;
  className?: string;
};

/** The app's top bar. Every value comes in as a prop, so it holds no data of its own. */
export function AppHeader({ active, plan, upgrade, account, unreadNotifications, className }: AppHeaderProps) {
  return (
    <header
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-3 rounded-2xl md:gap-x-4 lg:gap-x-6 border border-line bg-paper px-4 py-3 shadow-panel",
        "md:grid md:h-18.5 md:grid-cols-[4fr_auto_5fr] md:px-6 md:py-0 xl:px-10",
        className,
      )}
    >
      <Link href="/" aria-label="AdMuse home" className="focus-ring justify-self-start rounded-md">
        <Logo className="max-lg:hidden" />
        <Logo markOnly className="lg:hidden" />
      </Link>

      <nav aria-label="Main" className="order-last flex w-full gap-2 md:order-none md:w-auto lg:gap-3 xl:gap-7">
        <TopNavLink href="/studio" icon={Box} active={active === "studio"}>
          Studio
        </TopNavLink>
        <TopNavLink href="/pricing" icon={Tag} active={active === "pricing"}>
          Pricing
        </TopNavLink>
      </nav>

      <div className="ml-auto flex items-center gap-2 md:ml-0 md:justify-self-end lg:gap-4 xl:gap-5 2xl:gap-8">
        {plan ? <PlanPill {...plan} /> : null}
        {upgrade ? <div className="max-xl:hidden">{upgrade}</div> : null}
        <NotificationButton unread={unreadNotifications} />
        {account}
      </div>
    </header>
  );
}
