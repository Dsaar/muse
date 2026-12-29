/*
 * npm run audit:credits
 *
 * Checks the credit invariant on the whole database (plan 12): every Usage counter equals
 * its ledger, every paid job has one charge, and every failed paid job has one refund.
 * Reads only. Exits 1 on any mismatch.
 */
import "dotenv/config";
import { auditCredits } from "../lib/jobs/audit";
import { db } from "../prisma/db";

async function main() {
  try {
    const problems = await auditCredits();
    for (const problem of problems) console.log(`❌ ${problem.workspaceId}  ${problem.what}`);
    console.log(problems.length ? `\n✗ ${problems.length} problem(s).` : "✓ Every counter matches its ledger, and every paid job has its charge and refund.");
    process.exitCode = problems.length ? 1 : 0;
  } finally {
    await db.close();
  }
}

main();
