"use client";

import { ArrowRight, CreditCard, LogOut, Pencil, SlidersHorizontal, UserRound } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Panel } from "@/components/ui/panel";
import { SideNav, SideNavButton, SideNavLink } from "@/components/ui/side-nav";

/* Plan 13: the primitives the profile page added. Sample values only. */

function Label({ children }: { children: React.ReactNode }) {
  return <p className="font-mono text-code uppercase text-ink-muted">{children}</p>;
}

export function ProfileStates() {
  const [open, setOpen] = useState(false);
  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
      <div className="flex flex-col gap-3">
        <Label>Button sizes pill and sm-pill</Label>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" size="pill" icon={Pencil}>
            Edit Profile
          </Button>
          <Button variant="action" size="pill" iconEnd={ArrowRight}>
            Manage Plan
          </Button>
          <Button variant="outline" size="sm-pill">
            Change
          </Button>
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <Label>Side nav, size lg</Label>
        <SideNav label="Profile sample" size="lg" className="max-w-104">
          <SideNavLink href="#" icon={UserRound} size="lg" active>
            Profile
          </SideNavLink>
          <SideNavButton icon={CreditCard} size="lg">
            Plan &amp; Billing
          </SideNavButton>
          <SideNavButton icon={SlidersHorizontal} size="lg">
            Account Settings
          </SideNavButton>
          <SideNavButton icon={LogOut} size="lg" className="mt-8">
            Sign Out
          </SideNavButton>
        </SideNav>
      </div>
      <div className="flex flex-col gap-3">
        <Label>Panel inset lg, rounded 2xl</Label>
        <Panel label="Sample box" inset="lg" rounded="2xl">
          <p className="font-display text-name font-bold">Usage</p>
          <p className="text-body">Your monthly generation usage</p>
        </Panel>
      </div>
      <div className="flex flex-col gap-3">
        <Label>Dialog, side center</Label>
        <Button onClick={() => setOpen(true)} className="self-start">
          Open confirm
        </Button>
        <Dialog open={open} onClose={() => setOpen(false)} title="Delete chat?" side="center">
          <p className="text-body">A centred confirmation on the native dialog. Esc, the backdrop and Close all shut it.</p>
        </Dialog>
      </div>
    </div>
  );
}
