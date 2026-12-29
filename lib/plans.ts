/**
 * The plan catalog: every fact about each plan, in one place (plan 11).
 * The credit counter, the pricing page and, later, billing all read it.
 * Only lib/entitlements.ts maps Clerk's plan keys onto these (plan 12).
 */

/** Clerk Billing feature slugs. Each paid plan gets all three. */
export type PlanFeature = "four_variations" | "hd_download" | "full_history";

export type Plan = {
  key: "free" | "pro" | "team";
  name: string;
  /** US dollars a month. */
  priceUsd: number;
  /** Who subscribes in Clerk Billing: a person, or a team (an organization plan, `org:team`). */
  payer: "user" | "organization";
  /** Per workspace and UTC calendar month. A team's members share its pool. */
  monthlyGenerations: number;
  maxVariations: number;
  /** People who share the workspace. Clerk caps a team at 5 seats (plan 09). */
  seats: number;
  features: readonly PlanFeature[];
  /** The one sentence under the price on the pricing page. */
  blurb: string;
  /** The pricing card's button. */
  cta: string;
};

const paidFeatures = ["four_variations", "hd_download", "full_history"] as const satisfies readonly PlanFeature[];

export const plans = {
  free: {
    key: "free",
    name: "Free",
    priceUsd: 0,
    payer: "user",
    monthlyGenerations: 10,
    maxVariations: 2,
    seats: 1,
    features: [],
    blurb: "Try AdMuse and create stunning ads.",
    cta: "Get started",
  },
  pro: {
    key: "pro",
    name: "Pro",
    priceUsd: 19,
    payer: "user",
    monthlyGenerations: 200,
    maxVariations: 4,
    seats: 1,
    features: paidFeatures,
    blurb: "Unlock the full power of AdMuse for creators and businesses.",
    cta: "Upgrade to Pro",
  },
  team: {
    key: "team",
    name: "Team",
    priceUsd: 49,
    payer: "organization",
    monthlyGenerations: 600,
    maxVariations: 4,
    seats: 5,
    features: paidFeatures,
    blurb: "One shared pool for up to 5 people who make ads together.",
    cta: "Start a team",
  },
} as const satisfies { [K in Plan["key"]]: Plan & { key: K } };

export type PlanName = keyof typeof plans;

/** The order plans are shown in. */
export const planOrder: readonly PlanName[] = ["free", "pro", "team"];

/** The plan the pricing page recommends: the yellow button and the teal glow. */
export const featuredPlan: PlanName = "pro";

/** Variations a prompt makes unless the person picks more (plan 12). Every plan allows it. */
export const DEFAULT_VARIATIONS = 2;

/** Without full_history, chats active in the last this many days are shown (plan 12). */
export const HISTORY_DAYS = 30;

/** The counts the variation picker offers. A plan's maxVariations caps them. */
export const variationChoices = [2, 3, 4] as const;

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
