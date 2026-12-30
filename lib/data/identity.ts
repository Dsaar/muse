/**
 * The thin rows that stand for Clerk's people and workspaces (plan 09). Nothing is
 * copied from Clerk but the id: no name, no email, no team name.
 */
import type { db } from "@/prisma/db";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Who is writing, and in which workspace: the session's userId and workspaceId (lib/auth.ts). */
export type Actor = { userId: string; workspaceId: string };

/** Personal workspaces are the user's own id; a team's is its Clerk organization id (org_…). */
export function workspaceKind(actor: Actor): "personal" | "team" {
  return actor.workspaceId === actor.userId ? "personal" : "team";
}

/**
 * The person asked to delete their account (User.deletedAt is set, plan 13). From then
 * on every write is refused, so nothing new lands in a workspace being purged.
 */
export class AccountClosingError extends Error {
  constructor() {
    super("This account is being deleted.");
    this.name = "AccountClosingError";
  }
}

/**
 * Inserts the person's User row and the workspace's row if they aren't there yet, inside
 * the caller's transaction. Runs before every write, so a teammate's first prompt in a
 * team chat has the User row its foreign keys need.
 *
 * Then it reads the row FOR SHARE and throws AccountClosingError if the account is being
 * deleted (plan 13). The share lock is held to the end of the caller's transaction, so
 * markAccountClosing's UPDATE waits for every write in flight: a press either commits
 * before the mark, where the deletion sees its job, or is refused after it.
 */
export async function ensureActor(tx: Tx, actor: Actor): Promise<void> {
  await tx.execute(tx.raw.sql`INSERT INTO "User" ("id") VALUES (${actor.userId}) ON CONFLICT ("id") DO NOTHING`.affectedCount().build());
  await tx.execute(
    tx.raw.sql`INSERT INTO "Workspace" ("id", "kind") VALUES (${actor.workspaceId}, ${workspaceKind(actor)}) ON CONFLICT ("id") DO NOTHING`
      .affectedCount()
      .build(),
  );
  const user = await tx
    .query(
      tx.raw.sql`SELECT ("deletedAt" IS NOT NULL)::int4 AS closing FROM "User" WHERE "id" = ${actor.userId} FOR SHARE`
        .returnsRow({ closing: "pg/int4@1" })
        .build(),
    )
    .first();
  if (user?.closing) throw new AccountClosingError();
}
