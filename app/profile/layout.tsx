import type { Metadata } from "next";
import { Suspense } from "react";
import { HeaderSkeleton } from "@/components/studio/skeletons";
import { StudioHeader } from "@/components/studio/studio-header";

export const metadata: Metadata = { title: "Profile · AdMuse" };

/** The profile frame: the app header (no nav item is active), then the page (plan 13). */
export default function ProfileLayout({ children }: LayoutProps<"/profile">) {
  return (
    <div className="flex min-h-dvh flex-col gap-4 p-4 md:gap-8.5 md:px-5.5 md:pb-6 md:pt-5">
      <Suspense fallback={<HeaderSkeleton />}>
        <StudioHeader active={null} />
      </Suspense>
      {children}
    </div>
  );
}
