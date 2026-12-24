"use server";

/*
 * The studio's server actions. Each is a public endpoint: it starts with
 * requireUserId(), then validates its input, then scopes by userId
 * (npm run check:auth proves the first line).
 */
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUserId } from "@/lib/auth";
import { CloudinaryUnavailableError } from "@/lib/cloudinary/http";
import { findUpload, signUpload, type UploadTicket } from "@/lib/cloudinary/uploads";
import { createChatWithUpload, titleFromPrompt } from "@/lib/data/chats";
import { PROMPT_MAX_LENGTH } from "@/lib/studio/rules";

/**
 * Signed fields for posting one product photo straight to Cloudinary, into the caller's
 * folder (uploads/<userId>/<uploadId>). The server picks the place; the browser can't
 * change it without breaking the signature. Takes no input.
 */
export async function startUpload(): Promise<UploadTicket> {
  const userId = await requireUserId();
  return signUpload(userId);
}

const createChatInput = z.object({
  uploadId: z.uuid(),
  prompt: z.string().trim().min(1).max(PROMPT_MAX_LENGTH),
  // Only a label to tell products apart; the pixels' facts come from Cloudinary.
  filename: z
    .string()
    .transform((name) => name.trim().slice(0, 255))
    .nullable(),
});

/** Why Generate didn't open a chat. startOver means the photo must be uploaded again. */
export type CreateChatProblem = { error: string; startOver: boolean };

/**
 * Generate, for now: check with Cloudinary that the uploaded photo is really this user's
 * image, then save the chat with it and open it. Nothing is generated or charged yet (plan 05).
 */
export async function createChat(input: unknown): Promise<CreateChatProblem> {
  const userId = await requireUserId();
  const parsed = createChatInput.safeParse(input);
  if (!parsed.success) return { error: "Add a photo and a prompt of up to 500 characters.", startOver: false };
  const { uploadId, prompt, filename } = parsed.data;

  // The path is rebuilt from the session, so someone else's uploadId points at nothing.
  let found;
  try {
    found = await findUpload(userId, uploadId);
  } catch (error) {
    if (!(error instanceof CloudinaryUnavailableError)) console.error("createChat: Cloudinary check failed", error);
    return { error: "Couldn't check your photo. Try again.", startOver: false };
  }
  if (!found.found) {
    return found.reason === "not_found"
      ? { error: "Couldn't find that photo. Upload it again.", startOver: true }
      : { error: "That photo can't be used. Upload a JPG, PNG or WebP up to 10 MB.", startOver: true };
  }

  const chatId = await createChatWithUpload(userId, {
    upload: found.upload,
    title: titleFromPrompt(prompt),
    originalFilename: filename || null,
  });

  // Refresh first, so the sidebar and the usage pill read again (AGENTS.md gotcha).
  refresh();
  redirect(`/studio/${chatId}`);
}
