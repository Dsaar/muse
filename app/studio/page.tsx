import { Suspense } from "react";
import { EmptyStudio } from "@/components/studio/empty-studio";
import { WorkspaceSkeleton } from "@/components/studio/skeletons";
import { requireWorkspace } from "@/lib/auth";
import { getUsage } from "@/lib/data/studio";

/** A new chat: upload a product photo and describe the ad. */
export default function NewChatPage() {
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <NewChatView />
    </Suspense>
  );
}

async function NewChatView() {
  const { workspaceId } = await requireWorkspace();
  const usage = await getUsage(workspaceId);
  return <EmptyStudio usage={usage} />;
}
