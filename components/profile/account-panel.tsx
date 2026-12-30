"use client";

import { useUser } from "@clerk/nextjs";
import { Link2, LockKeyhole, Mail, type LucideIcon } from "lucide-react";
import Image from "next/image";
import { Block } from "@/components/studio/skeletons";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { useClerkScreens } from "./clerk-screens";

function Row({ icon: Icon, label, children, action }: { icon: LucideIcon; label: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-5 gap-y-1 py-3.5 md:grid-cols-[auto_minmax(0,16rem)_minmax(0,1fr)_auto] md:py-2.5">
      <Icon aria-hidden className="size-5.5 shrink-0" strokeWidth={1.75} />
      <span className="text-plan font-medium">{label}</span>
      <span className="col-start-2 row-start-2 min-w-0 text-plan md:col-start-3 md:row-start-1">{children}</span>
      {action ? <span className="col-start-3 row-span-2 row-start-1 md:col-start-4 md:row-span-1">{action}</span> : null}
    </li>
  );
}

/**
 * Email, password and connected accounts, read live from Clerk (plan 13). Change opens
 * Clerk's security screen. Each connected account shows the provider's icon as Clerk serves it.
 */
export function AccountPanel() {
  const { isLoaded, user } = useUser();
  const screens = useClerkScreens();

  return (
    <Panel label="Account" inset="lg" rounded="2xl" className="md:py-3">
      {!isLoaded || !user ? (
        <div role="status" aria-label="Loading your account" className="flex flex-col gap-6 py-3">
          <Block className="h-5 w-3/4" />
          <Block className="h-5 w-2/3" />
          <Block className="h-5 w-1/2" />
        </div>
      ) : (
        <ul className="flex flex-col divide-y divide-line-faint">
          <Row icon={Mail} label="Email">
            <span className="block truncate">{user.primaryEmailAddress?.emailAddress ?? "None"}</span>
          </Row>
          <Row
            icon={LockKeyhole}
            label="Password"
            action={
              <Button variant="outline" size="sm-pill" onClick={screens.security}>
                {user.passwordEnabled ? "Change" : "Set"}
              </Button>
            }
          >
            {user.passwordEnabled ? <span aria-label="Set">••••••••</span> : "Not set"}
          </Row>
          <Row icon={Link2} label="Connected accounts">
            {user.externalAccounts.length === 0 ? (
              "None"
            ) : (
              <span className="flex flex-wrap gap-2">
                {user.externalAccounts.map((account) => (
                  <span key={account.id} className="inline-flex h-10 items-center gap-2.5 rounded-full border border-line-faint px-4 text-body">
                    <Image src={`https://img.clerk.com/static/${account.provider}.svg`} alt="" width={20} height={20} unoptimized />
                    {account.providerTitle()}
                  </span>
                ))}
              </span>
            )}
          </Row>
        </ul>
      )}
    </Panel>
  );
}
