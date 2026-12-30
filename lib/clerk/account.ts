/**
 * The Clerk side of deleting an account (plan 13). Clerk owns people, teams and roles,
 * so who is a team's only admin is asked of Clerk each time, never stored.
 *
 * Plain fetch to the Backend API with a timeout (invariant 10) and zod at the boundary
 * (invariant 9), like lib/clerk/billing-plans.ts: the SDK's calls have no timeout, and
 * plain fetch also runs in the check scripts.
 *
 * Clerk itself lets a team's last admin be deleted (checked in plan 13, step 1), which
 * would leave the team with nobody who can manage it, so soleAdminTeams is the guard.
 */
import { z } from "zod";

const CLERK_TIMEOUT_MS = 5000;
const DELETE_TIMEOUT_MS = 10_000;
const ADMIN_ROLE = "org:admin";
/** Clerk caps a page at 100. A person in more teams than this pages on. */
const PAGE = 100;

const membershipsSchema = z.object({
  data: z.array(z.object({ role: z.string(), organization: z.object({ id: z.string(), name: z.string() }) })),
  total_count: z.number(),
});
const countSchema = z.object({ total_count: z.number() });

function secretKey(): string {
  const key = process.env["CLERK_SECRET_KEY"];
  if (!key) throw new Error("CLERK_SECRET_KEY is not set.");
  return key;
}

async function clerkApi(method: "GET" | "DELETE", path: string, timeoutMs = CLERK_TIMEOUT_MS): Promise<{ status: number; body: unknown }> {
  const response = await fetch(`https://api.clerk.com/v1${path}`, {
    method,
    headers: { Authorization: `Bearer ${secretKey()}` },
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  return { status: response.status, body: await response.json().catch(() => null) };
}

export type SoleAdminCheck = { ok: true; teams: string[] } | { ok: false };

/**
 * The teams where this person is the only admin, by name. Empty means they may delete
 * their account. { ok: false } when Clerk couldn't answer: the caller refuses, because
 * the check fails closed. One call per page of memberships, plus one per team they admin.
 */
export async function soleAdminTeams(userId: string): Promise<SoleAdminCheck> {
  try {
    const adminOf: Array<{ id: string; name: string }> = [];
    for (let offset = 0; ; offset += PAGE) {
      const answer = await clerkApi("GET", `/users/${encodeURIComponent(userId)}/organization_memberships?limit=${PAGE}&offset=${offset}`);
      if (answer.status !== 200) throw new Error(`Clerk memberships answered ${answer.status}`);
      const page = membershipsSchema.parse(answer.body);
      adminOf.push(...page.data.filter((m) => m.role === ADMIN_ROLE).map((m) => m.organization));
      if (offset + PAGE >= page.total_count) break;
    }

    const teams: string[] = [];
    for (const team of adminOf) {
      const answer = await clerkApi("GET", `/organizations/${encodeURIComponent(team.id)}/memberships?role=${encodeURIComponent(ADMIN_ROLE)}&limit=1`);
      if (answer.status !== 200) throw new Error(`Clerk team admins answered ${answer.status}`);
      if (countSchema.parse(answer.body).total_count <= 1) teams.push(team.name);
    }
    return { ok: true, teams };
  } catch (error) {
    console.error("soleAdminTeams: couldn't check the person's teams", error);
    return { ok: false };
  }
}

/**
 * Deletes the person in Clerk: the last step of deleting an account. Clerk ends their
 * subscription and memberships with them (plan 13, step 1). A 404 means an earlier press
 * already did it, which counts as done. Never retried here: the person presses again.
 */
export async function deleteClerkUser(userId: string): Promise<boolean> {
  try {
    const answer = await clerkApi("DELETE", `/users/${encodeURIComponent(userId)}`, DELETE_TIMEOUT_MS);
    if (answer.status === 200 || answer.status === 404) return true;
    console.error(`deleteClerkUser: Clerk answered ${answer.status}`, answer.body);
    return false;
  } catch (error) {
    console.error("deleteClerkUser: Clerk couldn't be reached", error);
    return false;
  }
}
