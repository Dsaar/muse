import type { Metadata } from "next";
import { Suspense } from "react";
import { ChatSidebar } from "@/components/studio/chat-sidebar";
import { ChatsProvider } from "@/components/studio/chats-context";
import { HeaderSkeleton } from "@/components/studio/skeletons";
import { StudioHeader } from "@/components/studio/studio-header";
import { requireWorkspace } from "@/lib/auth";
import { listChats } from "@/lib/data/studio";
import { getEntitlements } from "@/lib/entitlements";

export const metadata: Metadata = { title: "Studio · AdMuse" };

/**
 * The studio frame: header, then the chat list beside the page's two columns.
 * At 1280 px and up it's three columns, viewport tall, each scrolling inside.
 * From 768 px it's two (the list moves into a sheet), and below that one column
 * that scrolls as a page.
 */
export default function StudioLayout({ children }: LayoutProps<"/studio">) {
  // Started here, read once, shared by the sidebar and the phone sheet. Not awaited,
  // so the frame renders at once and only the list waits, behind its <Suspense>.
  // A failed read becomes null, so the frame stays and the page's error.tsx can show;
  // an error thrown in a layout would skip it. The session check's redirect isn't caught.
  // The open workspace's chats only: switching team changes the session, and the switcher then reloads /studio.
  // Without full history, only those active in the last 30 days (plan 12).
  const chats = requireWorkspace().then(async (session) =>
    getEntitlements()
      .then((entitlements) => listChats(session.workspaceId, entitlements.historyCutoff, session))
      .catch(() => null),
  );

  return (
    <ChatsProvider chats={chats}>
      <div className="flex min-h-dvh flex-col gap-4 p-4 md:h-dvh md:gap-8.5 md:px-5.5 md:pb-7 md:pt-5">
        <Suspense fallback={<HeaderSkeleton />}>
          <StudioHeader />
        </Suspense>
        <main className="grid grid-cols-1 gap-4 md:min-h-0 md:flex-1 md:grid-cols-[minmax(0,575fr)_minmax(0,489fr)] xl:grid-cols-[minmax(0,309fr)_minmax(0,575fr)_minmax(0,489fr)]">
          <ChatSidebar />
          {children}
        </main>
      </div>
    </ChatsProvider>
  );
}
