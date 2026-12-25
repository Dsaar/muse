/**
 * The one database client (AGENTS.md: Data). Queries live in lib/data/ and every
 * function there takes userId; nothing else imports this except scripts.
 *
 * The client connects lazily on its first query. In dev it's kept on globalThis,
 * because hot reload would otherwise open a new pool on every edit, and replaced only
 * when the contract changes. The server
 * never closes it; scripts call db.close() when they're done.
 */
import postgres from "@prisma/orm-postgres/runtime";
import { contractFromJson } from "@prisma/orm-postgres/static";
import type { Contract } from "./contract.d";
import contractJson from "./contract.json" with { type: "json" };

export const contract = contractFromJson<Contract>(contractJson);

function createClient() {
  return postgres({ contract, url: process.env["DATABASE_URL"] });
}

type Client = ReturnType<typeof createClient>;
const globalForDb = globalThis as unknown as { admuseDbForContract?: { client: Client; storageHash: string } };

/**
 * The kept client is tied to the contract it was built from. After a migration (a new
 * storage hash) hot reload makes a fresh one, so new tables exist without restarting
 * next dev (found in plan 07: the old client had no ProductRead).
 */
const storageHash = contractJson.storage.storageHash;
const kept = globalForDb.admuseDbForContract;
if (kept && kept.storageHash !== storageHash) void kept.client.close().catch(() => {});

export const db = kept?.storageHash === storageHash ? kept.client : createClient();

if (process.env.NODE_ENV !== "production") globalForDb.admuseDbForContract = { client: db, storageHash };
