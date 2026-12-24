/*
 * npm run sweep
 *
 * Resolves stuck jobs for every user (plan 06): queued for more than 30 s means its
 * runner never started, so it runs now; running for more than 3 min 30 s means its runner
 * died, so it gets one last look for its image, then completes or fails. A start is never
 * sent twice. Safe to run at any time and as often as you like.
 */
import "dotenv/config";
import { sweepStuck } from "../lib/jobs/recover";
import { db } from "../prisma/db";

async function main() {
  const count = await sweepStuck();
  console.log(count ? `Resolved ${count} stuck job(s).` : "No stuck jobs.");
  await db.close();
}

main().catch(async (error) => {
  console.error(error);
  await db.close();
  process.exit(1);
});
