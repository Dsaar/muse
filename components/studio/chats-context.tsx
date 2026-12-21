"use client";

import { createContext, use } from "react";
import type { ChatSummary } from "@/lib/data/types";

/**
 * The layout reads the chat list once and shares the promise, so the desktop
 * sidebar and the phone sheet (which lives in the conversation's top bar) render
 * the same list without a second read. Read it with useChats() inside <Suspense>.
 */
const ChatsContext = createContext<Promise<ChatSummary[]> | null>(null);

export function ChatsProvider({ chats, children }: { chats: Promise<ChatSummary[]>; children: React.ReactNode }) {
  return <ChatsContext value={chats}>{children}</ChatsContext>;
}

export function useChats(): ChatSummary[] {
  const chats = use(ChatsContext);
  if (!chats) throw new Error("useChats must be used inside a ChatsProvider.");
  return use(chats);
}
