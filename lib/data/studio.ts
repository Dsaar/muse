/**
 * The studio's data layer. Pages and route handlers call these with the caller's
 * userId; components only ever see the returned objects (lib/data/types.ts).
 *
 * Today every function reads the read-only sample. The database plan rewrites the
 * bodies against Postgres and keeps the signatures, so nothing else changes.
 * Not yours and not found look the same: null.
 */
import { io } from "next/cache";
import { planLimits } from "@/lib/plans";
import { BROKEN_CHAT_ID, SAMPLE_OWNER_ID, sampleChats, type SampleChat } from "./sample/fixtures";
import type { Asset, Chat, ChatSummary, Format, MessageStatus, Usage } from "./types";

/** Where the data comes from, so the UI can label sample data honestly. */
export const dataSource: "sample" | "database" = "sample";

/** The sample is built relative to now. io() keeps the clock read out of any prerender. */
async function now(): Promise<Date> {
  await io();
  return new Date();
}

/**
 * Until the database plan every signed in user sees the sample as their own: its
 * owner becomes whoever is asking. Other users' sample chats stay theirs, so "not
 * yours" still looks like "not found".
 */
async function chatsOwnedBy(userId: string): Promise<SampleChat[]> {
  return sampleChats(await now())
    .map((chat) => (chat.ownerId === SAMPLE_OWNER_ID ? { ...chat, ownerId: userId } : chat))
    .filter((chat) => chat.ownerId === userId);
}

function strip({ ownerId, ...chat }: SampleChat): Chat {
  void ownerId;
  return chat;
}

/** The user's chats, newest first. */
export async function listChats(userId: string): Promise<ChatSummary[]> {
  return (await chatsOwnedBy(userId))
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
    .map(({ id, title, thumb, updatedAt }) => ({ id, title, thumb, updatedAt }));
}

/** One chat with its messages, or null when it doesn't exist or isn't the user's. */
export async function getChat(userId: string, chatId: string): Promise<Chat | null> {
  if (chatId === BROKEN_CHAT_ID) throw new Error("The sample data layer failed to read this chat.");
  const chat = (await chatsOwnedBy(userId)).find((c) => c.id === chatId);
  return chat ? strip(chat) : null;
}

/** The statuses of one message's generations, for polling. */
export async function getMessageStatus(userId: string, messageId: string): Promise<MessageStatus | null> {
  for (const chat of await chatsOwnedBy(userId)) {
    const message = chat.messages.find((m) => m.id === messageId);
    if (message) return { id: message.id, generations: message.generations.map(({ id, status }) => ({ id, status })) };
  }
  return null;
}

async function findAsset(userId: string, assetId: string): Promise<Asset | null> {
  for (const chat of await chatsOwnedBy(userId))
    for (const message of chat.messages)
      for (const generation of message.generations) if (generation.asset?.id === assetId) return generation.asset;
  return null;
}

/**
 * Where to download an asset in a format, or null when there's nothing to download.
 * Later: a signed Cloudinary attachment URL with the crop, made at click time.
 * Sample: the original file, uncropped.
 */
export async function getDownloadUrl(userId: string, assetId: string, format: Format): Promise<string | null> {
  const asset = await findAsset(userId, assetId);
  if (!asset) return null;
  if (format === "16:9") return asset.fill169?.src ?? null;
  return asset.full.src;
}

/** Generations used this UTC month: every one that didn't fail, since failures are refunded. */
export async function getUsage(userId: string): Promise<Usage> {
  const today = await now();
  const monthStart = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1);
  const used = (await chatsOwnedBy(userId))
    .flatMap((chat) => chat.messages)
    .filter((message) => message.createdAt.getTime() >= monthStart)
    .flatMap((message) => message.generations)
    .filter((generation) => generation.status !== "failed").length;
  const plan = "pro";
  return { plan, used, limit: planLimits[plan].monthlyGenerations, maxVariations: planLimits[plan].maxVariations };
}
