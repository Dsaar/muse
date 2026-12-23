/**
 * The one database client (AGENTS.md: Data). Queries live in lib/data/ and every
 * function there takes userId; nothing else imports this except scripts.
 *
 * The client connects lazily on its first query. In dev it's kept on globalThis,
 * because hot reload would otherwise open a new pool on every edit. The server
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

const globalForDb = globalThis as unknown as { admuseDb?: ReturnType<typeof createClient> };

export const db = globalForDb.admuseDb ?? createClient();

if (process.env.NODE_ENV !== "production") globalForDb.admuseDb = db;
