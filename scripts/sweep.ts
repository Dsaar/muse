/*
 * npm run sweep
 *
 * Resolves stuck jobs for every user (plan 06): queued for more than 30 s means its
 * runner never started, so it runs now; running for more than 3 min 30 s means its runner
 * died, so it gets one last look for its image, then completes or fails. A start is never
 * sent twice. A product read still "reading" after 2 minutes is marked failed (plan 07).
 * Each deleted chat with no job in flight is purged: its images, then its rows (plan 13).
 * Safe to run at any time and as often as you like.
 */
import "dotenv/config";
import { deletedChats, purgeChat } from "../lib/data/deletion";
import { failStaleReads } from "../lib/data/product-reads";
import { sweepStuck } from "../lib/jobs/recover";
import { db } from "../prisma/db";

async function main() {
  const count = await sweepStuck();
  console.log(count ? `Resolved ${count} stuck job(s).` : "No stuck jobs.");
  const reads = await failStaleReads();
  console.log(reads ? `Marked ${reads} stale product read(s) failed.` : "No stale product reads.");

  // One chat at a time: a chat Cloudinary won't confirm stays for the next sweep, and the rest go on.
  const chats = await deletedChats();
  const counts = { purged: 0, waiting: 0, failed: 0 };
  for (const chat of chats) {
    try {
      const result = await purgeChat(chat.workspaceId, chat.id);
      if (result === "purged") counts.purged++;
      if (result === "waiting") counts.waiting++;
    } catch (error) {
      counts.failed++;
      console.error(`Couldn't purge chat ${chat.id}; the next sweep tries again.`, error);
    }
  }
  console.log(chats.length ? `Deleted chats: ${counts.purged} purged, ${counts.waiting} waiting for their jobs, ${counts.failed} to retry.` : "No deleted chats.");
  await db.close();
}

main().catch(async (error) => {
  console.error(error);
  await db.close();
  process.exit(1);
});
