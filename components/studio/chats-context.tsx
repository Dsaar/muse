"use client";

import { createContext, use } from "react";
import type { ChatSummary } from "@/lib/data/types";

/**
 * The layout reads the chat list once and shares the promise, so the desktop
 * sidebar and the phone sheet (which lives in the conversation's top bar) render
 * the same list without a second read. Read it with useChats() inside <Suspense>.
 * null means the read failed.
 */
const ChatsContext = createContext<Promise<ChatSummary[] | null> | null>(null);

export function ChatsProvider({ chats, children }: { chats: Promise<ChatSummary[] | null>; children: React.ReactNode }) {
  return <ChatsContext value={chats}>{children}</ChatsContext>;
}

export function useChats(): ChatSummary[] | null {
  const chats = use(ChatsContext);
  if (!chats) throw new Error("useChats must be used inside a ChatsProvider.");
  return use(chats);
}
