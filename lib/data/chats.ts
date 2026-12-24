/**
 * Writing chats. Like every function in lib/data, each takes the caller's userId and
 * scopes every row by it (invariant 1).
 */
import { io } from "next/cache";
import type { VerifiedUpload } from "@/lib/cloudinary/uploads";
import { db } from "@/prisma/db";

const TITLE_MAX_LENGTH = 60;

/** Postgres's unique violation. Prisma 8 puts the SQL state on the error (plan 04). */
function isUniqueViolation(error: unknown): boolean {
  for (let e: unknown = error; e && typeof e === "object"; e = (e as { cause?: unknown }).cause) {
    if ((e as { sqlState?: unknown }).sqlState === "23505") return true;
  }
  return false;
}

/** A chat's first title: the prompt on one line, cut to 60 characters. */
export function titleFromPrompt(prompt: string): string {
  const line = prompt.replace(/\s+/g, " ").trim();
  return line.length > TITLE_MAX_LENGTH ? `${line.slice(0, TITLE_MAX_LENGTH - 1)}…` : line;
}

/**
 * Saves a new chat with its product photo, in one transaction, and returns the chat id.
 * The photo must already be checked with Cloudinary (findUpload), outside any transaction
 * (invariant 5).
 *
 * Idempotent through the photo: Asset.publicId is unique, so a second call for the same
 * upload (a double click, a retry, a crash after commit) rolls back on 23505 and returns
 * the chat that already holds it. Nothing is charged here.
 */
export async function createChatWithUpload(
  userId: string,
  input: { upload: VerifiedUpload; title: string; originalFilename: string | null },
): Promise<string> {
  await io();
  const { upload, title, originalFilename } = input;
  try {
    return await db.transaction(async (tx) => {
      // The thin User row arrives with the user's first write (AGENTS.md: Identity).
      await tx.execute(tx.raw.sql`INSERT INTO "User" ("id") VALUES (${userId}) ON CONFLICT ("id") DO NOTHING`.affectedCount().build());
      const chat = await tx.orm.public.Chat.create({ userId, title });
      await tx.orm.public.Asset.create({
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
      return chat.id;
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const existing = await db.orm.public.Asset.where({ publicId: upload.publicId, userId }).first();
    if (!existing) throw error;
    return existing.chatId;
  }
}
