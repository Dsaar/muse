/**
 * Writing chats. Like every function in lib/data, each takes the caller's workspace and
 * scopes every row by it (invariant 1, plan 09).
 */
import { io } from "next/cache";
import type { VerifiedUpload } from "@/lib/cloudinary/uploads";
import { insertGenerateMessage } from "@/lib/jobs/queue";
import { db } from "@/prisma/db";
import { isUniqueViolation } from "./errors";
import { ensureActor, type Actor } from "./identity";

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

/**
 * Saves a new chat in the actor's open workspace with its product photo and its first
 * prompt's queued jobs, in one transaction, and returns the chat id and the jobs to run.
 * The photo must already be checked with Cloudinary (findUpload), outside any
 * transaction (invariant 5). The photo's userId is the uploader (plan 09).
 *
 * Idempotent through the photo: Asset.publicId is unique, so a second call for the same
 * upload (a double click, a retry, a crash after commit) rolls back on 23505 and returns
 * the chat that already holds it, with no new jobs. Null when that chat is in another
 * workspace (the user switched between the two presses). Nothing is charged yet (plan 06).
 */
export async function createChatWithUpload(
  actor: Actor,
  input: { upload: VerifiedUpload; title: string; originalFilename: string | null; prompt: string | null; idempotencyKey: string },
): Promise<{ chatId: string; generationIds: string[] } | null> {
  await io();
  const { userId, workspaceId } = actor;
  const { upload, title, originalFilename } = input;
  try {
    return await db.transaction(async (tx) => {
      // The thin User and Workspace rows arrive with the first write (AGENTS.md: Identity).
      await ensureActor(tx, actor);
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
      const { generationIds } = await insertGenerateMessage(tx, actor, {
        chatId: chat.id,
        sourceAssetId: photo.id,
        prompt: input.prompt,
        idempotencyKey: input.idempotencyKey,
      });
      return { chatId: chat.id, generationIds };
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const existing = await db.orm.public.Asset.where({ publicId: upload.publicId, userId }).first();
    if (!existing) throw error;
    if (existing.workspaceId !== workspaceId) return null;
    return { chatId: existing.chatId, generationIds: [] };
  }
}
