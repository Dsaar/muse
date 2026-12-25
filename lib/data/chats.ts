/**
 * Writing chats. Like every function in lib/data, each takes the caller's userId and
 * scopes every row by it (invariant 1).
 */
import { io } from "next/cache";
import type { VerifiedUpload } from "@/lib/cloudinary/uploads";
import { insertGenerateMessage } from "@/lib/jobs/queue";
import { db } from "@/prisma/db";
import { isUniqueViolation } from "./errors";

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
 * Saves a new chat with its product photo and its first prompt's queued jobs, in one
 * transaction, and returns the chat id and the jobs to run. The photo must already be
 * checked with Cloudinary (findUpload), outside any transaction (invariant 5).
 *
 * Idempotent through the photo: Asset.publicId is unique, so a second call for the same
 * upload (a double click, a retry, a crash after commit) rolls back on 23505 and returns
 * the chat that already holds it, with no new jobs. Nothing is charged yet (plan 06).
 */
export async function createChatWithUpload(
  userId: string,
  input: { upload: VerifiedUpload; title: string; originalFilename: string | null; prompt: string | null; idempotencyKey: string },
): Promise<{ chatId: string; generationIds: string[] }> {
  await io();
  const { upload, title, originalFilename } = input;
  try {
    return await db.transaction(async (tx) => {
      // The thin User row arrives with the user's first write (AGENTS.md: Identity).
      await tx.execute(tx.raw.sql`INSERT INTO "User" ("id") VALUES (${userId}) ON CONFLICT ("id") DO NOTHING`.affectedCount().build());
      const chat = await tx.orm.public.Chat.create({ userId, title });
      const photo = await tx.orm.public.Asset.create({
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
      const { generationIds } = await insertGenerateMessage(tx, userId, {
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
    return { chatId: existing.chatId, generationIds: [] };
  }
}
