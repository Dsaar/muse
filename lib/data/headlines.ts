/**
 * The headline on one ad (plan 10). Asset.headline is presentation data, the only column
 * of an asset that changes in place (invariant 6): it's drawn by a signed overlay at
 * delivery, so a change makes no new image. One per image, shared by the workspace, and
 * the last write wins.
 */
import { io } from "next/cache";
import { db } from "@/prisma/db";

/**
 * Sets or clears (null, sent as '' because raw SQL takes no null) the headline of one of
 * the workspace's results, in one statement.
 * A 16:9 fill takes its source's headline, so it has none of its own, and the product
 * photo has none. Returns false when the asset isn't one of these, which callers answer
 * as "not found": missing and not yours look the same (invariant 1).
 */
export async function setHeadline(workspaceId: string, assetId: string, headline: string | null): Promise<boolean> {
  await io();
  const changed = await db.execute(
    db.raw.sql`UPDATE "Asset" AS a SET headline = NULLIF(${headline ?? ""}, '')
      WHERE a.id = ${assetId}::uuid
        AND a."workspaceId" = ${workspaceId}
        AND a.kind = 'generated'
        AND NOT EXISTS (
          SELECT 1 FROM "Generation" g JOIN "Message" m ON m.id = g."messageId" AND m."workspaceId" = g."workspaceId"
          WHERE g.id = a."generationId" AND m.kind = 'fill169'
        )`
      .affectedCount()
      .build(),
  );
  return changed.affectedRows === 1;
}
