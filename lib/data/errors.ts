/**
 * Postgres's unique violation (SQL state 23505). Prisma 8 puts the state on the error or
 * one of its causes (plan 04), and there are no P2002 style codes.
 */
export function isUniqueViolation(error: unknown): boolean {
  for (let e: unknown = error; e && typeof e === "object"; e = (e as { cause?: unknown }).cause) {
    if ((e as { sqlState?: unknown }).sqlState === "23505") return true;
  }
  return false;
}
