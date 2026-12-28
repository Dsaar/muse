"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { Ellipsis } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { IconButton } from "@/components/ui/icon-button";
import { ImageTile } from "@/components/ui/image-tile";
import { useChats } from "./chats-context";
import { LocalTime } from "./local-time";

/** The recent chats. The open one is mint, with aria-current. */
export function ChatList({ onNavigate }: { onNavigate?: () => void }) {
  const chats = useChats();
  const { chatId } = useParams<{ chatId?: string }>();
  // The list is the open workspace's (plan 09): a team's starts empty.
  const { orgId } = useAuth();

  if (chats === null) {
    return <p className="py-6 font-mono text-code uppercase text-ink-subtle">Couldn&apos;t load chats</p>;
  }

  if (chats.length === 0) {
    return <p className="py-6 font-mono text-code uppercase text-ink-subtle">{orgId ? "No team chats yet" : "No chats yet"}</p>;
  }

  return (
    <ul className="flex flex-col">
      {chats.map((chat) => {
        const active = chat.id === chatId;
        return (
          <li key={chat.id} className={cn("relative border-b py-1.5", active ? "border-transparent" : "border-line-faint")}>
            <Link
              href={`/studio/${chat.id}`}
              aria-current={active ? "page" : undefined}
              onClick={onNavigate}
              className={cn(
                "focus-ring -mx-2.5 flex items-center gap-3 rounded-lg py-1.75 pl-2.5 pr-10 transition-colors",
                active ? "bg-mint" : "hover:bg-mint-soft",
              )}
            >
              <ImageTile src={chat.thumb.src} alt="" sizes="64px" className="size-16 shrink-0" />
              <span className="flex min-w-0 flex-col gap-1.5">
                <span className="truncate text-body font-medium leading-tight">{chat.title}</span>
                <LocalTime date={chat.updatedAt} className="font-mono text-code text-ink-muted" />
              </span>
            </Link>
            <IconButton
              tone="bare"
              icon={Ellipsis}
              label={`Options for ${chat.title}`}
              title="Rename and delete come later"
              disabled
              className="absolute right-0 top-1/2 -translate-y-1/2"
            />
          </li>
        );
      })}
    </ul>
  );
}
