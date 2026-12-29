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
 * Every new job is paid for in the transaction that queues it (plan 12): one conditional
 * charge on the workspace's pool, then the rows, then one charge entry per job
 * (credits.ts). A press that doesn't fit is refused whole and writes nothing. A repeat
 * returns before the charge, so it costs nothing.
 */
import { io } from "next/cache";
import { DEFAULT_VARIATIONS } from "@/lib/plans";
import { isUniqueViolation } from "@/lib/data/errors";
import { ensureActor, type Actor, type Tx } from "@/lib/data/identity";
import type { MessageKind } from "@/lib/data/types";
import type { EditKind } from "@/lib/studio/rules";
import { db } from "@/prisma/db";
import { charge, jobCost, recordCharges } from "./credits";

export type { Actor, Tx };

/** What the open workspace's plan allows, from lib/entitlements.ts (or a script's own numbers). */
export type Allowance = {
  /** Generations a month on the plan, before grants. 0 for a team without a plan. */
  limit: number;
  /** Chats last active before this can't be pressed in. Null with full history. */
  historyCutoff: Date | null;
};

/** Who is pressing, in which workspace, and what their plan allows. Required, so no caller can forget the limit. */
export type Payer = Actor & { allowance: Allowance };

/** The press didn't fit: how many generations are left this period. */
type NoCredits = { kind: "no_credits"; left: number };
type Inserted = { kind: "inserted"; messageId: string; generationIds: string[] };

/**
 * Charges for a message and inserts it with its queued jobs and their charge entries,
 * inside the caller's transaction. The charge comes first, so a press that doesn't fit
 * writes nothing. Each job's key is <message key>:<slot>.
 */
async function insertPaidMessage(
  tx: Tx,
  payer: Payer,
  input: { chatId: string; kind: MessageKind; prompt: string | null; sourceAssetId: string; variationCount: number; idempotencyKey: string },
): Promise<Inserted | NoCredits> {
  const { userId, workspaceId } = payer;
  const cost = jobCost(input.kind);
  const charged = await charge(tx, workspaceId, cost * input.variationCount, payer.allowance.limit, new Date());
  if (!charged.ok) return { kind: "no_credits", left: charged.left };

  const message = await tx.orm.public.Message.create({
    workspaceId,
    userId,
    chatId: input.chatId,
    kind: input.kind,
    prompt: input.prompt,
    sourceAssetId: input.sourceAssetId,
    variationCount: input.variationCount,
    idempotencyKey: input.idempotencyKey,
  });
  const jobs: Array<{ id: string; cost: number }> = [];
  for (let slot = 1; slot <= input.variationCount; slot++) {
    const generation = await tx.orm.public.Generation.create({
      workspaceId,
      userId,
      messageId: message.id,
      slot,
      status: "queued",
      cost,
      idempotencyKey: `${input.idempotencyKey}:${slot}`,
    });
    jobs.push({ id: generation.id, cost });
  }
  await recordCharges(tx, payer, charged.period, jobs);
  await touchChatOf(tx, workspaceId, message.id);
  return { kind: "inserted", messageId: message.id, generationIds: jobs.map((job) => job.id) };
}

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

/** Inserts a Generate message and its queued jobs, one per variation, inside the caller's transaction. */
export async function insertGenerateMessage(
  tx: Tx,
  payer: Payer,
  input: { chatId: string; sourceAssetId: string; prompt: string | null; variations: number; idempotencyKey: string },
): Promise<Inserted | NoCredits> {
  return insertPaidMessage(tx, payer, {
    chatId: input.chatId,
    kind: "generate",
    prompt: input.prompt,
    sourceAssetId: input.sourceAssetId,
    variationCount: input.variations,
    idempotencyKey: input.idempotencyKey,
  });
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
 * when it isn't, so the caller answers "not found" and writes nothing (and charges nothing).
 */
export async function insertEditMessage(
  tx: Tx,
  payer: Payer,
  input: { chatId: string; kind: EditKind; sourceAssetId: string; prompt: string | null; idempotencyKey: string },
): Promise<Inserted | NoCredits | null> {
  const source = await findVersion(tx, payer.workspaceId, input.chatId, input.sourceAssetId);
  if (!source) return null;
  return insertPaidMessage(tx, payer, { ...input, sourceAssetId: source.id, variationCount: 1 });
}

/**
 * Inserts a Make 16:9 message and its one queued job, inside the caller's transaction
 * (plan 10). The source must be a version (findVersion). The message has no prompt, and
 * the unique index message_fill169_once allows one per image.
 */
export async function insertFillMessage(
  tx: Tx,
  payer: Payer,
  input: { chatId: string; sourceAssetId: string; idempotencyKey: string },
): Promise<Inserted | NoCredits | null> {
  const source = await findVersion(tx, payer.workspaceId, input.chatId, input.sourceAssetId);
  if (!source) return null;
  return insertPaidMessage(tx, payer, {
    chatId: input.chatId,
    kind: "fill169",
    prompt: null,
    sourceAssetId: source.id,
    variationCount: 1,
    idempotencyKey: input.idempotencyKey,
  });
}

export type QueueResult =
  | { kind: "queued"; messageId: string; generationIds: string[] }
  /** The same press again, or Make 16:9 on an image that has a fill: the message that exists, and no new jobs. */
  | { kind: "repeat"; messageId: string }
  /** The chat has a queued or running job: one job at a time per chat. */
  | { kind: "busy" }
  /** The chat (or, for an edit, the version) is missing, deleted or in another workspace. */
  | { kind: "not_found" }
  /** Not enough generations left this period for the whole press. Nothing was written. */
  | NoCredits
  /** The chat is older than the plan's history (plan 12). */
  | { kind: "too_old" };

type InsertInChat = (tx: Tx, chatId: string) => Promise<Inserted | NoCredits | null>;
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
async function queueInChat(payer: Payer, chatId: string, idempotencyKey: string, insert: InsertInChat, findExisting?: FindExisting): Promise<QueueResult> {
  await io();
  const { userId, workspaceId } = payer;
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
      if (isTooOld(chat.lastActivityAt, payer.allowance)) return { kind: "too_old" };

      const messages = await tx.orm.public.Message.where({ chatId: chat.id, workspaceId })
        .include("generations", (g) => g.where((x) => x.status.in([...IN_FLIGHT])).count())
        .all();
      if (messages.some((m) => m.generations > 0)) return { kind: "busy" };

      // A teammate's first write anywhere: their User row, for the message's foreign key.
      // The Workspace row, for the Usage row's.
      await ensureActor(tx, payer);
      const queued = await insert(tx, chat.id);
      if (!queued) return { kind: "not_found" };
      if (queued.kind === "no_credits") return queued;
      return { kind: "queued", messageId: queued.messageId, generationIds: queued.generationIds };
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

/** True when a chat was last active before the plan's history reaches (plan 12). */
export function isTooOld(lastActivityAt: Date, allowance: Allowance): boolean {
  return allowance.historyCutoff !== null && lastActivityAt < allowance.historyCutoff;
}

/** A prompt in a chat of the workspace: 2 to 4 variations from the chat's product photo. */
export async function queuePrompt(
  payer: Payer,
  input: { chatId: string; prompt: string | null; idempotencyKey: string; variations?: number },
): Promise<QueueResult> {
  return queueInChat(payer, input.chatId, input.idempotencyKey, async (tx, chatId) => {
    const upload = await tx.orm.public.Asset.where({ chatId, workspaceId: payer.workspaceId, kind: "upload" }).first();
    if (!upload) throw new Error(`Chat ${chatId} has no product photo.`);
    return insertGenerateMessage(tx, payer, {
      chatId,
      sourceAssetId: upload.id,
      prompt: input.prompt,
      variations: input.variations ?? DEFAULT_VARIATIONS,
      idempotencyKey: input.idempotencyKey,
    });
  });
}

/** Edit, Background or Remove on one version in a chat: one new image from it (plan 08). */
export async function queueEdit(
  payer: Payer,
  input: { chatId: string; kind: EditKind; sourceAssetId: string; prompt: string | null; idempotencyKey: string },
): Promise<QueueResult> {
  return queueInChat(payer, input.chatId, input.idempotencyKey, (tx, chatId) => insertEditMessage(tx, payer, { ...input, chatId }));
}

/**
 * Make 16:9 on one version (plan 10): one generative fill, once per image. A second press,
 * a teammate's press or a press while it runs returns the image's fill message and starts
 * nothing. A failed fill is retried inside that message (queueRetry).
 */
export async function queueFill(payer: Payer, input: { chatId: string; sourceAssetId: string; idempotencyKey: string }): Promise<QueueResult> {
  const { workspaceId } = payer;
  const findFill: FindExisting = async (q, chatId) => {
    const fill = await q.orm.public.Message.where({ workspaceId, chatId, sourceAssetId: input.sourceAssetId, kind: "fill169" }).first();
    return fill?.id ?? null;
  };
  return queueInChat(payer, input.chatId, input.idempotencyKey, (tx, chatId) => insertFillMessage(tx, payer, { ...input, chatId }), findFill);
}

export type QueueRetryResult =
  | { kind: "queued"; generationId: string }
  /** This failure already has a retry (this press or another): that one, and no new job. */
  | { kind: "repeat"; generationId: string }
  /** Only a failed job can be retried. */
  | { kind: "not_failed" }
  | { kind: "not_found" }
  | NoCredits
  | { kind: "too_old" };

/**
 * Retries one failed job: a new queued job in the same message and slot, pointing back
 * at it. The failed job is locked, so two presses make one retry, whoever in the team
 * presses; retryOfId is unique, which backs that up. The retry records who pressed it,
 * and costs what a new job of its kind costs: the failure already gave the first back.
 */
export async function queueRetry(payer: Payer, input: { generationId: string; idempotencyKey: string }): Promise<QueueRetryResult> {
  await io();
  const { userId, workspaceId } = payer;
  try {
    return await db.transaction(async (tx): Promise<QueueRetryResult> => {
      const failed = await tx.orm.public.Generation.where({ id: input.generationId, workspaceId }).forNoKeyUpdate().first();
      if (!failed) return { kind: "not_found" };

      const existing = await tx.orm.public.Generation.where({ retryOfId: failed.id, workspaceId }).first();
      if (existing) return { kind: "repeat", generationId: existing.id };
      if (failed.status !== "failed") return { kind: "not_failed" };

      const message = await tx.orm.public.Message.where({ id: failed.messageId, workspaceId }).first();
      const chat = message ? await tx.orm.public.Chat.where({ id: message.chatId, workspaceId }).where((c) => c.deletedAt.isNull()).first() : null;
      if (!message || !chat) return { kind: "not_found" };
      if (isTooOld(chat.lastActivityAt, payer.allowance)) return { kind: "too_old" };

      await ensureActor(tx, payer);
      const cost = jobCost(message.kind);
      const charged = await charge(tx, workspaceId, cost, payer.allowance.limit, new Date());
      if (!charged.ok) return { kind: "no_credits", left: charged.left };
      const retry = await tx.orm.public.Generation.create({
        workspaceId,
        userId,
        messageId: failed.messageId,
        slot: failed.slot,
        retryOfId: failed.id,
        status: "queued",
        cost,
        idempotencyKey: input.idempotencyKey,
      });
      await recordCharges(tx, payer, charged.period, [{ id: retry.id, cost }]);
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
