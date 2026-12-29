/**
 * What the open workspace may do this period (plan 12). This is the only file that knows
 * Clerk's plan keys (AGENTS.md: Plans): `pro` for a person and `org:team` for a team.
 * Their numbers and features come from the catalog in lib/plans.ts, so the counter, the
 * pricing page and the checks can never disagree.
 *
 * The plan is read with has() from Clerk's signed session token on every request: a
 * server check with no network call. The open workspace decides it: in a team, only the
 * team's plan counts; in Personal, only the person's. A team without Team has no plan,
 * so it can open its chats and invite people, but has 0 generations.
 */
import { auth } from "@clerk/nextjs/server";
import { io } from "next/cache";
import { HISTORY_DAYS, plans, type PlanFeature, type PlanName } from "./plans";

export type Entitlements = {
  /** none: a team without a plan. */
  plan: PlanName | "none";
  monthlyGenerations: number;
  maxVariations: number;
  features: readonly PlanFeature[];
  isTeam: boolean;
  /** What Upgrade opens here: Pro from Free, Team for an admin of a team without a plan. Null when nothing can be bought here. */
  canBuy: "pro" | "team" | null;
  /** Chats last active before this are hidden. Null with full_history. */
  historyCutoff: Date | null;
};

/** Clerk's has(), narrowed to what we ask it. */
type Has = (params: { plan: string }) => boolean;

/** The organization role that can buy for a team (Clerk's default admin role). */
const ADMIN_ROLE = "org:admin";

/**
 * Entitlements from a session's facts. Pure, so the checks can call it with any session.
 * orgId is checked first: without it, has({ plan: "org:team" }) would ask about the person.
 */
export function entitlementsFrom(input: { orgId: string | null | undefined; orgRole: string | null | undefined; has: Has; now: Date }): Entitlements {
  const isTeam = Boolean(input.orgId);
  let plan: Entitlements["plan"];
  if (isTeam) plan = input.has({ plan: "org:team" }) ? "team" : "none";
  else plan = input.has({ plan: "pro" }) ? "pro" : "free";

  const catalog = plan === "none" ? null : plans[plan];
  const features: readonly PlanFeature[] = catalog?.features ?? [];
  const canBuy = plan === "free" ? "pro" : plan === "none" && input.orgRole === ADMIN_ROLE ? "team" : null;
  return {
    plan,
    monthlyGenerations: catalog?.monthlyGenerations ?? 0,
    maxVariations: catalog?.maxVariations ?? 0,
    features,
    isTeam,
    canBuy,
    historyCutoff: features.includes("full_history") ? null : new Date(input.now.getTime() - HISTORY_DAYS * 24 * 60 * 60 * 1000),
  };
}

/**
 * The open workspace's entitlements, from the session. Call it after requireWorkspace(),
 * so a signed out request never gets here. It reads the clock (the history cutoff), so
 * it awaits io() first and, in a page, runs inside a Suspense boundary (AGENTS.md gotcha).
 */
export async function getEntitlements(): Promise<Entitlements> {
  const { orgId, orgRole, has } = await auth();
  await io();
  return entitlementsFrom({ orgId, orgRole, has, now: new Date() });
}

export function hasFeature(entitlements: Entitlements, feature: PlanFeature): boolean {
  return entitlements.features.includes(feature);
}

/**
 * The start of the credit period a moment falls in: the 1st of its UTC month, as
 * the date Postgres stores ("2026-12-01"). Usage and CreditEntry rows are keyed by
 * it, so following Clerk's billing period later changes only this function.
 */
export function periodStart(moment: Date): string {
  const month = String(moment.getUTCMonth() + 1).padStart(2, "0");
  return `${moment.getUTCFullYear()}-${month}-01`;
}

/** The day the current period's pool resets: the 1st of the next UTC month. */
export function nextPeriodStart(moment: Date): Date {
  return new Date(Date.UTC(moment.getUTCFullYear(), moment.getUTCMonth() + 1, 1));
}
