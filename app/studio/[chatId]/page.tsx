import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChatWorkspace } from "@/components/studio/chat-workspace";
import { WorkspaceSkeleton } from "@/components/studio/skeletons";
import { requireWorkspace } from "@/lib/auth";
import { OldChatNote } from "@/components/studio/old-chat-note";
import { withSenders } from "@/lib/clerk/people";
import { getPlanView } from "@/lib/data/plan-view";
import { getChat } from "@/lib/data/studio";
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
  if (chat === "too_old") return <OldChatNote plan={plan} />;

  // In a team chat, each prompt shows who sent it, from Clerk (plan 09).
  return <ChatWorkspace chat={await withSenders(chat, session)} plan={plan} />;
}
