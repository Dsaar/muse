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
 * Inserts the person's User row and the workspace's row if they aren't there yet, inside
 * the caller's transaction. Runs before every write, so a teammate's first prompt in a
 * team chat has the User row its foreign keys need. Two statements, nothing read back.
 */
export async function ensureActor(tx: Tx, actor: Actor): Promise<void> {
  await tx.execute(tx.raw.sql`INSERT INTO "User" ("id") VALUES (${actor.userId}) ON CONFLICT ("id") DO NOTHING`.affectedCount().build());
  await tx.execute(
    tx.raw.sql`INSERT INTO "Workspace" ("id", "kind") VALUES (${actor.workspaceId}, ${workspaceKind(actor)}) ON CONFLICT ("id") DO NOTHING`
      .affectedCount()
      .build(),
  );
}
