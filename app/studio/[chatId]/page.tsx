import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChatWorkspace } from "@/components/studio/chat-workspace";
import { WorkspaceSkeleton } from "@/components/studio/skeletons";
import { requireUserId } from "@/lib/auth";
import { dataSource, getChat, getUsage } from "@/lib/data/studio";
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
  const userId = await requireUserId();
  const chatId = parseId((await params).chatId);
  if (!chatId) notFound();

  const [chat, usage] = await Promise.all([getChat(userId, chatId), getUsage(userId)]);
  if (!chat) notFound(); // Missing and not yours look the same.

  return <ChatWorkspace chat={chat} usage={usage} sample={dataSource === "sample"} />;
}
