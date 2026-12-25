/**
 * Queueing jobs: a prompt becomes a Message and one queued Generation per variation, and
 * a retry becomes one more queued Generation in the same slot. Rows first, provider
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

export type QueuePromptResult =
  | { kind: "queued"; messageId: string; generationIds: string[] }
  /** The same press again: the message it made the first time, and no new jobs. */
  | { kind: "repeat"; messageId: string }
  /** The chat has a queued or running job: one prompt at a time per chat. */
  | { kind: "busy" }
  /** Missing, deleted or someone else's. */
  | { kind: "not_found" };

/**
 * A prompt in a chat the user already has: 2 variations from the chat's product photo.
 * The chat row is locked (FOR NO KEY UPDATE, which doesn't block the children's foreign
 * key checks), so two presses in one chat can't both pass the busy check.
 */
export async function queuePrompt(
  userId: string,
  input: { chatId: string; prompt: string | null; idempotencyKey: string },
): Promise<QueuePromptResult> {
  await io();
  try {
    return await db.transaction(async (tx): Promise<QueuePromptResult> => {
      const chat = await tx.orm.public.Chat.where({ id: input.chatId, userId })
        .where((c) => c.deletedAt.isNull())
        .forNoKeyUpdate()
        .first();
      if (!chat) return { kind: "not_found" };

      // A repeat comes before the busy check: the first press is what made the chat busy.
      const earlier = await tx.orm.public.Message.where({ userId, idempotencyKey: input.idempotencyKey }).first();
      if (earlier) return { kind: "repeat", messageId: earlier.id };

      const messages = await tx.orm.public.Message.where({ chatId: chat.id, userId })
        .include("generations", (g) => g.where((x) => x.status.in([...IN_FLIGHT])).count())
        .all();
      if (messages.some((m) => m.generations > 0)) return { kind: "busy" };

      const upload = await tx.orm.public.Asset.where({ chatId: chat.id, userId, kind: "upload" }).first();
      if (!upload) throw new Error(`Chat ${chat.id} has no product photo.`);

      const queued = await insertGenerateMessage(tx, userId, {
        chatId: chat.id,
        sourceAssetId: upload.id,
        prompt: input.prompt,
        idempotencyKey: input.idempotencyKey,
      });
      return { kind: "queued", ...queued };
    });
  } catch (error) {
    // The lock makes this rare; the unique key is the backstop.
    if (!isUniqueViolation(error)) throw error;
    const earlier = await db.orm.public.Message.where({ userId, idempotencyKey: input.idempotencyKey }).first();
    if (!earlier) throw error;
    return { kind: "repeat", messageId: earlier.id };
  }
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
