/**
 * The numbers behind each plan and each action, from AGENTS.md (Cost safety).
 * Only lib/entitlements.ts (added with billing) maps Clerk's plan keys onto these.
 */

export const planLimits = {
  free: { monthlyGenerations: 10, maxVariations: 2 },
  pro: { monthlyGenerations: 200, maxVariations: 4 },
} as const;

export type PlanName = keyof typeof planLimits;

/** Every prompt makes this many variations, until billing turns on Pro's 4 (plan 06). */
export const GENERATE_VARIATIONS = 2;

/** Generations each action uses. Generate is per variation. */
export const actionCost = {
  generate: 1,
  edit: 1,
  background: 1,
  remove: 1,
  fill169: 1,
  headline: 0,
  crop: 0,
  download: 0,
} as const;
