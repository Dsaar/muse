/**
 * What a user may do this period. Today it only knows the period itself; the
 * billing plan adds Clerk's has() here, and this stays the only file that knows
 * Clerk's plan keys (AGENTS.md: Plans): `free` and `pro` for a person, `org:team`
 * for a team. Their numbers come from the catalog in lib/plans.ts.
 */

/**
 * The start of the credit period a moment falls in: the 1st of its UTC month, as
 * the date Postgres stores ("2026-12-01"). Usage and CreditEntry rows are keyed by
 * it, so following Clerk's billing period later changes only this function.
 */
export function periodStart(moment: Date): string {
  const month = String(moment.getUTCMonth() + 1).padStart(2, "0");
  return `${moment.getUTCFullYear()}-${month}-01`;
}
