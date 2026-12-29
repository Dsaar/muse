"use client";

import { useClerk } from "@clerk/nextjs";
import { CheckoutButton } from "@clerk/nextjs/experimental";
import { ArrowRight, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button, type ButtonSize, type ButtonVariant } from "@/components/ui/button";

/** Shown when the plan id couldn't be read from Clerk: the button stays, says why, and does nothing. */
export const PAYMENTS_UNAVAILABLE = "Payments are unavailable. Try again soon.";

type UpgradeButtonProps = {
  /** Pro for a person, Team for the open team (its admin). */
  plan: "pro" | "team";
  /** Clerk's plan id, from the server (lib/clerk/checkout.ts). Null when it couldn't be read. */
  planId: string | null;
  children?: React.ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** The filled bolt before the label. Plain values only: server components render this button (icons can't cross). */
  bolt?: boolean;
  /** An arrow after the label, like the pricing page's featured button. */
  arrow?: boolean;
  className?: string;
};

/**
 * Opens Clerk's checkout drawer for one plan (plan 12). Clerk takes the card and owns the
 * subscription. When it completes, the session token is reloaded so has() sees the new
 * plan, then the server components read again, so the header shows it at once. Only for
 * signed in people: Team needs the team open (Clerk throws without an active organization).
 */
export function UpgradeButton({ plan, planId, children = "Upgrade", variant = "action", size = "md", bolt = true, arrow = false, className }: UpgradeButtonProps) {
  const icon = bolt ? Zap : undefined;
  const iconEnd = arrow ? ArrowRight : undefined;
  const clerk = useClerk();
  const router = useRouter();

  if (!planId) {
    return (
      <Button variant={variant} size={size} icon={icon} iconEnd={iconEnd} aria-disabled title={PAYMENTS_UNAVAILABLE} className={className}>
        {children}
      </Button>
    );
  }

  async function completed() {
    await clerk.session?.reload();
    router.refresh();
  }

  return (
    <CheckoutButton planId={planId} planPeriod="month" for={plan === "team" ? "organization" : "user"} onSubscriptionComplete={() => void completed()}>
      <Button variant={variant} size={size} icon={icon} iconEnd={iconEnd} iconFilled={bolt} className={className}>
        {children}
      </Button>
    </CheckoutButton>
  );
}
