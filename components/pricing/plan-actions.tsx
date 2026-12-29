import { auth } from "@clerk/nextjs/server";
import { ArrowRight } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";

/** Free's button before the session is read: sign up is right for anyone who isn't signed in. */
export function FreePlanActionFallback({ label }: { label: string }) {
  return (
    <ButtonLink href="/sign-up" variant="outline" size="xl" className="w-full">
      {label}
    </ButtonLink>
  );
}

/** Free's button: sign up, or straight to the studio when signed in. Reads the session, so it sits inside <Suspense>. */
export async function FreePlanAction({ label }: { label: string }) {
  const { userId } = await auth();
  return (
    <ButtonLink href={userId ? "/studio" : "/sign-up"} variant="outline" size="xl" className="w-full">
      {label}
    </ButtonLink>
  );
}

/**
 * A paid plan's button while payments aren't connected. It stays focusable
 * (aria-disabled, not disabled) so a screen reader finds it and hears why, from
 * the note under it. It has no handler, so it does nothing.
 */
export function PaidPlanAction({ label, featured = false, noteId }: { label: string; featured?: boolean; noteId: string }) {
  return (
    <Button variant={featured ? "action" : "outline"} size="xl" iconEnd={featured ? ArrowRight : undefined} aria-disabled aria-describedby={noteId} className="w-full">
      {label}
    </Button>
  );
}
