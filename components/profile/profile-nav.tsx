"use client";

import { CreditCard, LogOut, SlidersHorizontal, UserRound } from "lucide-react";
import { SideNav, SideNavButton, SideNavLink } from "@/components/ui/side-nav";
import { useClerkScreens } from "./clerk-screens";

/**
 * The profile page's nav (plan 13): Profile is this page; Plan & Billing and Account
 * Settings open Clerk's own screens; Sign Out is Clerk's. From 1280 px Sign Out stands
 * apart, as in the design.
 */
export function ProfileNav({ className }: { className?: string }) {
  const screens = useClerkScreens();
  return (
    <SideNav label="Profile" size="lg" className={className}>
      <SideNavLink href="/profile" icon={UserRound} size="lg" active>
        Profile
      </SideNavLink>
      <SideNavButton icon={CreditCard} size="lg" onClick={screens.billing}>
        Plan &amp; Billing
      </SideNavButton>
      <SideNavButton icon={SlidersHorizontal} size="lg" onClick={screens.account}>
        Account Settings
      </SideNavButton>
      <SideNavButton icon={LogOut} size="lg" onClick={() => void screens.signOut()} className="xl:mt-8">
        Sign Out
      </SideNavButton>
    </SideNav>
  );
}
