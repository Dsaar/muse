import { z } from "zod";
import { formats, type Format } from "@/lib/data/types";

/*
 * Input checks for the studio's routes and pages, with zod (AGENTS.md: validate at
 * every boundary). Ids are UUIDs, so a malformed one never reaches Postgres.
 */

const idSchema = z.uuid();
const formatSchema = z.enum(formats as [Format, ...Format[]]);

/** An id from a URL, or null when it isn't a UUID. */
export function parseId(value: unknown): string | null {
  const result = idSchema.safeParse(value);
  return result.success ? result.data.toLowerCase() : null;
}

export function parseFormat(value: unknown): Format | null {
  const result = formatSchema.safeParse(value);
  return result.success ? result.data : null;
}
