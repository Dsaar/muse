/**
 * The studio's data layer. Pages and route handlers call these with the session's
 * workspace (the open team's id, or the user's own id for Personal, plan 09);
 * components only ever see the returned objects (lib/data/types.ts).
 *
 * Every query filters by workspaceId (invariant 1). Children reach their chat through
 * composite foreign keys on (chatId, workspaceId), so an include from a chat in the
 * workspace can only return rows of that workspace. Not yours and not found look the
 * same: null.
 *
 * Every function awaits io() before its first query: the Prisma runtime gives each
 * query a crypto.randomUUID() id, which Cache Components refuses during runtime
 * prerendering, even after the session read (AGENTS.md: Cache Components and the clock).
 */
import { io } from "next/cache";
import { db } from "@/prisma/db";
import { nextPeriodStart, periodStart, type Entitlements } from "@/lib/entitlements";
import { generationsLeft } from "@/lib/jobs/credits";
import { downloadName } from "@/lib/actions/presentation";
import { lineageIn, versionLabel } from "@/lib/studio/versions";
import { canDeleteChat, type Deleter } from "./deletion";
import { assetImages, downloadUrl, formatViews } from "./images";
import type { Asset, Chat, ChatSummary, FillState, Format, Generation, GenerationStatus, Message, MessageKind, MessageStatus, Usage } from "./types";

type StoredAsset = {
  id: string;
  kind: "upload" | "generated";
  generationId: string | null;
  parentId: string | null;
  publicId: string;
  version: number;
  format: "jpg" | "png" | "webp";
  width: number;
  height: number;
  headline: string | null;
};

type StoredGeneration = { id: string; slot: number; status: GenerationStatus; createdAt: Date; finishedAt: Date | null };

const kindLabels: Record<MessageKind, string> = {
  generate: "Variation",
  edit: "Edit",
  background: "New background",
  remove: "Removed",
  fill169: "16:9 version",
};

function cut(text: string, max: number) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** Alt text for a result: what was asked for, built from its message (docs/data-model.md, View fields). */
function resultAlt(kind: MessageKind, prompt: string | null, slot: number) {
  const label = kind === "generate" ? `${kindLabels.generate} ${slot}` : kindLabels[kind];
  return prompt ? `${label}: ${cut(prompt, 80)}` : label;
}

/** A retry takes its original's slot, so a message shows the newest job in each slot. */
function newestPerSlot<T extends { slot: number; createdAt: Date }>(generations: T[]): T[] {
  const bySlot = new Map<number, T>();
  for (const generation of generations) {
    const current = bySlot.get(generation.slot);
    if (!current || generation.createdAt > current.createdAt) bySlot.set(generation.slot, generation);
  }
  return [...bySlot.values()].sort((a, b) => a.slot - b.slot);
}

function productImages(upload: StoredAsset) {
  return assetImages(upload, "Product photo");
}

/** Who is looking at the list, for each chat's Delete (plan 13). */
type Viewer = Pick<Deleter, "userId" | "isTeam" | "isAdmin">;

/**
 * The workspace's chats, most recently active first. Deleted chats are gone at once.
 * Without full history (plan 12), only chats active since the cutoff: older ones stay saved.
 */
export async function listChats(workspaceId: string, historyCutoff: Date | null, viewer: Viewer): Promise<ChatSummary[]> {
  await io();
  const live = db.orm.public.Chat.where({ workspaceId }).where((c) => c.deletedAt.isNull());
  const shown = historyCutoff ? live.where((c) => c.lastActivityAt.gte(historyCutoff)) : live;
  const chats = await shown
    .orderBy((c) => c.lastActivityAt.desc())
    .include("assets", (a) => a.where({ kind: "upload" }))
    .all();

  // Every chat is created with its product photo in one transaction, so `upload` is always there.
  return chats.flatMap(({ id, title, userId, lastActivityAt, assets }) => {
    const upload = assets[0];
    return upload ? [{ id, title, thumb: productImages(upload).thumb, updatedAt: lastActivityAt, canDelete: canDeleteChat(viewer, userId) }] : [];
  });
}

/** A live chat's title and creator, for the older chat note's Delete (plan 13). Null when it isn't the workspace's. */
export async function chatHeader(workspaceId: string, chatId: string): Promise<{ title: string; userId: string } | null> {
  await io();
  const chat = await db.orm.public.Chat.where({ id: chatId, workspaceId })
    .where((c) => c.deletedAt.isNull())
    .first();
  return chat ? { title: chat.title, userId: chat.userId } : null;
}

/**
 * One chat with its messages, or null when it doesn't exist, is deleted, or is in another
 * workspace. "too_old" when it's this workspace's but older than the plan's history
 * (plan 12): only after the workspace matched, so a stranger still gets null.
 */
export async function getChat(workspaceId: string, chatId: string, historyCutoff: Date | null = null): Promise<Chat | "too_old" | null> {
  await io();
  const chat = await db.orm.public.Chat.where({ id: chatId, workspaceId })
    .where((c) => c.deletedAt.isNull())
    .include("assets")
    .include("messages", (m) =>
      m
        .orderBy((message) => message.createdAt.asc())
        .include("generations", (g) => g.include("creditEntries", (c) => c.where({ reason: "refund" }).count())),
    )
    .first();
  if (!chat) return null;
  if (historyCutoff && chat.lastActivityAt < historyCutoff) return "too_old";

  const upload = chat.assets.find((asset) => asset.kind === "upload");
  if (!upload) throw new Error(`Chat ${chat.id} has no product photo.`);

  // Which message and slot made each result, for its alt text.
  const madeBy = new Map<string, { kind: MessageKind; prompt: string | null; slot: number }>();
  for (const message of chat.messages)
    for (const generation of message.generations) madeBy.set(generation.id, { kind: message.kind, prompt: message.prompt, slot: generation.slot });

  const assetByGeneration = new Map(chat.assets.filter((a) => a.generationId).map((a) => [a.generationId as string, a]));

  // Make 16:9 (plan 10): each image's one fill message, its newest job, and the stored fill once it succeeded.
  const fills = new Map<string, { state: FillState; result: StoredAsset | null }>();
  for (const message of chat.messages) {
    if (message.kind !== "fill169") continue;
    const newest = newestPerSlot(message.generations)[0];
    if (!newest) continue;
    const succeeded = message.generations.find((g) => g.status === "succeeded");
    fills.set(message.sourceAssetId, {
      state: { messageId: message.id, generationId: newest.id, status: newest.status, refunded: newest.creditEntries > 0 },
      result: (succeeded && assetByGeneration.get(succeeded.id)) || null,
    });
  }

  // Versions (plan 08): the steps up through parentId to the Generate variation, which is V1.
  const assetById = new Map(chat.assets.map((asset) => [asset.id, asset]));
  const lineageOf = lineageIn(chat.assets, (generationId) => madeBy.get(generationId)?.slot);

  function toAsset(stored: StoredAsset): Asset {
    const source = stored.generationId ? madeBy.get(stored.generationId) : undefined;
    const alt = source ? resultAlt(source.kind, source.prompt, source.slot) : "Product photo";
    const { full, thumb } = assetImages(stored, alt);
    const fill = fills.get(stored.id);
    return {
      id: stored.id,
      full,
      thumb,
      parentId: stored.parentId,
      ...lineageOf(stored),
      headline: stored.headline,
      views: formatViews(stored, fill?.result ?? null, stored.headline, alt),
      fill: fill?.state ?? null,
    };
  }

  /** What an edit turn shows about the version it came from. */
  function sourceOf(kind: MessageKind, sourceAssetId: string): Message["source"] {
    if (kind === "generate") return null;
    const stored = assetById.get(sourceAssetId);
    if (!stored) return null;
    const { version, variation } = lineageOf(stored);
    return { thumb: assetImages(stored, `Variation ${variation}, version ${version}`).thumb, label: versionLabel(variation, version) };
  }

  function toGeneration(generation: StoredGeneration & { creditEntries: number }): Generation {
    const asset = assetByGeneration.get(generation.id);
    return {
      id: generation.id,
      status: generation.status,
      asset: asset ? toAsset(asset) : null,
      refunded: generation.creditEntries > 0,
      finishedAt: generation.finishedAt,
    };
  }

  const messages: Message[] = chat.messages
    // A 16:9 fill is shown on its source image, not as a turn in the conversation.
    .filter((message) => message.kind !== "fill169")
    .map((message) => ({
      id: message.id,
      kind: message.kind,
      senderId: message.userId,
      sender: null,
      prompt: message.prompt,
      sourceAssetId: message.sourceAssetId,
      source: sourceOf(message.kind, message.sourceAssetId),
      createdAt: message.createdAt,
      generations: newestPerSlot(message.generations).map(toGeneration),
    }));

  const product = productImages(upload);
  return {
    id: chat.id,
    title: chat.title,
    thumb: product.thumb,
    updatedAt: chat.lastActivityAt,
    product: product.full,
    selectedAssetId: chat.selectedAssetId,
    messages,
  };
}

/** The statuses of one message's generations, for polling. Null for a message in a chat older than the plan's history. */
export async function getMessageStatus(workspaceId: string, messageId: string, historyCutoff: Date | null = null): Promise<MessageStatus | null> {
  await io();
  const message = await db.orm.public.Message.where({ id: messageId, workspaceId })
    .include("generations", (g) => g.select("id", "slot", "status", "createdAt"))
    .first();
  if (!message) return null;
  if (historyCutoff) {
    const chat = await db.orm.public.Chat.where({ id: message.chatId, workspaceId }).first();
    if (!chat || chat.lastActivityAt < historyCutoff) return null;
  }
  return { id: message.id, generations: newestPerSlot(message.generations).map(({ id, status }) => ({ id, status })) };
}

/**
 * Where to download one of the workspace's results at a format (plan 10), or null when
 * there's nothing to download: missing, another workspace's, in a deleted chat, a 16:9
 * fill itself (it's downloaded as its source's 16:9), or 16:9 before the fill exists.
 * The URL is signed at click time: the crop, the headline, a JPG at quality 90, and a
 * readable name from the chat title and the version. Dev samples: the original file.
 */
export async function getDownloadUrl(
  workspaceId: string,
  assetId: string,
  format: Format,
  entitlements: Pick<Entitlements, "features" | "historyCutoff"> = { features: [], historyCutoff: null },
): Promise<string | null> {
  await io();
  const asset = await db.orm.public.Asset.where({ id: assetId, workspaceId, kind: "generated" }).first();
  if (!asset) return null;
  const chat = await db.orm.public.Chat.where({ id: asset.chatId, workspaceId })
    .where((c) => c.deletedAt.isNull())
    .include("assets")
    .include("messages", (m) => m.include("generations", (g) => g.select("id", "slot", "status")))
    .first();
  if (!chat) return null;
  if (entitlements.historyCutoff && chat.lastActivityAt < entitlements.historyCutoff) return null;

  const madeBy = new Map<string, { kind: MessageKind; slot: number }>();
  for (const message of chat.messages) for (const generation of message.generations) madeBy.set(generation.id, { kind: message.kind, slot: generation.slot });
  if (asset.generationId && madeBy.get(asset.generationId)?.kind === "fill169") return null;

  const fillMessage = chat.messages.find((m) => m.kind === "fill169" && m.sourceAssetId === asset.id);
  const fillJob = fillMessage?.generations.find((g) => g.status === "succeeded");
  const fill = (fillJob && chat.assets.find((a) => a.generationId === fillJob.id)) || null;

  const { version, variation } = lineageIn(chat.assets, (generationId) => madeBy.get(generationId)?.slot)(asset);
  const name = downloadName({ title: chat.title, variation, version, format });
  return downloadUrl(asset, fill, asset.headline, format, name, entitlements.features.includes("hd_download"));
}

/**
 * The open workspace's plan and generations this period: charges minus refunds, kept in
 * Usage by the same transactions that queue and fail jobs (plan 12). The limit comes from
 * the plan (lib/entitlements.ts), never from the database. A team's pool is its own.
 */
export async function getUsage(workspaceId: string, entitlements: Pick<Entitlements, "plan" | "monthlyGenerations" | "maxVariations" | "canBuy">): Promise<Usage> {
  await io();
  const now = new Date();
  const row = await db.orm.public.Usage.where({ workspaceId, periodStart: periodStart(now) }).first();
  const used = row?.used ?? 0;
  const granted = row?.granted ?? 0;
  return {
    plan: entitlements.plan,
    used,
    limit: entitlements.monthlyGenerations + granted,
    left: generationsLeft(entitlements.monthlyGenerations, row ? { used, granted } : null),
    maxVariations: entitlements.maxVariations,
    resetsOn: nextPeriodStart(now),
    canBuy: entitlements.canBuy,
  };
}
