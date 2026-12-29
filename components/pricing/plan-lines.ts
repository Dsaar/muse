import { planOrder, plans, type Plan, type PlanFeature } from "@/lib/plans";

/** One line on a plan card. `strong` is the number, shown bold between the two halves. */
export type PlanLine = { before?: string; strong?: string; after?: string };

/** What each Pro feature says on a card. Four variations is the variations line already. */
const featureLines: Partial<Record<PlanFeature, string>> = {
  hd_download: "HD downloads",
  full_history: "Full chat history",
};

/** True on every plan today (plans 08 and 10), so only the first card lists them. */
const basics: PlanLine[] = [{ after: "Edit, background and remove" }, { after: "Exports in 1:1, 4:5 and 16:9" }];

function sameFeatures(a: Plan, b: Plan) {
  return a.maxVariations === b.maxVariations && a.features.length === b.features.length && a.features.every((f) => b.features.includes(f));
}

function generations(plan: Plan): PlanLine {
  return { strong: plan.monthlyGenerations.toLocaleString("en-US"), after: plan.seats > 1 ? " generations / month, shared" : " generations / month" };
}

/**
 * A card's lines, built only from the catalog, so the page can't disagree with what
 * the app enforces. A plan with the same features as an earlier paid plan says
 * "Everything in <that plan>" and then only what differs.
 */
export function planLines(plan: Plan): PlanLine[] {
  const index = planOrder.indexOf(plan.key);
  const same = planOrder
    .slice(0, index)
    .map((key) => plans[key])
    .find((earlier) => earlier.features.length > 0 && sameFeatures(earlier, plan));

  if (same) {
    const lines: PlanLine[] = [{ after: `Everything in ${same.name}` }, generations(plan)];
    if (plan.seats > 1) lines.push({ before: "Up to ", strong: String(plan.seats), after: " people" });
    return lines;
  }

  const lines: PlanLine[] = [generations(plan), { strong: String(plan.maxVariations), after: " variations per prompt" }];
  for (const feature of plan.features) {
    const text = featureLines[feature];
    if (text) lines.push({ after: text });
  }
  return index === 0 ? [...lines, ...basics] : lines;
}
