/**
 * The credit invariant (plan 12, docs/data-model.md: Audit). Reads only.
 *
 *   - For each (workspace, period): Usage.used = Σ charge + refund, and Usage.granted = Σ grant + adjustment.
 *   - Every job that still exists with cost > 0 has exactly one charge.
 *   - Every failed job with cost > 0 has exactly one refund, and no other job has one.
 *
 * Used by npm run audit:credits (everything) and npm run check:credits (its own workspaces).
 */
import { db } from "@/prisma/db";

export type AuditProblem = { workspaceId: string; what: string };

export async function auditCredits(): Promise<AuditProblem[]> {
  const problems: AuditProblem[] = [];

  const counters = await db
    .query(
      db.raw.sql`WITH ledger AS (
          SELECT "workspaceId", "periodStart",
            COALESCE(SUM(delta) FILTER (WHERE reason IN ('charge', 'refund')), 0)::int4 AS used,
            COALESCE(SUM(delta) FILTER (WHERE reason IN ('grant', 'adjustment')), 0)::int4 AS granted
          FROM "CreditEntry" GROUP BY "workspaceId", "periodStart")
        SELECT COALESCE(u."workspaceId", l."workspaceId") AS "workspaceId",
          COALESCE(u."periodStart", l."periodStart")::text AS period,
          COALESCE(u.used, 0)::int4 AS used, COALESCE(l.used, 0)::int4 AS "ledgerUsed",
          COALESCE(u.granted, 0)::int4 AS granted, COALESCE(l.granted, 0)::int4 AS "ledgerGranted"
        FROM "Usage" u FULL OUTER JOIN ledger l ON l."workspaceId" = u."workspaceId" AND l."periodStart" = u."periodStart"
        WHERE COALESCE(u.used, 0) <> COALESCE(l.used, 0) OR COALESCE(u.granted, 0) <> COALESCE(l.granted, 0)`
        .returnsRow({
          workspaceId: "pg/text@1",
          period: "pg/text@1",
          used: "pg/int4@1",
          ledgerUsed: "pg/int4@1",
          granted: "pg/int4@1",
          ledgerGranted: "pg/int4@1",
        })
        .build(),
    )
    .toArray();
  for (const row of counters) {
    problems.push({
      workspaceId: row.workspaceId,
      what: `${row.period}: Usage used ${row.used} granted ${row.granted}, ledger used ${row.ledgerUsed} granted ${row.ledgerGranted}`,
    });
  }

  const jobs = await db
    .query(
      db.raw.sql`SELECT g.id::text AS id, g."workspaceId", g.status::text AS status, g.cost::int4 AS cost,
          (SELECT count(*) FROM "CreditEntry" c WHERE c."generationId" = g.id AND c.reason = 'charge')::int4 AS charges,
          (SELECT count(*) FROM "CreditEntry" c WHERE c."generationId" = g.id AND c.reason = 'refund')::int4 AS refunds
        FROM "Generation" g`
        .returnsRow({ id: "pg/text@1", workspaceId: "pg/text@1", status: "pg/text@1", cost: "pg/int4@1", charges: "pg/int4@1", refunds: "pg/int4@1" })
        .build(),
    )
    .toArray();
  for (const job of jobs) {
    const paid = job.cost > 0;
    const wantCharges = paid ? 1 : 0;
    const wantRefunds = paid && job.status === "failed" ? 1 : 0;
    if (job.charges !== wantCharges || job.refunds !== wantRefunds) {
      problems.push({
        workspaceId: job.workspaceId,
        what: `job ${job.id} (${job.status}, cost ${job.cost}): ${job.charges} charge(s), ${job.refunds} refund(s), expected ${wantCharges} and ${wantRefunds}`,
      });
    }
  }
  return problems;
}
