import { formats, type Format } from "@/lib/data/types";

/*
 * Hand-written input checks for the studio's routes. Plan 02 runs without zod
 * (the user's choice); the database plan replaces these with zod schemas.
 */

const idPattern = /^[A-Za-z0-9_-]{1,64}$/;

/** An id from a URL, or null when it isn't one of ours in shape. */
export function parseId(value: unknown): string | null {
  return typeof value === "string" && idPattern.test(value) ? value : null;
}

export function parseFormat(value: unknown): Format | null {
  return formats.find((format) => format === value) ?? null;
}
