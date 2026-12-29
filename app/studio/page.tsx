import { Suspense } from "react";
import { EmptyStudio } from "@/components/studio/empty-studio";
import { WorkspaceSkeleton } from "@/components/studio/skeletons";
import { requireWorkspace } from "@/lib/auth";
import { getPlanView } from "@/lib/data/plan-view";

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
  return <EmptyStudio plan={await getPlanView(workspaceId)} />;
}
