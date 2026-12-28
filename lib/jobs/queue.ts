/**
 * Queueing jobs: a prompt becomes a Message and one queued Generation per variation, an
 * Edit, Background or Remove press becomes a Message and one queued Generation (plan 08),
 * Make 16:9 becomes a Message and one queued Generation, once per image (plan 10), and a
 * retry becomes one more queued Generation in the same slot. Rows first, provider
 * later: nothing here calls Cloudinary (invariant 5), and the job runner (run.ts) picks
 * the rows up after the transaction commits.
 *
 * Every function takes the Actor (the session's userId and workspaceId, plan 09) and
 * scopes every row by the workspace (invariant 1). Rows record the person as userId: who
 * sent, pressed or retried. A repeat of the same press (same idempotency key, per person)
 * returns what the first one made (invariant 3).
 *
 * Until billing, jobs cost 0 and nothing writes Usage or CreditEntry (plan 06). Billing
 * adds the conditional charge inside these same transactions.
 */
import { io } from "next/cache";
import { GENERATE_VARIATIONS } from "@/lib/actions/generate";
import { isUniqueViolation } from "@/lib/data/errors";
import { ensureActor, type Actor, type Tx } from "@/lib/data/identity";
import type { EditKind } from "@/lib/studio/rules";
import { db } from "@/prisma/db";

export type { Actor, Tx };

const IN_FLIGHT = ["queued", "running"] as const;

/** Bumps the chat a message belongs to, so the sidebar sorts it first. One statement. */
export async function touchChatOf(tx: Tx, workspaceId: string, messageId: string): Promise<void> {
  await tx.execute(
    tx.raw.sql`UPDATE "Chat" SET "lastActivityAt" = now()
      WHERE "workspaceId" = ${workspaceId}
        AND id = (SELECT "chatId" FROM "Message" WHERE id = ${messageId}::uuid AND "workspaceId" = ${workspaceId})`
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
  actor: Actor,
  input: { chatId: string; sourceAssetId: string; prompt: string | null; idempotencyKey: string },
): Promise<{ messageId: string; generationIds: string[] }> {
  const { userId, workspaceId } = actor;
  const message = await tx.orm.public.Message.create({
    workspaceId,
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
      workspaceId,
      userId,
      messageId: message.id,
      slot,
      status: "queued",
      cost: 0,
      idempotencyKey: `${input.idempotencyKey}:${slot}`,
    });
    generationIds.push(generation.id);
  }
  await touchChatOf(tx, workspaceId, message.id);
  return { messageId: message.id, generationIds };
}

/**
 * True when an asset is a 16:9 fill (plan 10): the result of a fill169 message. A fill is
 * shown only as its source's 16:9 format, so it's never a version to edit or fill again.
 */
async function isFillResult(tx: Tx, workspaceId: string, asset: { generationId: string | null }): Promise<boolean> {
  if (!asset.generationId) return false;
  const job = await tx.orm.public.Generation.where({ id: asset.generationId, workspaceId }).first();
  if (!job) return false;
  const message = await tx.orm.public.Message.where({ id: job.messageId, workspaceId }).first();
  return message?.kind === "fill169";
}

/**
 * The version a pill or Make 16:9 acts on: one of the workspace's results in this chat,
 * never the product photo, never a 16:9 fill, never another chat's or workspace's. Null
 * when it isn't one.
 */
async function findVersion(tx: Tx, workspaceId: string, chatId: string, assetId: string) {
  const source = await tx.orm.public.Asset.where({ id: assetId, chatId, workspaceId, kind: "generated" }).first();
  if (!source || (await isFillResult(tx, workspaceId, source))) return null;
  return source;
}

/**
 * Inserts an Edit, Background or Remove message and its one queued job, inside the
 * caller's transaction (plan 08). The source must be a version (findVersion). Returns null
 * when it isn't, so the caller answers "not found" and writes nothing.
 */
export async function insertEditMessage(
  tx: Tx,
  actor: Actor,
  input: { chatId: string; kind: EditKind; sourceAssetId: string; prompt: string | null; idempotencyKey: string },
): Promise<{ messageId: string; generationIds: string[] } | null> {
  const { userId, workspaceId } = actor;
  const source = await findVersion(tx, workspaceId, input.chatId, input.sourceAssetId);
  if (!source) return null;

  const message = await tx.orm.public.Message.create({
    workspaceId,
    userId,
    chatId: input.chatId,
    kind: input.kind,
    prompt: input.prompt,
    sourceAssetId: source.id,
    variationCount: 1,
    idempotencyKey: input.idempotencyKey,
  });
  const generation = await tx.orm.public.Generation.create({
    workspaceId,
    userId,
    messageId: message.id,
    slot: 1,
    status: "queued",
    cost: 0,
    idempotencyKey: `${input.idempotencyKey}:1`,
  });
  await touchChatOf(tx, workspaceId, message.id);
  return { messageId: message.id, generationIds: [generation.id] };
}

/**
 * Inserts a Make 16:9 message and its one queued job, inside the caller's transaction
 * (plan 10). The source must be a version (findVersion). The message has no prompt, and
 * the unique index message_fill169_once allows one per image.
 */
export async function insertFillMessage(
  tx: Tx,
  actor: Actor,
  input: { chatId: string; sourceAssetId: string; idempotencyKey: string },
): Promise<{ messageId: string; generationIds: string[] } | null> {
  const { userId, workspaceId } = actor;
  const source = await findVersion(tx, workspaceId, input.chatId, input.sourceAssetId);
  if (!source) return null;

  const message = await tx.orm.public.Message.create({
    workspaceId,
    userId,
    chatId: input.chatId,
    kind: "fill169",
    prompt: null,
    sourceAssetId: source.id,
    variationCount: 1,
    idempotencyKey: input.idempotencyKey,
  });
  const generation = await tx.orm.public.Generation.create({
    workspaceId,
    userId,
    messageId: message.id,
    slot: 1,
    status: "queued",
    cost: 0,
    idempotencyKey: `${input.idempotencyKey}:1`,
  });
  await touchChatOf(tx, workspaceId, message.id);
  return { messageId: message.id, generationIds: [generation.id] };
}

export type QueueResult =
  | { kind: "queued"; messageId: string; generationIds: string[] }
  /** The same press again, or Make 16:9 on an image that has a fill: the message that exists, and no new jobs. */
  | { kind: "repeat"; messageId: string }
  /** The chat has a queued or running job: one job at a time per chat. */
  | { kind: "busy" }
  /** The chat (or, for an edit, the version) is missing, deleted or in another workspace. */
  | { kind: "not_found" };

type InsertInChat = (tx: Tx, chatId: string) => Promise<{ messageId: string; generationIds: string[] } | null>;
/** The message this press would duplicate, whoever sent it and with whatever key (Make 16:9: the image's fill). */
type FindExisting = (q: Pick<Tx, "orm">, chatId: string) => Promise<string | null>;

/**
 * The one way a press in an existing chat becomes rows. The chat row is locked (FOR NO
 * KEY UPDATE, which doesn't block the children's foreign key checks), so two presses in
 * one chat can't both pass the busy check. A repeat of the same key comes first, because
 * the first press is what made the chat busy. The unique key backs the lock up (23505).
 * Teammates share the lock, so two of them pressing at once in one chat queue one job.
 * findExisting runs before the busy check, so pressing Make 16:9 again while its fill runs
 * is a repeat, not an error. Its unique index backs it up, and a 23505 looks it up again.
 */
async function queueInChat(actor: Actor, chatId: string, idempotencyKey: string, insert: InsertInChat, findExisting?: FindExisting): Promise<QueueResult> {
  await io();
  const { userId, workspaceId } = actor;
  try {
    return await db.transaction(async (tx): Promise<QueueResult> => {
      const chat = await tx.orm.public.Chat.where({ id: chatId, workspaceId })
        .where((c) => c.deletedAt.isNull())
        .forNoKeyUpdate()
        .first();
      if (!chat) return { kind: "not_found" };

      const earlier = await tx.orm.public.Message.where({ userId, idempotencyKey, workspaceId }).first();
      if (earlier) return { kind: "repeat", messageId: earlier.id };
      const existing = findExisting ? await findExisting(tx, chat.id) : null;
      if (existing) return { kind: "repeat", messageId: existing };

      const messages = await tx.orm.public.Message.where({ chatId: chat.id, workspaceId })
        .include("generations", (g) => g.where((x) => x.status.in([...IN_FLIGHT])).count())
        .all();
      if (messages.some((m) => m.generations > 0)) return { kind: "busy" };

      // A teammate's first write anywhere: their User row, for the message's foreign key.
      await ensureActor(tx, actor);
      const queued = await insert(tx, chat.id);
      return queued ? { kind: "queued", ...queued } : { kind: "not_found" };
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const earlier = await db.orm.public.Message.where({ userId, idempotencyKey, workspaceId }).first();
    if (earlier) return { kind: "repeat", messageId: earlier.id };
    const existing = findExisting ? await findExisting(db, chatId) : null;
    if (existing) return { kind: "repeat", messageId: existing };
    throw error;
  }
}

/** A prompt in a chat of the workspace: 2 variations from the chat's product photo. */
export async function queuePrompt(
  actor: Actor,
  input: { chatId: string; prompt: string | null; idempotencyKey: string },
): Promise<QueueResult> {
  return queueInChat(actor, input.chatId, input.idempotencyKey, async (tx, chatId) => {
    const upload = await tx.orm.public.Asset.where({ chatId, workspaceId: actor.workspaceId, kind: "upload" }).first();
    if (!upload) throw new Error(`Chat ${chatId} has no product photo.`);
    return insertGenerateMessage(tx, actor, { chatId, sourceAssetId: upload.id, prompt: input.prompt, idempotencyKey: input.idempotencyKey });
  });
}

/** Edit, Background or Remove on one version in a chat: one new image from it (plan 08). */
export async function queueEdit(
  actor: Actor,
  input: { chatId: string; kind: EditKind; sourceAssetId: string; prompt: string | null; idempotencyKey: string },
): Promise<QueueResult> {
  return queueInChat(actor, input.chatId, input.idempotencyKey, (tx, chatId) => insertEditMessage(tx, actor, { ...input, chatId }));
}

/**
 * Make 16:9 on one version (plan 10): one generative fill, once per image. A second press,
 * a teammate's press or a press while it runs returns the image's fill message and starts
 * nothing. A failed fill is retried inside that message (queueRetry).
 */
export async function queueFill(actor: Actor, input: { chatId: string; sourceAssetId: string; idempotencyKey: string }): Promise<QueueResult> {
  const { workspaceId } = actor;
  const findFill: FindExisting = async (q, chatId) => {
    const fill = await q.orm.public.Message.where({ workspaceId, chatId, sourceAssetId: input.sourceAssetId, kind: "fill169" }).first();
    return fill?.id ?? null;
  };
  return queueInChat(actor, input.chatId, input.idempotencyKey, (tx, chatId) => insertFillMessage(tx, actor, { ...input, chatId }), findFill);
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
 * at it. The failed job is locked, so two presses make one retry, whoever in the team
 * presses; retryOfId is unique, which backs that up. The retry records who pressed it.
 */
export async function queueRetry(actor: Actor, input: { generationId: string; idempotencyKey: string }): Promise<QueueRetryResult> {
  await io();
  const { userId, workspaceId } = actor;
  try {
    return await db.transaction(async (tx): Promise<QueueRetryResult> => {
      const failed = await tx.orm.public.Generation.where({ id: input.generationId, workspaceId }).forNoKeyUpdate().first();
      if (!failed) return { kind: "not_found" };

      const existing = await tx.orm.public.Generation.where({ retryOfId: failed.id, workspaceId }).first();
      if (existing) return { kind: "repeat", generationId: existing.id };
      if (failed.status !== "failed") return { kind: "not_failed" };

      await ensureActor(tx, actor);
      const retry = await tx.orm.public.Generation.create({
        workspaceId,
        userId,
        messageId: failed.messageId,
        slot: failed.slot,
        retryOfId: failed.id,
        status: "queued",
        cost: 0,
        idempotencyKey: input.idempotencyKey,
      });
      await touchChatOf(tx, workspaceId, failed.messageId);
      return { kind: "queued", generationId: retry.id };
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const existing = await db.orm.public.Generation.where({ retryOfId: input.generationId, workspaceId }).first();
    if (!existing) throw error;
    return { kind: "repeat", generationId: existing.id };
  }
}
