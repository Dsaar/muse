"use server";

/*
 * The studio's server actions. Each is a public endpoint: it starts with
 * requireUserId(), then validates its input, then scopes by userId
 * (npm run check:auth proves the first line).
 */
import { requireUserId } from "@/lib/auth";
import { signUpload, type UploadTicket } from "@/lib/cloudinary/uploads";

/**
 * Signed fields for posting one product photo straight to Cloudinary, into the caller's
 * folder (uploads/<userId>/<uploadId>). The server picks the place; the browser can't
 * change it without breaking the signature. Takes no input.
 */
export async function startUpload(): Promise<UploadTicket> {
  const userId = await requireUserId();
  return signUpload(userId);
}
