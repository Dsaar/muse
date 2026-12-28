/**
 * Product reads: what AI Vision saw in an uploaded photo (plan 07). One row per photo,
 * keyed by its public id (uploads/<userId>/<uploadId>), made before any chat exists.
 * A read belongs to the person who uploaded the photo, not to a workspace (plan 09):
 * every function takes that uploader's userId and scopes by it (invariant 1). Jobs pass
 * the photo Asset's userId, so a teammate's prompt in a team chat still finds the read.
 *
 *   reading → ready (with facts) or failed (with a code), each by compare and set (invariant 4)
 *
 * A read is optional: jobs wait for one at most READ_WAIT_MS, and a read still "reading"
 * after READ_STALE_MS counts as failed (npm run sweep marks it so).
 *
 * startRead awaits io() like the other request-time data functions. The rest run in
 * after(), jobs and scripts, where there's no prerender, so they don't.
 */
import { io } from "next/cache";
import { READ_SCHEMA_VERSION, productFactsSchema, type ProductFacts } from "@/lib/cloudinary/vision";
import { db } from "@/prisma/db";
import { isUniqueViolation } from "./errors";

export const READ_STALE_MS = 2 * 60_000;
export const READ_WAIT_MS = 12_000;
const READ_WAIT_STEP_MS = 1000;

export type ReadErrorCode = "vision_refused" | "vision_unavailable" | "invalid_read";

/**
 * Saves a "reading" row for this photo. Returns its id when this call made it, or null
 * when the photo already has a read (any status): one read per photo (invariant 3).
 */
export async function startRead(userId: string, publicId: string): Promise<string | null> {
  await io();
  try {
    return await db.transaction(async (tx) => {
      // The thin User row arrives with the user's first write (AGENTS.md: Identity).
      await tx.execute(tx.raw.sql`INSERT INTO "User" ("id") VALUES (${userId}) ON CONFLICT ("id") DO NOTHING`.affectedCount().build());
      const read = await tx.orm.public.ProductRead.create({
        userId,
        publicId,
        status: "reading",
        colors: [],
        materials: [],
        schemaVersion: READ_SCHEMA_VERSION,
      });
      return read.id;
    });
  } catch (error) {
    if (isUniqueViolation(error)) return null;
    throw error;
  }
}

/** reading → ready. False when it had already moved on (a sweep failed it). */
export async function finishRead(userId: string, readId: string, facts: ProductFacts): Promise<boolean> {
  const changed = await db.orm.public.ProductRead.where({ id: readId, userId, status: "reading" }).updateAndCount({
    status: "ready",
    product: facts.product,
    category: facts.category,
    colors: facts.colors,
    materials: facts.materials,
    finishedAt: new Date(),
  });
  return changed > 0;
}

/** reading → failed, with a short code. The raw answer goes to the log, not the table. */
export async function failRead(userId: string, readId: string, code: ReadErrorCode): Promise<boolean> {
  const changed = await db.orm.public.ProductRead.where({ id: readId, userId, status: "reading" }).updateAndCount({
    status: "failed",
    errorCode: code,
    finishedAt: new Date(),
  });
  return changed > 0;
}

type ReadRow = { status: string; product: string | null; category: string | null; colors: readonly string[]; materials: readonly string[]; createdAt: Date };

/** The stored facts, checked again on the way out, or null. */
function factsOf(read: ReadRow | null): ProductFacts | null {
  if (!read || read.status !== "ready") return null;
  const parsed = productFactsSchema.safeParse({ product: read.product, category: read.category, colors: read.colors, materials: read.materials });
  return parsed.success ? parsed.data : null;
}

function findRead(userId: string, publicId: string) {
  return db.orm.public.ProductRead.where({ userId, publicId }).first();
}

/** The photo's facts if its read is ready now. No waiting. */
export async function readyFacts(userId: string, publicId: string): Promise<ProductFacts | null> {
  await io();
  return factsOf(await findRead(userId, publicId));
}

/**
 * The photo's facts, waiting up to waitMs while a fresh read is still running. Null when
 * there's no read, it failed, it's stale, or it didn't finish in time: the ad generates
 * without it.
 */
export async function awaitRead(userId: string, publicId: string, waitMs: number = READ_WAIT_MS): Promise<ProductFacts | null> {
  const giveUpAt = Date.now() + waitMs;
  for (;;) {
    const read = await findRead(userId, publicId);
    const waiting = read?.status === "reading" && Date.now() - read.createdAt.getTime() < READ_STALE_MS;
    if (!waiting || Date.now() + READ_WAIT_STEP_MS > giveUpAt) return factsOf(read);
    await new Promise((resolve) => setTimeout(resolve, READ_WAIT_STEP_MS));
  }
}

/** Marks every read still "reading" after READ_STALE_MS as failed, for every user (npm run sweep). */
export async function failStaleReads(): Promise<number> {
  const cutoff = new Date(Date.now() - READ_STALE_MS);
  return db.orm.public.ProductRead.where({ status: "reading" })
    .where((r) => r.createdAt.lt(cutoff))
    .updateAndCount({ status: "failed", errorCode: "vision_unavailable", finishedAt: new Date() });
}
