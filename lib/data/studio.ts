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
import { periodStart } from "@/lib/entitlements";
import { planLimits } from "@/lib/plans";
import { versionLabel } from "@/lib/studio/versions";
import { assetImages } from "./images";
import type { Asset, Chat, ChatSummary, Format, Generation, GenerationStatus, Message, MessageKind, MessageStatus, Usage } from "./types";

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

/** The workspace's chats, most recently active first. Deleted chats are gone at once. */
export async function listChats(workspaceId: string): Promise<ChatSummary[]> {
  await io();
  const chats = await db.orm.public.Chat.where({ workspaceId })
    .where((c) => c.deletedAt.isNull())
    .orderBy((c) => c.lastActivityAt.desc())
    .include("assets", (a) => a.where({ kind: "upload" }))
    .all();

  // Every chat is created with its product photo in one transaction, so `upload` is always there.
  return chats.flatMap(({ id, title, lastActivityAt, assets }) => {
    const upload = assets[0];
    return upload ? [{ id, title, thumb: productImages(upload).thumb, updatedAt: lastActivityAt }] : [];
  });
}

/** One chat with its messages, or null when it doesn't exist, is deleted, or is in another workspace. */
export async function getChat(workspaceId: string, chatId: string): Promise<Chat | null> {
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

  const upload = chat.assets.find((asset) => asset.kind === "upload");
  if (!upload) throw new Error(`Chat ${chat.id} has no product photo.`);

  // Which message and slot made each result, for its alt text.
  const madeBy = new Map<string, { kind: MessageKind; prompt: string | null; slot: number }>();
  for (const message of chat.messages)
    for (const generation of message.generations) madeBy.set(generation.id, { kind: message.kind, prompt: message.prompt, slot: generation.slot });

  const assetByGeneration = new Map(chat.assets.filter((a) => a.generationId).map((a) => [a.generationId as string, a]));

  const fillSourceToResult = new Map<string, StoredAsset>();
  for (const message of chat.messages) {
    if (message.kind !== "fill169") continue;
    const succeeded = message.generations.find((g) => g.status === "succeeded");
    const result = succeeded ? assetByGeneration.get(succeeded.id) : undefined;
    if (result) fillSourceToResult.set(message.sourceAssetId, result);
  }

  // Versions (plan 08): the steps up through parentId to the Generate variation, which is V1.
  const assetById = new Map(chat.assets.map((asset) => [asset.id, asset]));
  const lineage = new Map<string, { version: number; variation: number }>();
  function lineageOf(stored: StoredAsset): { version: number; variation: number } {
    const known = lineage.get(stored.id);
    if (known) return known;
    const parent = stored.parentId ? assetById.get(stored.parentId) : undefined;
    let result: { version: number; variation: number };
    if (stored.kind === "upload" || !parent) result = { version: 0, variation: 0 };
    else if (parent.kind === "upload") result = { version: 1, variation: (stored.generationId && madeBy.get(stored.generationId)?.slot) || 1 };
    else {
      const above = lineageOf(parent);
      result = { version: above.version + 1, variation: above.variation };
    }
    lineage.set(stored.id, result);
    return result;
  }

  function toAsset(stored: StoredAsset): Asset {
    const source = stored.generationId ? madeBy.get(stored.generationId) : undefined;
    const alt = source ? resultAlt(source.kind, source.prompt, source.slot) : "Product photo";
    const { full, thumb } = assetImages(stored, alt);
    const fill = fillSourceToResult.get(stored.id);
    return {
      id: stored.id,
      full,
      thumb,
      parentId: stored.parentId,
      ...lineageOf(stored),
      fill169: fill ? assetImages(fill, `${alt}, 16:9`).full : null,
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

/** The statuses of one message's generations, for polling. */
export async function getMessageStatus(workspaceId: string, messageId: string): Promise<MessageStatus | null> {
  await io();
  const message = await db.orm.public.Message.where({ id: messageId, workspaceId })
    .include("generations", (g) => g.select("id", "slot", "status", "createdAt"))
    .first();
  if (!message) return null;
  return { id: message.id, generations: newestPerSlot(message.generations).map(({ id, status }) => ({ id, status })) };
}

/**
 * Where to download an asset in a format, or null when there's nothing to download.
 * Later: a signed Cloudinary attachment URL with the crop, made at click time.
 * Dev samples: the original file, uncropped.
 */
export async function getDownloadUrl(workspaceId: string, assetId: string, format: Format): Promise<string | null> {
  await io();
  const asset = await db.orm.public.Asset.where({ id: assetId, workspaceId }).first();
  if (!asset) return null;
  if (format !== "16:9") return assetImages(asset, "").full.src;

  const fill = await db.orm.public.Message.where({ workspaceId, sourceAssetId: assetId, kind: "fill169" })
    .include("generations", (g) => g.where({ status: "succeeded" }).include("asset"))
    .first();
  const result = fill?.generations.find((g) => g.asset)?.asset;
  return result ? assetImages(result, "").full.src : null;
}

/** The workspace's generations used this period: charges minus refunds, kept in Usage by the same transactions. A team's pool is its own. */
export async function getUsage(workspaceId: string): Promise<Usage> {
  await io();
  const row = await db.orm.public.Usage.where({ workspaceId, periodStart: periodStart(new Date()) }).first();
  const plan = "pro"; // Until billing: lib/entitlements.ts will read Clerk's has().
  return {
    plan,
    used: row?.used ?? 0,
    limit: planLimits[plan].monthlyGenerations + (row?.granted ?? 0),
    maxVariations: planLimits[plan].maxVariations,
  };
}
