/**
 * Deleting an account, step by step (plan 13). Personal images first, then Personal rows,
 * then Clerk last. Each step is safe to run again, so the only recovery a person needs is
 * pressing Delete again: it carries on from wherever the last press stopped.
 *
 *   0. Clerk: refuse if they're the only admin of any team (nothing touched yet)
 *   1. mark: nothing new can start, Personal chats are 404s          [transaction]
 *   2. wait: Personal jobs still running? recover them and stop
 *   3. purge each Personal chat: images, then rows             [network, transaction]
 *   4. destroy uploads no chat holds                                      [network]
 *   5. delete the Personal rows; the User row stays as a tombstone    [transaction]
 *   6. Clerk: the only admin check again (a role may have changed)
 *   7. Clerk: delete the user                                             [network]
 *
 * Team chats they wrote are never touched: they stay with their teams.
 */
import { deleteClerkUser, soleAdminTeams } from "@/lib/clerk/account";
import { deletePersonalRows, jobsInFlight, markAccountClosing, purgePersonalImages } from "@/lib/data/deletion";
import { resumeStuckIn } from "@/lib/jobs/recover";

/** The word the person types to confirm, so a stray click can't delete an account. */
export const CONFIRM_WORD = "DELETE";

export type DeleteAccountResult =
  | { kind: "deleted" }
  /** The only admin of these teams. Before step 1 nothing was touched; after, the Personal data is already gone. */
  | { kind: "sole_admin"; teams: string[]; dataDeleted: boolean }
  /** Clerk couldn't say who admins their teams, so nothing went ahead (or, after step 5, Clerk wasn't called). */
  | { kind: "check_failed"; dataDeleted: boolean }
  /** Personal jobs are still running. Recovery was started; press again in a few minutes. */
  | { kind: "finishing" }
  /** Cloudinary didn't confirm every destroy. Nothing after that step ran. */
  | { kind: "images_failed" }
  /** Everything of ours is gone, but Clerk didn't delete the user. */
  | { kind: "clerk_failed" };

/** For the check script: stop after this step, as if the server died there. */
export type Step = "mark" | "images" | "rows";

/**
 * Runs the steps. `background` runs work after the response (after() in a server action),
 * here only recovery for stuck Personal jobs.
 */
export async function deleteAccount(
  userId: string,
  options: { background?: (work: () => Promise<unknown>) => void; stopAfter?: Step } = {},
): Promise<DeleteAccountResult> {
  const background = options.background ?? ((work) => void work());

  const before = await soleAdminTeams(userId);
  if (!before.ok) return { kind: "check_failed", dataDeleted: false };
  if (before.teams.length > 0) return { kind: "sole_admin", teams: before.teams, dataDeleted: false };

  await markAccountClosing(userId);
  if (options.stopAfter === "mark") throw new Error("stopped after mark");

  if ((await jobsInFlight(userId)) > 0) {
    background(() => resumeStuckIn(userId));
    return { kind: "finishing" };
  }

  try {
    if ((await purgePersonalImages(userId)).kind === "finishing") {
      background(() => resumeStuckIn(userId));
      return { kind: "finishing" };
    }
  } catch (error) {
    // A destroy Cloudinary didn't confirm, Cloudinary not answering, or an upload list it
    // answered oddly: every one of them is safe to try again from the top.
    console.error(`[delete account ${userId}] images`, error);
    return { kind: "images_failed" };
  }
  if (options.stopAfter === "images") throw new Error("stopped after images");

  await deletePersonalRows(userId);
  if (options.stopAfter === "rows") throw new Error("stopped after rows");

  const after = await soleAdminTeams(userId);
  if (!after.ok) return { kind: "check_failed", dataDeleted: true };
  if (after.teams.length > 0) return { kind: "sole_admin", teams: after.teams, dataDeleted: true };

  return (await deleteClerkUser(userId)) ? { kind: "deleted" } : { kind: "clerk_failed" };
}
