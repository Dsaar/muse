"use server";

/*
 * The profile page's server action (plan 13). A public endpoint: it starts with
 * requireUserId() (npm run check:auth proves it), because deleting an account is about the
 * person, whatever workspace is open. The steps and their order are in
 * lib/account/delete-account.ts.
 */
import { after } from "next/server";
import { z } from "zod";
import { requireUserId } from "@/lib/auth";
import { CONFIRM_WORD } from "@/lib/account/confirm";
import { deleteAccount as runDeletion, type DeleteAccountResult } from "@/lib/account/delete-account";

const deleteAccountInput = z.object({ confirm: z.literal(CONFIRM_WORD) });

export type DeleteAccountAnswer = DeleteAccountResult | { kind: "unconfirmed" };

/**
 * Deletes the signed in person's account: Personal images, then Personal rows, then the
 * Clerk user. Every step can run again, so whatever it answers, pressing again carries on.
 * On "deleted" the browser signs out.
 */
export async function deleteAccount(input: unknown): Promise<DeleteAccountAnswer> {
  const userId = await requireUserId();
  const parsed = deleteAccountInput.safeParse(input);
  if (!parsed.success) return { kind: "unconfirmed" };

  return runDeletion(userId, {
    background: (work) => after(() => work().catch((error) => console.error(`[delete account ${userId}] recovery failed`, error))),
  });
}
