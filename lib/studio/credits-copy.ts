/**
 * What the app says about generations and plans (plan 12). Shared by the server actions'
 * refusals and the studio's notes, so a refusal and the note beside the composer agree.
 */
import { HISTORY_DAYS, plans } from "@/lib/plans";

/** "1 Jan": the reset date, in UTC like the period itself. */
export function resetDay(resetsOn: Date): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(resetsOn);
}

function generations(n: number): string {
  return n === 1 ? "1 generation" : `${n} generations`;
}

/** Why a press didn't fit: how many are left, when they reset, and the way to more if there is one here. */
export function noCreditsMessage(left: number, resetsOn: Date, canBuy: "pro" | "team" | null): string {
  const now = left === 0 ? `No generations left this month. They reset on ${resetDay(resetsOn)}.` : `Only ${generations(left)} left this month.`;
  if (canBuy === "pro") return `${now} Upgrade to Pro for ${plans.pro.monthlyGenerations} a month.`;
  if (canBuy === "team") return `${now} Subscribe to Team for ${plans.team.monthlyGenerations} a month.`;
  return now;
}

/** A team without a plan: what each person can do about it. */
export function noPlanMessage(isAdmin: boolean): string {
  return isAdmin ? "This team has no plan yet. Subscribe to Team to generate." : "This team has no plan yet. Ask a team admin to subscribe.";
}

export const tooOldMessage = `This chat is more than ${HISTORY_DAYS} days old. Upgrade to Pro to open it again.`;

/** More variations than the plan makes. */
export function tooManyVariationsMessage(max: number): string {
  return `Your plan makes up to ${max} variations. Upgrade to Pro for ${plans.pro.maxVariations}.`;
}

/** Why a press that needs `need` generations can't go now, from the open workspace's plan view, or null when it fits. */
export function creditBlock(plan: { plan: string; left: number; resetsOn: Date; canBuy: "pro" | "team" | null }, need: number): string | null {
  if (plan.plan === "none") return noPlanMessage(plan.canBuy === "team");
  if (plan.left < need) return noCreditsMessage(plan.left, plan.resetsOn, plan.canBuy);
  return null;
}
