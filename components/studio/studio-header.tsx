import { AppHeader } from "@/components/ui/app-header";
import { getViewer, requireUserId } from "@/lib/auth";
import { getUsage } from "@/lib/data/studio";

/** The app header with the signed in user's numbers. Reads the session, so it sits inside <Suspense>. */
export async function StudioHeader() {
  const userId = await requireUserId();
  const [viewer, usage] = await Promise.all([getViewer(userId), getUsage(userId)]);
  return <AppHeader active="studio" credits={usage.limit - usage.used} user={viewer} className="shrink-0" />;
}
