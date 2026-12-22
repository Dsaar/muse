import { AppHeader } from "@/components/ui/app-header";
import { requireUserId } from "@/lib/auth";
import { getUsage } from "@/lib/data/studio";
import { AccountMenu } from "./account-menu";

/** The app header with the signed in user's numbers. Reads the session, so it sits inside <Suspense>. */
export async function StudioHeader() {
  const userId = await requireUserId();
  const usage = await getUsage(userId);
  return <AppHeader active="studio" credits={usage.limit - usage.used} account={<AccountMenu variant="header" />} className="shrink-0" />;
}
