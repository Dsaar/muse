/**
 * Recovery for jobs whose runner never ran or died. after() is best effort (it stops
 * when the server stops), so a job can be left queued or running with nobody watching.
 *
 *   - queued for more than 30 s: its after() never ran, so run it (the claim keeps it to one runner)
 *   - running for more than 3 min 30 s: its runner died, so resolve it (one look, then complete or fail)
 *
 * The status route calls resumeStuck for the message it polls, and npm run sweep calls
 * sweepStuck for everyone. Both use the runner's compare and set steps, so they can't
 * start a job twice or move a status backwards.
 */
import { db } from "@/prisma/db";
import { JOB_DEADLINE_MS, resolveOverdue, runJob } from "./run";

export const QUEUED_STUCK_MS = 30_000;
export const RUNNING_STUCK_MS = JOB_DEADLINE_MS + 30_000;

type InFlightJob = { id: string; workspaceId: string; status: string; createdAt: Date; startedAt: Date | null };

/** Jobs this process is already recovering, so overlapping polls don't double the work. */
const recovering = new Set<string>();

function isStuck(job: InFlightJob, now: number): boolean {
  if (job.status === "queued") return now - job.createdAt.getTime() > QUEUED_STUCK_MS;
  return job.status === "running" && job.startedAt !== null && now - job.startedAt.getTime() > RUNNING_STUCK_MS;
}

async function recover(job: InFlightJob): Promise<void> {
  if (recovering.has(job.id)) return;
  recovering.add(job.id);
  try {
    if (job.status === "queued") await runJob(job.workspaceId, job.id);
    else await resolveOverdue(job.workspaceId, job.id);
  } catch (error) {
    console.error(`[job ${job.id}] recovery failed; the next poll or sweep tries again`, error);
  } finally {
    recovering.delete(job.id);
  }
}

/** Recovers the stuck jobs of one of the workspace's messages. Returns how many it picked up. */
export async function resumeStuck(workspaceId: string, messageId: string): Promise<number> {
  const jobs = await db.orm.public.Generation.where({ workspaceId, messageId })
    .where((g) => g.status.in(["queued", "running"]))
    .all();
  const now = Date.now();
  const stuck = jobs.filter((job) => isStuck(job, now));
  await Promise.all(stuck.map(recover));
  return stuck.length;
}

/** Recovers the stuck jobs of one workspace, like a Personal workspace being deleted (plan 13). */
export async function resumeStuckIn(workspaceId: string): Promise<number> {
  const jobs = await db.orm.public.Generation.where({ workspaceId })
    .where((g) => g.status.in(["queued", "running"]))
    .all();
  const now = Date.now();
  const stuck = jobs.filter((job) => isStuck(job, now));
  await Promise.all(stuck.map(recover));
  return stuck.length;
}

/** Recovers every stuck job, in every workspace (npm run sweep). Stale product reads are failed by failStaleReads. */
export async function sweepStuck(): Promise<number> {
  const jobs = await db.orm.public.Generation.where((g) => g.status.in(["queued", "running"])).all();
  const now = Date.now();
  const stuck = jobs.filter((job) => isStuck(job, now));
  await Promise.all(stuck.map(recover));
  return stuck.length;
}
