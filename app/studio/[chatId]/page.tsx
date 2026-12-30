import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChatWorkspace } from "@/components/studio/chat-workspace";
import { WorkspaceSkeleton } from "@/components/studio/skeletons";
import { requireWorkspace } from "@/lib/auth";
import { OldChatNote } from "@/components/studio/old-chat-note";
import { withSenders } from "@/lib/clerk/people";
import { getPlanView } from "@/lib/data/plan-view";
import { canDeleteChat } from "@/lib/data/deletion";
import { chatHeader, getChat } from "@/lib/data/studio";
import { getEntitlements } from "@/lib/entitlements";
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
  const session = await requireWorkspace();
  const chatId = parseId((await params).chatId);
  if (!chatId) notFound();

  const entitlements = await getEntitlements();
  const chat = await getChat(session.workspaceId, chatId, entitlements.historyCutoff);
  if (!chat) notFound(); // Missing, and in another workspace, look the same.
  const plan = await getPlanView(session.workspaceId);
  // This workspace's, but older than the plan's history: kept, and back on upgrade (plan 12).
  if (chat === "too_old") {
    const header = await chatHeader(session.workspaceId, chatId);
    const deletable = header ? { id: chatId, title: header.title, canDelete: canDeleteChat(session, header.userId) } : undefined;
    return <OldChatNote plan={plan} chat={deletable} />;
  }

  // In a team chat, each prompt shows who sent it, from Clerk (plan 09).
  return <ChatWorkspace chat={await withSenders(chat, session)} plan={plan} />;
}
