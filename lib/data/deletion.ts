/**
 * Deleting a chat and a person's Personal workspace (plan 13).
 *
 * The order is outside in: mark first, so nothing new starts; then destroy the images
 * while the rows that name them still exist; then delete the rows. Every step can run
 * again, so a crash or a failed call leaves state the next run finishes (invariant 5: no
 * transaction spans a Cloudinary call).
 *
 * Every Cloudinary path can be rebuilt from rows that still exist: an Asset's publicId,
 * generations/<Generation.id> (invariant 8), and the uploads/<userId>/ folder.
 */
import { io } from "next/cache";
import { db } from "@/prisma/db";
import { destroyImage, listUploads } from "@/lib/cloudinary/uploads";
import { resultPublicId } from "@/lib/cloudinary/generation";
import type { Tx } from "./identity";

/** Who is deleting a chat: the session's facts (lib/auth.ts). */
export type Deleter = { userId: string; workspaceId: string; isTeam: boolean; isAdmin: boolean };

/**
 * Anyone may delete their own Personal chats. In a team, the person who started the chat
 * or a team admin may (the user's choice in plan 13). The chat list hides Delete otherwise.
 */
export function canDeleteChat(deleter: Pick<Deleter, "userId" | "isTeam" | "isAdmin">, creatorId: string): boolean {
  return !deleter.isTeam || deleter.isAdmin || creatorId === deleter.userId;
}

export type SoftDeleteResult = "deleted" | "not_found" | "not_allowed";

/**
 * Hides a chat at once for the whole workspace (Chat.deletedAt). The chat row is locked
 * FOR NO KEY UPDATE, the same lock a press takes (lib/jobs/queue.ts), so a press either
 * commits first or finds the chat gone. Missing, already deleted, or in another workspace
 * are all not_found (invariant 1). The images go in purgeChat.
 */
export async function softDeleteChat(deleter: Deleter, chatId: string): Promise<SoftDeleteResult> {
  await io();
  const { workspaceId } = deleter;
  return db.transaction(async (tx): Promise<SoftDeleteResult> => {
    const chat = await tx.orm.public.Chat.where({ id: chatId, workspaceId })
      .where((c) => c.deletedAt.isNull())
      .forNoKeyUpdate()
      .first();
    if (!chat) return "not_found";
    if (!canDeleteChat(deleter, chat.userId)) return "not_allowed";
    await tx.orm.public.Chat.where({ id: chatId, workspaceId }).updateAndCount({ deletedAt: new Date() });
    return "deleted";
  });
}

/** One image to destroy: the public id and its delivery type. */
type Doomed = { publicId: string; type: "authenticated" | "upload" };

/** Five destroys at a time. Upload API destroys don't count toward the Admin API's hourly limit. */
const DESTROY_CONCURRENCY = 5;

/** A destroy Cloudinary didn't confirm. The purge stops, and the next run tries again. */
export class PurgeError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "PurgeError";
  }
}

/**
 * Destroys every image in the list. "ok" and "not found" both mean it's gone, so a repeat
 * is harmless. Anything else, or Cloudinary not answering, throws PurgeError.
 */
export async function destroyAll(images: Doomed[]): Promise<void> {
  const queue = [...images];
  const problems: string[] = [];
  async function worker() {
    for (let next = queue.shift(); next; next = queue.shift()) {
      try {
        const result = await destroyImage(next.publicId, next.type);
        if (result !== "ok" && result !== "not found") problems.push(`${next.type}/${next.publicId}: ${result}`);
      } catch (error) {
        problems.push(`${next.type}/${next.publicId}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }
  await Promise.all(Array.from({ length: DESTROY_CONCURRENCY }, worker));
  if (problems.length > 0) throw new PurgeError(`Couldn't destroy ${problems.length} image(s): ${problems.slice(0, 3).join("; ")}`);
}

/** The chat's jobs: id, whether it's still queued or running, and whether it saved an Asset. */
async function jobsOfChat(q: Pick<Tx, "query" | "raw">, workspaceId: string, chatId: string) {
  return q
    .query(
      q.raw.sql`SELECT g.id::text AS id,
          (g.status IN ('queued', 'running'))::int4 AS "inFlight",
          EXISTS (SELECT 1 FROM "Asset" a WHERE a."generationId" = g.id)::int4 AS "hasAsset"
        FROM "Generation" g JOIN "Message" m ON m.id = g."messageId" AND m."workspaceId" = g."workspaceId"
        WHERE m."chatId" = ${chatId}::uuid AND m."workspaceId" = ${workspaceId}`
        .returnsRow({ id: "pg/text@1", inFlight: "pg/int4@1", hasAsset: "pg/int4@1" })
        .build(),
    )
    .toArray();
}

export type PurgeResult = "purged" | "gone" | "waiting";

/**
 * Removes a deleted chat for good: its images from Cloudinary, then its rows. Run right
 * after the delete (after()), by npm run sweep for every deleted chat, and by account
 * deletion. "waiting" while a job in it is queued or running: purging waits for it, so a
 * result never lands after its chat is gone. "gone" when there's nothing left to do.
 *
 * The images are every Asset (the product photo and each saved result), plus
 * generations/<id> as `upload` for every job (the public copy Image Generation leaves
 * when a rename never happened, plan 06), and generations/<id> as `authenticated` for a
 * job without an Asset (a save that failed after the rename).
 *
 * Then one transaction: the photo's ProductRead, and the chat, which cascades to its
 * messages, jobs and assets. The ledger keeps its rows with generationId set to null.
 */
export async function purgeChat(workspaceId: string, chatId: string): Promise<PurgeResult> {
  await io();
  const chat = await db.orm.public.Chat.where({ id: chatId, workspaceId })
    .where((c) => c.deletedAt.isNotNull())
    .include("assets")
    .first();
  if (!chat) return "gone";
  const jobs = await jobsOfChat(db, workspaceId, chatId);
  if (jobs.some((job) => job.inFlight)) return "waiting";

  const doomed: Doomed[] = chat.assets.map((asset) => ({ publicId: asset.publicId, type: "authenticated" as const }));
  for (const job of jobs) {
    doomed.push({ publicId: resultPublicId(job.id), type: "upload" });
    if (!job.hasAsset) doomed.push({ publicId: resultPublicId(job.id), type: "authenticated" });
  }
  await destroyAll(doomed);

  const photo = chat.assets.find((asset) => asset.kind === "upload");
  return db.transaction(async (tx): Promise<PurgeResult> => {
    const locked = await tx.orm.public.Chat.where({ id: chatId, workspaceId })
      .where((c) => c.deletedAt.isNotNull())
      .forNoKeyUpdate()
      .first();
    if (!locked) return "gone";
    if ((await jobsOfChat(tx, workspaceId, chatId)).some((job) => job.inFlight)) return "waiting";
    if (photo) await tx.execute(tx.raw.sql`DELETE FROM "ProductRead" WHERE "publicId" = ${photo.publicId}`.affectedCount().build());
    await tx.execute(tx.raw.sql`DELETE FROM "Chat" WHERE "id" = ${chatId}::uuid AND "workspaceId" = ${workspaceId}`.affectedCount().build());
    return "purged";
  });
}

/** Every deleted chat, in every workspace, for npm run sweep. */
export async function deletedChats(): Promise<Array<{ id: string; workspaceId: string }>> {
  await io();
  const chats = await db.orm.public.Chat.where((c) => c.deletedAt.isNotNull()).all();
  return chats.map(({ id, workspaceId }) => ({ id, workspaceId }));
}

/**
 * Step 1 of deleting an account: from this commit on, the person can't start anything
 * (ensureActor refuses, lib/data/identity.ts) and their Personal chats are 404s. Safe to
 * repeat: the first mark's time is kept.
 *
 * The chats are locked before the User row, the same order a press takes them (the chat
 * in queueInChat, then the User row in ensureActor), so the two can't deadlock.
 */
export async function markAccountClosing(userId: string): Promise<void> {
  await io();
  await db.transaction(async (tx) => {
    await tx.execute(
      tx.raw.sql`UPDATE "Chat" SET "deletedAt" = now() WHERE "workspaceId" = ${userId} AND "deletedAt" IS NULL`.affectedCount().build(),
    );
    await tx.execute(
      tx.raw.sql`INSERT INTO "User" ("id", "deletedAt") VALUES (${userId}, now())
        ON CONFLICT ("id") DO UPDATE SET "deletedAt" = COALESCE("User"."deletedAt", EXCLUDED."deletedAt")`
        .affectedCount()
        .build(),
    );
  });
}

/** True once markAccountClosing has run for this person. Uploads and product reads check it. */
export async function isAccountClosing(userId: string): Promise<boolean> {
  await io();
  const user = await db.orm.public.User.where({ id: userId }).first();
  return Boolean(user?.deletedAt);
}

/** How many of the Personal workspace's jobs are still queued or running. */
export async function jobsInFlight(workspaceId: string): Promise<number> {
  await io();
  const jobs = await db.orm.public.Generation.where({ workspaceId })
    .where((g) => g.status.in(["queued", "running"]))
    .all();
  return jobs.length;
}

export type PersonalPurgeResult = { kind: "purged" } | { kind: "finishing" };

/**
 * Steps 3 and 4 of deleting an account: purge every Personal chat, then destroy the
 * photos in uploads/<userId>/ that no Asset holds any more (uploads that never became a
 * chat). Photos a team chat holds stay, because the team keeps generating from them.
 * Throws PurgeError (or CloudinaryUnavailableError) when Cloudinary doesn't confirm.
 */
export async function purgePersonalImages(userId: string): Promise<PersonalPurgeResult> {
  await io();
  const chats = await db.orm.public.Chat.where({ workspaceId: userId }).all();
  for (const chat of chats) {
    // markAccountClosing hid them all; one that isn't hidden can't be purged, so mark again first.
    if (!chat.deletedAt) await markAccountClosing(userId);
    if ((await purgeChat(userId, chat.id)) === "waiting") return { kind: "finishing" };
  }

  const listed = await listUploads(userId);
  if (listed.length > 0) {
    const held = await db.orm.public.Asset.where((a) => a.publicId.in(listed)).all();
    const keep = new Set(held.map((asset) => asset.publicId));
    await destroyAll(listed.filter((publicId) => !keep.has(publicId)).map((publicId) => ({ publicId, type: "authenticated" as const })));
  }
  return { kind: "purged" };
}

/**
 * Step 5: the Personal rows. The person's ProductReads that no Asset holds, then the
 * Personal Workspace row, which cascades to its Usage and CreditEntry rows (and to any
 * chat left behind). The User row stays as a tombstone, holding only Clerk's id and
 * deletedAt: their team messages, jobs, assets and ledger rows point at it (NO ACTION).
 */
export async function deletePersonalRows(userId: string): Promise<void> {
  await io();
  await db.transaction(async (tx) => {
    await tx.execute(
      tx.raw.sql`DELETE FROM "ProductRead" pr WHERE pr."userId" = ${userId}
        AND NOT EXISTS (SELECT 1 FROM "Asset" a WHERE a."publicId" = pr."publicId")`
        .affectedCount()
        .build(),
    );
    await tx.execute(tx.raw.sql`DELETE FROM "Workspace" WHERE "id" = ${userId} AND "kind" = 'personal'`.affectedCount().build());
  });
}
