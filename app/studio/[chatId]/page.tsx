import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChatWorkspace } from "@/components/studio/chat-workspace";
import { WorkspaceSkeleton } from "@/components/studio/skeletons";
import { requireWorkspace } from "@/lib/auth";
import { getChat } from "@/lib/data/studio";
import { parseId } from "@/lib/studio/params";

/** One chat. The session read sits inside <Suspense>, so the frame shows at once. */
export default function ChatPage({ params }: PageProps<"/studio/[chatId]">) {
  return (
    <Suspense fallback={<WorkspaceSkeleton />}>
      <ChatView params={params} />
    </Suspense>
  );
}

async function ChatView({ params }: Pick<PageProps<"/studio/[chatId]">, "params">) {
  const { workspaceId } = await requireWorkspace();
  const chatId = parseId((await params).chatId);
  if (!chatId) notFound();

  const chat = await getChat(workspaceId, chatId);
  if (!chat) notFound(); // Missing, and in another workspace, look the same.

  return <ChatWorkspace chat={chat} />;
}
