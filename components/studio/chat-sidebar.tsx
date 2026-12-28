import { Plus } from "lucide-react";
import { Suspense } from "react";
import { Barcode } from "@/components/ui/barcode";
import { ButtonLink } from "@/components/ui/button";
import { CornerFrame } from "@/components/ui/corner-frame";
import { Divider } from "@/components/ui/divider";
import { Panel } from "@/components/ui/panel";
import { AccountMenu } from "./account-menu";
import { ChatList } from "./chat-list";
import { ChatListSkeleton } from "./skeletons";
import { TeamSwitcher } from "./team-switcher";

/** New chat, the recent chats, the team switcher and the account menu. Desktop only; below 1280 px the list opens in a sheet and the header holds the switcher and the account menu. */
export function ChatSidebar() {
  return (
    <Panel label="Chats" inset="frame" className="min-h-0 max-xl:hidden">
      <CornerFrame className="flex h-full min-h-0 flex-col px-2 pb-5 pt-10.5">
        <ButtonLink href="/studio" variant="ghost" size="lg" align="start" icon={Plus} className="w-full border border-line-soft">
          New chat
        </ButtonLink>
        <h2 className="mt-10 font-mono text-nav uppercase text-ink-muted">Recent</h2>
        <Divider className="mt-4.5" />
        <div className="-mx-2.5 mt-2 min-h-0 flex-1 overflow-y-auto px-2.5">
          <Suspense fallback={<ChatListSkeleton />}>
            <ChatList />
          </Suspense>
        </div>
        <Divider className="mt-4" />
        <div className="mt-3 flex flex-col gap-1">
          <TeamSwitcher variant="sidebar" />
          <AccountMenu variant="sidebar" />
        </div>
        <Barcode seed="admuse-studio" bars={40} className="mt-4 h-4 w-32 self-start pl-6" />
      </CornerFrame>
    </Panel>
  );
}
