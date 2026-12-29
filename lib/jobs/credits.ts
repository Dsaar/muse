/**
 * Moving generations (plan 12). Every function runs inside the caller's transaction, the
 * same one that queues or fails the jobs it pays for (invariant 2), so the money and the
 * work commit together or not at all.
 *
 *   charge:  one conditional statement on the workspace's Usage row for this period. The
 *            row lock lines concurrent presses up, and the WHERE refuses any that would go
 *            past the limit. Never read first and write later.
 *   ledger:  one `charge` CreditEntry per paid job, and one `refund` when it fails. The
 *            unique (generationId, reason) makes a second charge or refund a 23505.
 *   refund:  in the period the job was charged in, not today's.
 */
import { actionCost } from "@/lib/plans";
import { periodStart } from "@/lib/entitlements";
import type { MessageKind } from "@/lib/data/types";
import type { Actor, Tx } from "@/lib/data/identity";

/** Generations one job of this kind costs. Generate is per variation, so per job it's the same. */
export function jobCost(kind: MessageKind): number {
  switch (kind) {
    case "generate":
      return actionCost.generate;
    case "edit":
      return actionCost.edit;
    case "background":
      return actionCost.background;
    case "remove":
      return actionCost.remove;
    case "fill169":
      return actionCost.fill169;
  }
}

/** Generations left: the plan's monthly limit plus grants, minus what's used. Never below 0. */
export function generationsLeft(limit: number, row: { used: number; granted: number } | null): number {
  return Math.max(0, limit + (row?.granted ?? 0) - (row?.used ?? 0));
}

/** This period's Usage row for a workspace, or null when nothing has been charged yet. */
async function usageRow(tx: Pick<Tx, "query" | "raw">, workspaceId: string, period: string) {
  return tx
    .query(
      tx.raw.sql`SELECT "used", "granted" FROM "Usage" WHERE "workspaceId" = ${workspaceId} AND "periodStart" = ${period}::date`
        .returnsRow({ used: "pg/int4@1", granted: "pg/int4@1" })
        .build(),
    )
    .first();
}

export type ChargeResult = { ok: true; period: string } | { ok: false; left: number };

/**
 * Takes `cost` generations from the workspace's pool for the period `now` falls in, if
 * they fit under `limit` plus the period's grants. One statement: a missing row is
 * inserted only when the cost fits, an existing one is updated only while it still fits.
 * No row back means it didn't fit, and nothing changed. The Workspace row must exist
 * (ensureActor), for the foreign key.
 */
export async function charge(tx: Tx, workspaceId: string, cost: number, limit: number, now: Date): Promise<ChargeResult> {
  const period = periodStart(now);
  if (cost <= 0) return { ok: true, period };
  const charged = await tx
    .query(
      tx.raw.sql`INSERT INTO "Usage" ("workspaceId", "periodStart", "used", "granted")
        SELECT ${workspaceId}, ${period}::date, ${cost}::int4, 0 WHERE ${cost}::int4 <= ${limit}::int4
        ON CONFLICT ("workspaceId", "periodStart") DO UPDATE
          SET "used" = "Usage"."used" + EXCLUDED."used"
          WHERE "Usage"."used" + EXCLUDED."used" <= ${limit}::int4 + "Usage"."granted"
        RETURNING "used"`
        .returnsRow({ used: "pg/int4@1" })
        .build(),
    )
    .first();
  if (charged) return { ok: true, period };
  return { ok: false, left: generationsLeft(limit, await usageRow(tx, workspaceId, period)) };
}

/** One `charge` ledger entry per paid job, in the period charge() used. Jobs that cost 0 get none. */
export async function recordCharges(tx: Tx, actor: Actor, period: string, jobs: Array<{ id: string; cost: number }>): Promise<void> {
  for (const job of jobs) {
    if (job.cost <= 0) continue;
    await tx.orm.public.CreditEntry.create({
      workspaceId: actor.workspaceId,
      userId: actor.userId,
      periodStart: period,
      reason: "charge",
      delta: job.cost,
      generationId: job.id,
    });
  }
}

/**
 * Gives a failed job's cost back, inside the transaction that moved it to failed (so only
 * the winner of that compare and set gets here). The period is the charge entry's, so a
 * job charged on the 31st and failed on the 1st refunds the month that paid. A job with no
 * charge entry (it cost 0, or predates billing) refunds nothing. A second refund for the
 * same job is a 23505 and rolls the failure back with it.
 */
export async function refundJob(tx: Tx, job: { id: string; workspaceId: string; userId: string; cost: number }): Promise<boolean> {
  if (job.cost <= 0) return false;
  const charged = await tx.orm.public.CreditEntry.where({ generationId: job.id, reason: "charge", workspaceId: job.workspaceId }).first();
  if (!charged) return false;
  const period = asPeriod(charged.periodStart);
  await tx.execute(
    tx.raw.sql`UPDATE "Usage" SET "used" = "used" - ${charged.delta}::int4
      WHERE "workspaceId" = ${job.workspaceId} AND "periodStart" = ${period}::date`
      .affectedCount()
      .build(),
  );
  await tx.orm.public.CreditEntry.create({
    workspaceId: job.workspaceId,
    userId: job.userId,
    periodStart: period,
    reason: "refund",
    delta: -charged.delta,
    generationId: job.id,
  });
  return true;
}

/** A stored period as "YYYY-MM-DD", whether the date codec gives a string or a Date (read in UTC, never local time). */
function asPeriod(value: string | Date): string {
  return typeof value === "string" ? value.slice(0, 10) : value.toISOString().slice(0, 10);
}

/** The workspace's Usage row for the period `now` falls in, for the header and the composer. */
export async function readUsage(tx: Pick<Tx, "query" | "raw">, workspaceId: string, now: Date) {
  return usageRow(tx, workspaceId, periodStart(now));
}
