import { Suspense } from "react";
import { AccountPanel } from "@/components/profile/account-panel";
import { DeleteAccountPanel } from "@/components/profile/delete-account";
import { IdentityRow } from "@/components/profile/identity-row";
import { PlanPanel, PlanPanelsSkeleton, UsagePanel } from "@/components/profile/plan-panels";
import { ProfileNav } from "@/components/profile/profile-nav";
import { ProfilePhotoCard } from "@/components/profile/profile-photo-card";
import { Barcode } from "@/components/ui/barcode";
import { CornerFrame } from "@/components/ui/corner-frame";
import { GlowStreak } from "@/components/ui/glow-streak";
import { requireWorkspace } from "@/lib/auth";
import { getPlanView } from "@/lib/data/plan-view";

/**
 * The profile (plan 13). Who the person is comes live from Clerk in the browser; the plan
 * and pool are the open workspace's, read on the server inside <Suspense>, the same as the
 * header pill. Every Edit, Change and Manage opens Clerk's own screens.
 *
 * From 1280 px: the photo card and nav on the left, the profile on the right, as designed
 * at 1440 (at 1024 the left column is too narrow for its labels). Below: one column, the
 * profile first and the nav last, without the decoration.
 */
export default function ProfilePage() {
  return (
    <main className="grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,418fr)_minmax(0,881fr)] xl:gap-11 xl:px-7.5 xl:pt-4">
      <div className="relative order-last flex flex-col gap-10 xl:order-none xl:gap-15 xl:px-6 xl:pb-4 xl:pt-5.5">
        {/* The column's four corner marks, from 1280 px. */}
        <div aria-hidden className="pointer-events-none absolute inset-0 max-xl:hidden">
          <CornerFrame className="size-full" />
        </div>
        <ProfilePhotoCard className="max-xl:hidden" />
        <ProfileNav />
        <Barcode seed="admuse-profile" bars={40} className="mt-auto h-4 w-41 self-start pl-2.5 max-xl:hidden" />
      </div>

      <div className="relative flex min-w-0 flex-col">
        <Decoration />
        <h1 className="font-display text-hero-sm font-bold xl:text-title">My Profile</h1>
        <p className="mt-3.5 font-display text-lede">Manage your account and subscription</p>

        <div className="mt-8 xl:mt-11.5">
          <IdentityRow />
        </div>

        <div className="mt-8 flex flex-col gap-4 xl:mt-10">
          <Suspense fallback={<PlanPanelsSkeleton />}>
            <PlanAndUsage />
          </Suspense>
        </div>

        <h2 className="mt-6 font-display text-name font-bold">Account</h2>
        <div className="mt-3.5 flex flex-col gap-4">
          <AccountPanel />
          <DeleteAccountPanel />
        </div>
      </div>
    </main>
  );
}

/** The open workspace's plan and pool. Reads the session, so it streams inside <Suspense>. */
async function PlanAndUsage() {
  const session = await requireWorkspace();
  const view = await getPlanView(session.workspaceId);
  return (
    <>
      <PlanPanel view={view} isTeam={session.isTeam} isAdmin={session.isAdmin} />
      <UsagePanel view={view} isTeam={session.isTeam} />
    </>
  );
}

/** The right column's corner marks, vertical barcode, teal streak and thin arc. Decorative, from 1280 px. */
function Decoration() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 max-xl:hidden">
      <div className="absolute inset-0 -bottom-10">
        <CornerFrame corners={["tr", "br"]} className="size-full" />
      </div>
      <Barcode seed="admuse-profile-side" bars={44} vertical className="absolute right-3 top-4 h-39 w-5" />
      <GlowStreak angle={-50} className="right-[12%] top-[7%] w-60" />
      <div className="absolute right-[6%] top-[9%] h-50 w-100 overflow-hidden">
        <div className="size-100 rounded-full border border-line-faint" />
      </div>
    </div>
  );
}
