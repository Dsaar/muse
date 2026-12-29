/*
 * npm run check:billing
 *
 * Proves the plans in Clerk Billing match the catalog in lib/plans.ts (plan 12): every
 * paid plan exists in the right tab (User or Organization) with the same slug, monthly
 * price and feature slugs. Prints each plan's id, the one thing checkout needs.
 *
 * Reads only. Costs nothing.
 */
import "dotenv/config";
import { fetchBillingPlans } from "../lib/clerk/billing-plans";
import { planOrder, plans } from "../lib/plans";

let failures = 0;
function report(ok: boolean, name: string, detail: string) {
  if (!ok) failures++;
  console.log(`${ok ? "✅" : "❌"} ${name}\n     ${detail}`);
}

async function main() {
  const clerkPlans = await fetchBillingPlans();
  console.log(`Clerk has ${clerkPlans.length} plan(s): ${clerkPlans.map((p) => `${p.for_payer_type}:${p.slug}`).join(", ")}\n`);

  for (const key of planOrder) {
    const plan = plans[key];
    if (plan.priceUsd === 0) continue; // Free is Clerk's default free_user / free_org plan.
    const payer = plan.payer === "organization" ? "org" : "user";
    const found = clerkPlans.find((p) => p.slug === plan.key && p.for_payer_type === payer);
    if (!found) {
      report(false, `${plan.name}: exists`, `no ${payer} plan with slug "${plan.key}" (create it in the ${payer === "org" ? "Organization" : "User"} Plans tab)`);
      continue;
    }
    const features = (found.features ?? []).map((f) => f.slug).sort();
    const expected = [...plan.features].sort();
    report(found.fee.amount === plan.priceUsd * 100, `${plan.name}: price`, `${found.fee.amount} cents a month, catalog ${plan.priceUsd * 100}`);
    report(found.is_recurring, `${plan.name}: recurring`, `is_recurring ${found.is_recurring}`);
    report(
      features.length === expected.length && features.every((f, i) => f === expected[i]),
      `${plan.name}: features`,
      `Clerk [${features.join(", ")}], catalog [${expected.join(", ")}]`,
    );
    console.log(`     id ${found.id}\n`);
  }

  if (failures > 0) {
    console.log(`\n${failures} check(s) failed.`);
    process.exit(1);
  }
  console.log("\nAll billing checks passed.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
