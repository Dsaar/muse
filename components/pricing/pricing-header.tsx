import { auth } from "@clerk/nextjs/server";
import { StudioHeader } from "@/components/studio/studio-header";
import { AppHeader } from "@/components/ui/app-header";

/**
 * The pricing page is public, so this reads the session with auth(), not
 * requireWorkspace(), which would send a signed out visitor to sign in.
 * Signed in, it's the studio header (credits, team switcher, account menu);
 * signed out, the plain one. Reads the session, so it sits inside <Suspense>.
 */
export async function PricingHeader() {
  const { userId } = await auth();
  if (!userId) return <AppHeader active="pricing" className="shrink-0" />;
  return <StudioHeader active="pricing" />;
}
