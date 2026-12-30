"use client";

import { Ellipsis, PencilLine, Trash2 } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { DeleteChatDialog } from "./delete-chat-dialog";

const NOT_ALLOWED = "Only the person who started it or a team admin can delete it";

const item = "focus-ring flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-ink transition hover:bg-mint-soft disabled:cursor-default disabled:opacity-50 disabled:hover:bg-transparent";

/**
 * The ⋯ on a chat row: a small menu with Delete chat, and Rename for later (plan 13).
 * The menu is a native popover, so it sits in the top layer (the sidebar's scroll box and
 * the phone sheet can't clip it), and Esc or a click outside closes it. It opens under the
 * button, right aligned, placed from the button's position when it opens.
 */
export function ChatOptions({ chatId, title, canDelete, className }: { chatId: string; title: string; canDelete: boolean; className?: string }) {
  const menuId = useId();
  const menu = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLDivElement>(null);
  const [confirming, setConfirming] = useState(false);

  function place() {
    const anchor = button.current?.getBoundingClientRect();
    const popover = menu.current;
    if (!anchor || !popover) return;
    popover.style.top = `${anchor.bottom + 4}px`;
    popover.style.left = `${Math.max(8, anchor.right - popover.offsetWidth)}px`;
  }

  function startDelete() {
    menu.current?.hidePopover();
    setConfirming(true);
  }

  return (
    <div className={className}>
      <div ref={button}>
        <IconButton
          tone="bare"
          icon={Ellipsis}
          label={`Options for ${title}`}
          aria-haspopup="menu"
          onClick={() => {
            menu.current?.togglePopover();
            place();
          }}
        />
      </div>
      <div
        ref={menu}
        id={menuId}
        popover="auto"
        role="menu"
        aria-label={`Options for ${title}`}
        className="fixed m-0 w-48 rounded-xl border border-line bg-paper p-1.5 text-ink shadow-raised"
      >
        <button type="button" role="menuitem" className={item} disabled title="Rename comes later">
          <PencilLine aria-hidden className="size-4.5" strokeWidth={1.75} />
          Rename
        </button>
        <button type="button" role="menuitem" className={item} disabled={!canDelete} title={canDelete ? undefined : NOT_ALLOWED} onClick={startDelete}>
          <Trash2 aria-hidden className="size-4.5" strokeWidth={1.75} />
          Delete chat
        </button>
      </div>
      <DeleteChatDialog chatId={chatId} title={title} open={confirming} onClose={() => setConfirming(false)} />
    </div>
  );
}

/** Delete chat as a plain button, for the older chat note, where the chat isn't in the list (plan 13). */
export function DeleteChatButton({ chatId, title }: { chatId: string; title: string }) {
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      <Button icon={Trash2} onClick={() => setConfirming(true)}>
        Delete chat
      </Button>
      <DeleteChatDialog chatId={chatId} title={title} open={confirming} onClose={() => setConfirming(false)} />
    </>
  );
}
