import { AppHeader } from "@/components/ui/app-header";
import { requireWorkspace } from "@/lib/auth";
import { getUsage } from "@/lib/data/studio";
import { AccountMenu } from "./account-menu";
import { TeamSwitcher } from "./team-switcher";

/**
 * The app header with the open workspace's numbers: a team's credits are its own pool (plan 09).
 * Reads the session, so it sits inside <Suspense>. The pricing page shows it too, signed in (plan 11).
 * If usage can't be read, the header shows without the credits pill, so the page's error state can show.
 */
export async function StudioHeader({ active = "studio" }: { active?: "studio" | "pricing" }) {
  const { workspaceId } = await requireWorkspace();
  const usage = await getUsage(workspaceId).catch(() => null);
  return (
    <AppHeader
      active={active}
      credits={usage ? usage.limit - usage.used : undefined}
      account={
        <>
          {/* From 1280 px the switcher sits in the sidebar, above the account row. */}
          <TeamSwitcher variant="header" className="xl:hidden" />
          <AccountMenu variant="header" />
        </>
      }
      className="shrink-0"
    />
  );
}
