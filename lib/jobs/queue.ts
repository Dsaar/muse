/**
 * Queueing jobs: a prompt becomes a Message and one queued Generation per variation, an
 * Edit, Background or Remove press becomes a Message and one queued Generation (plan 08),
 * and a retry becomes one more queued Generation in the same slot. Rows first, provider
 * later: nothing here calls Cloudinary (invariant 5), and the job runner (run.ts) picks
 * the rows up after the transaction commits.
 *
 * Every function takes userId and scopes every row by it (invariant 1). A repeat of the
 * same press (same idempotency key) returns what the first one made (invariant 3).
 *
 * Until billing, jobs cost 0 and nothing writes Usage or CreditEntry (plan 06). Billing
 * adds the conditional charge inside these same transactions.
 */
import { io } from "next/cache";
import { GENERATE_VARIATIONS } from "@/lib/actions/generate";
import { isUniqueViolation } from "@/lib/data/errors";
import type { EditKind } from "@/lib/studio/rules";
import { db } from "@/prisma/db";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const IN_FLIGHT = ["queued", "running"] as const;

/** Bumps the chat a message belongs to, so the sidebar sorts it first. One statement. */
export async function touchChatOf(tx: Tx, userId: string, messageId: string): Promise<void> {
  await tx.execute(
    tx.raw.sql`UPDATE "Chat" SET "lastActivityAt" = now()
      WHERE "userId" = ${userId}
        AND id = (SELECT "chatId" FROM "Message" WHERE id = ${messageId}::uuid AND "userId" = ${userId})`
      .affectedCount()
      .build(),
  );
}

/**
 * Inserts a Generate message and its queued jobs, inside the caller's transaction.
 * Each job's key is <message key>:<slot>, so they are unique with the message's.
 */
export async function insertGenerateMessage(
  tx: Tx,
  userId: string,
  input: { chatId: string; sourceAssetId: string; prompt: string | null; idempotencyKey: string },
): Promise<{ messageId: string; generationIds: string[] }> {
  const message = await tx.orm.public.Message.create({
    userId,
    chatId: input.chatId,
    kind: "generate",
    prompt: input.prompt,
    sourceAssetId: input.sourceAssetId,
    variationCount: GENERATE_VARIATIONS,
    idempotencyKey: input.idempotencyKey,
  });
  const generationIds: string[] = [];
  for (let slot = 1; slot <= GENERATE_VARIATIONS; slot++) {
    const generation = await tx.orm.public.Generation.create({
      userId,
      messageId: message.id,
      slot,
      status: "queued",
      cost: 0,
      idempotencyKey: `${input.idempotencyKey}:${slot}`,
    });
    generationIds.push(generation.id);
  }
  await touchChatOf(tx, userId, message.id);
  return { messageId: message.id, generationIds };
}

/**
 * Inserts an Edit, Background or Remove message and its one queued job, inside the
 * caller's transaction (plan 08). The source must be one of the user's results in this
 * chat: never the product photo, never another chat's or another user's. Returns null
 * when it isn't, so the caller answers "not found" and writes nothing.
 */
export async function insertEditMessage(
  tx: Tx,
  userId: string,
  input: { chatId: string; kind: EditKind; sourceAssetId: string; prompt: string | null; idempotencyKey: string },
): Promise<{ messageId: string; generationIds: string[] } | null> {
  const source = await tx.orm.public.Asset.where({ id: input.sourceAssetId, chatId: input.chatId, userId, kind: "generated" }).first();
  if (!source) return null;

  const message = await tx.orm.public.Message.create({
    userId,
    chatId: input.chatId,
    kind: input.kind,
    prompt: input.prompt,
    sourceAssetId: source.id,
    variationCount: 1,
    idempotencyKey: input.idempotencyKey,
  });
  const generation = await tx.orm.public.Generation.create({
    userId,
    messageId: message.id,
    slot: 1,
    status: "queued",
    cost: 0,
    idempotencyKey: `${input.idempotencyKey}:1`,
  });
  await touchChatOf(tx, userId, message.id);
  return { messageId: message.id, generationIds: [generation.id] };
}

export type QueueResult =
  | { kind: "queued"; messageId: string; generationIds: string[] }
  /** The same press again: the message it made the first time, and no new jobs. */
  | { kind: "repeat"; messageId: string }
  /** The chat has a queued or running job: one job at a time per chat. */
  | { kind: "busy" }
  /** The chat (or, for an edit, the version) is missing, deleted or someone else's. */
  | { kind: "not_found" };

type InsertInChat = (tx: Tx, chatId: string) => Promise<{ messageId: string; generationIds: string[] } | null>;

/**
 * The one way a press in an existing chat becomes rows. The chat row is locked (FOR NO
 * KEY UPDATE, which doesn't block the children's foreign key checks), so two presses in
 * one chat can't both pass the busy check. A repeat of the same key comes first, because
 * the first press is what made the chat busy. The unique key backs the lock up (23505).
 */
async function queueInChat(userId: string, chatId: string, idempotencyKey: string, insert: InsertInChat): Promise<QueueResult> {
  await io();
  try {
    return await db.transaction(async (tx): Promise<QueueResult> => {
      const chat = await tx.orm.public.Chat.where({ id: chatId, userId })
        .where((c) => c.deletedAt.isNull())
        .forNoKeyUpdate()
        .first();
      if (!chat) return { kind: "not_found" };

      const earlier = await tx.orm.public.Message.where({ userId, idempotencyKey }).first();
      if (earlier) return { kind: "repeat", messageId: earlier.id };

      const messages = await tx.orm.public.Message.where({ chatId: chat.id, userId })
        .include("generations", (g) => g.where((x) => x.status.in([...IN_FLIGHT])).count())
        .all();
      if (messages.some((m) => m.generations > 0)) return { kind: "busy" };

      const queued = await insert(tx, chat.id);
      return queued ? { kind: "queued", ...queued } : { kind: "not_found" };
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const earlier = await db.orm.public.Message.where({ userId, idempotencyKey }).first();
    if (!earlier) throw error;
    return { kind: "repeat", messageId: earlier.id };
  }
}

/** A prompt in a chat the user already has: 2 variations from the chat's product photo. */
export async function queuePrompt(
  userId: string,
  input: { chatId: string; prompt: string | null; idempotencyKey: string },
): Promise<QueueResult> {
  return queueInChat(userId, input.chatId, input.idempotencyKey, async (tx, chatId) => {
    const upload = await tx.orm.public.Asset.where({ chatId, userId, kind: "upload" }).first();
    if (!upload) throw new Error(`Chat ${chatId} has no product photo.`);
    return insertGenerateMessage(tx, userId, { chatId, sourceAssetId: upload.id, prompt: input.prompt, idempotencyKey: input.idempotencyKey });
  });
}

/** Edit, Background or Remove on one version in a chat: one new image from it (plan 08). */
export async function queueEdit(
  userId: string,
  input: { chatId: string; kind: EditKind; sourceAssetId: string; prompt: string | null; idempotencyKey: string },
): Promise<QueueResult> {
  return queueInChat(userId, input.chatId, input.idempotencyKey, (tx, chatId) => insertEditMessage(tx, userId, { ...input, chatId }));
}

export type QueueRetryResult =
  | { kind: "queued"; generationId: string }
  /** This failure already has a retry (this press or another): that one, and no new job. */
  | { kind: "repeat"; generationId: string }
  /** Only a failed job can be retried. */
  | { kind: "not_failed" }
  | { kind: "not_found" };

/**
 * Retries one failed job: a new queued job in the same message and slot, pointing back
 * at it. The failed job is locked, so two presses make one retry; retryOfId is unique,
 * which backs that up.
 */
export async function queueRetry(userId: string, input: { generationId: string; idempotencyKey: string }): Promise<QueueRetryResult> {
  await io();
  try {
    return await db.transaction(async (tx): Promise<QueueRetryResult> => {
      const failed = await tx.orm.public.Generation.where({ id: input.generationId, userId }).forNoKeyUpdate().first();
      if (!failed) return { kind: "not_found" };

      const existing = await tx.orm.public.Generation.where({ retryOfId: failed.id, userId }).first();
      if (existing) return { kind: "repeat", generationId: existing.id };
      if (failed.status !== "failed") return { kind: "not_failed" };

      const retry = await tx.orm.public.Generation.create({
        userId,
        messageId: failed.messageId,
        slot: failed.slot,
        retryOfId: failed.id,
        status: "queued",
        cost: 0,
        idempotencyKey: input.idempotencyKey,
      });
      await touchChatOf(tx, userId, failed.messageId);
      return { kind: "queued", generationId: retry.id };
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const existing = await db.orm.public.Generation.where({ retryOfId: input.generationId, userId }).first();
    if (!existing) throw error;
    return { kind: "repeat", generationId: existing.id };
  }
}
