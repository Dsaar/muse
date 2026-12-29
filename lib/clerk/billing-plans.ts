/**
 * The plans in Clerk Billing, read from the Backend API (plan 12). Clerk owns plans and
 * subscriptions; lib/plans.ts is the catalog they're made from, and npm run check:billing
 * proves the two agree. The app only needs each paid plan's id, for the checkout drawer
 * (lib/clerk/checkout.ts).
 *
 * Plain fetch with a 3 s timeout (invariant 10) and zod at the boundary (invariant 9).
 * The SDK's billing.getPlanList has no timeout, so it isn't used.
 */
import { z } from "zod";

const LOOKUP_TIMEOUT_MS = 3000;

/** The fields we read from a Clerk plan. Extra fields are kept, so the check can report them. */
const clerkPlanSchema = z.looseObject({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  for_payer_type: z.enum(["user", "org"]),
  fee: z.object({ amount: z.number() }),
  is_recurring: z.boolean(),
  features: z.array(z.looseObject({ slug: z.string() })).nullable(),
  /** Seat pricing on an organization plan: the last tier's end is its seat limit. */
  unit_prices: z
    .array(z.looseObject({ name: z.string(), tiers: z.array(z.looseObject({ ends_after_block: z.number().nullable() })) }))
    .nullish(),
});

export type ClerkPlan = z.infer<typeof clerkPlanSchema>;

const planListSchema = z.object({ data: z.array(clerkPlanSchema) });

/** Every plan for one payer type. Throws when Clerk can't answer in time or answers something else. */
async function listFor(payerType: "user" | "org", secretKey: string): Promise<ClerkPlan[]> {
  const response = await fetch(`https://api.clerk.com/v1/billing/plans?payer_type=${payerType}&limit=100`, {
    headers: { Authorization: `Bearer ${secretKey}` },
    signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Clerk billing plans answered ${response.status}`);
  return planListSchema.parse(await response.json()).data;
}

/** Every user and organization plan in the instance. */
export async function fetchBillingPlans(): Promise<ClerkPlan[]> {
  const secretKey = process.env["CLERK_SECRET_KEY"];
  if (!secretKey) throw new Error("CLERK_SECRET_KEY is not set.");
  const [user, org] = await Promise.all([listFor("user", secretKey), listFor("org", secretKey)]);
  return [...user, ...org];
}
