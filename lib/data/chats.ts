/**
 * Writing chats. Like every function in lib/data, each takes the caller's workspace and
 * scopes every row by it (invariant 1, plan 09).
 */
import { io } from "next/cache";
import type { VerifiedUpload } from "@/lib/cloudinary/uploads";
import { insertGenerateMessage, type Payer } from "@/lib/jobs/queue";
import { DEFAULT_VARIATIONS } from "@/lib/plans";
import { db } from "@/prisma/db";
import { isUniqueViolation } from "./errors";
import { ensureActor } from "./identity";

const TITLE_MAX_LENGTH = 60;

/** A chat's first title: the prompt on one line, cut to 60 characters. */
export function titleFromPrompt(prompt: string): string {
  const line = prompt.replace(/\s+/g, " ").trim();
  return line.length > TITLE_MAX_LENGTH ? `${line.slice(0, TITLE_MAX_LENGTH - 1)}…` : line;
}

const UNTITLED = "Untitled ad";

/** The prompt's title, else the read's product name ("Amber glass serum bottle"), else "Untitled ad". */
export function chatTitle(prompt: string | null, facts: { product: string } | null): string {
  if (prompt) return titleFromPrompt(prompt);
  if (!facts) return UNTITLED;
  return titleFromPrompt(facts.product.charAt(0).toUpperCase() + facts.product.slice(1));
}

export type CreateChatResult =
  | { kind: "created"; chatId: string; generationIds: string[] }
  /** The same photo already opened a chat in another workspace (the user switched between two presses). */
  | { kind: "elsewhere" }
  /** Not enough generations left for the first prompt. No chat was made. */
  | { kind: "no_credits"; left: number };

/**
 * Saves a new chat in the payer's open workspace with its product photo and its first
 * prompt's queued jobs, in one transaction, and returns the chat id and the jobs to run.
 * The photo must already be checked with Cloudinary (findUpload), outside any
 * transaction (invariant 5). The photo's userId is the uploader (plan 09).
 *
 * The first prompt is charged before anything is inserted (plan 12): when it doesn't fit,
 * the transaction rolls back and no chat is made.
 *
 * Idempotent through the photo: Asset.publicId is unique, so a second call for the same
 * upload (a double click, a retry, a crash after commit) rolls back on 23505, charge
 * included, and returns the chat that already holds it, with no new jobs.
 */
export async function createChatWithUpload(
  payer: Payer,
  input: { upload: VerifiedUpload; title: string; originalFilename: string | null; prompt: string | null; variations?: number; idempotencyKey: string },
): Promise<CreateChatResult> {
  await io();
  const { userId, workspaceId } = payer;
  const { upload, title, originalFilename } = input;
  try {
    return await db.transaction(async (tx): Promise<CreateChatResult> => {
      // The thin User and Workspace rows arrive with the first write (AGENTS.md: Identity).
      await ensureActor(tx, payer);
      const chat = await tx.orm.public.Chat.create({ workspaceId, userId, title });
      const photo = await tx.orm.public.Asset.create({
        workspaceId,
        userId,
        chatId: chat.id,
        kind: "upload",
        publicId: upload.publicId,
        cloudinaryAssetId: upload.cloudinaryAssetId,
        version: upload.version,
        width: upload.width,
        height: upload.height,
        format: upload.format,
        bytes: upload.bytes,
        originalFilename,
      });
      const queued = await insertGenerateMessage(tx, payer, {
        chatId: chat.id,
        sourceAssetId: photo.id,
        prompt: input.prompt,
        variations: input.variations ?? DEFAULT_VARIATIONS,
        idempotencyKey: input.idempotencyKey,
      });
      // Throwing rolls the chat and the photo back; the charge didn't happen.
      if (queued.kind === "no_credits") throw new NoCreditsForChat(queued.left);
      return { kind: "created", chatId: chat.id, generationIds: queued.generationIds };
    });
  } catch (error) {
    if (error instanceof NoCreditsForChat) return { kind: "no_credits", left: error.left };
    if (!isUniqueViolation(error)) throw error;
    const existing = await db.orm.public.Asset.where({ publicId: upload.publicId, userId }).first();
    if (!existing) throw error;
    if (existing.workspaceId !== workspaceId) return { kind: "elsewhere" };
    return { kind: "created", chatId: existing.chatId, generationIds: [] };
  }
}

/** Unwinds the new chat's transaction when its first prompt doesn't fit. */
class NoCreditsForChat extends Error {
  constructor(readonly left: number) {
    super(`Not enough generations left (${left}).`);
  }
}
