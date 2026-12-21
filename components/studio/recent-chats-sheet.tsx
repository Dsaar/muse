"use client";

import { PanelLeftOpen, Plus } from "lucide-react";
import { usePathname } from "next/navigation";
import { Suspense, useState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { ChatList } from "./chat-list";
import { ChatListSkeleton } from "./skeletons";

/** Below 1280 px: a button that opens the recent chats in a left sheet. */
export function RecentChatsSheet({ className }: { className?: string }) {
  const [openOn, setOpenOn] = useState<string | null>(null);
  const pathname = usePathname();
  // Open only on the page it was opened from, so any navigation closes it.
  const open = openOn === pathname;
  const close = () => setOpenOn(null);

  return (
    <div className={className}>
      <IconButton icon={PanelLeftOpen} label="Recent chats" onClick={() => setOpenOn(pathname)} />
      <Dialog open={open} onClose={close} title="Recent">
        <div className="flex flex-col gap-4">
          <ButtonLink href="/studio" variant="ghost" align="start" icon={Plus} onClick={close} className="w-full">
            New chat
          </ButtonLink>
          <Suspense fallback={<ChatListSkeleton />}>
            <div className="px-2.5">
              <ChatList onNavigate={close} />
            </div>
          </Suspense>
        </div>
      </Dialog>
    </div>
  );
}
