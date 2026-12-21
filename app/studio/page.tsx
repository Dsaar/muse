import { Suspense } from "react";
import { EmptyStudio } from "@/components/studio/empty-studio";
import { WorkspaceSkeleton } from "@/components/studio/skeletons";
import { requireUserId } from "@/lib/auth";
import { dataSource, getUsage } from "@/lib/data/studio";

/** A new chat: upload a product photo and describe the ad. */
export default function NewChatPage() {
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <NewChatView />
    </Suspense>
  );
}

async function NewChatView() {
  const userId = await requireUserId();
  const usage = await getUsage(userId);
  return <EmptyStudio usage={usage} sample={dataSource === "sample"} />;
}
