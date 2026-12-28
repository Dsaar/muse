import { z } from "zod";
import { findAs, resultPublicId, type CheckResult, type FindResult } from "./generation";
import { CloudinaryUnavailableError, deliveryGet, unixSeconds, uploadApiPost } from "./http";
import { signedEncodedUrl, type DeliverableImage } from "./urls";

/*
 * Generative effects (e_gen_background_replace, e_gen_remove) as jobs (plan 08).
 *
 * An effect runs when its delivery URL is first requested, and Cloudinary answers 423
 * until the derived image is ready. Identical delivery URLs are never counted twice, so
 * asking again is safe: the job GETs the same signed URL every 2 s until it is 200. Then
 * it saves that derived image as its own authenticated asset at generations/<id>, by
 * uploading from the URL. The derived image is cached, so the upload runs no AI.
 *
 * The derived URL has no f_ or q_: each would be another derived image and another AI
 * run. It's only fetched by the job and by Cloudinary's own upload, never by a browser.
 */

const EFFECT_GET_TIMEOUT_MS = 30_000;
const SAVE_TIMEOUT_MS = 60_000;
const RESULT_FOLDER = "generations";

/** The signed URL of one image with one effect. The same inputs always give the same URL. */
export function effectUrl(source: DeliverableImage, transformation: string): string {
  return signedEncodedUrl(source, transformation);
}

/**
 * Asks for the derived image. 200: ready. 423 or 420: still being made. Another 4xx:
 * Cloudinary refused it, and X-Cld-Error says why. A timeout, network error or 5xx is
 * "pending": the next tick asks again.
 */
export async function checkEffect(source: DeliverableImage, transformation: string): Promise<CheckResult> {
  let answer;
  try {
    answer = await deliveryGet(effectUrl(source, transformation), EFFECT_GET_TIMEOUT_MS);
  } catch (error) {
    if (error instanceof CloudinaryUnavailableError) return { kind: "pending" };
    throw error;
  }
  if (answer.status === 200) return { kind: "done" };
  if (answer.status === 423 || answer.status === 420 || answer.status >= 500) return { kind: "pending" };
  return { kind: "failed", message: (answer.error ?? `HTTP ${answer.status}`).slice(0, 500), refused: true };
}

const uploadAnswerSchema = z.object({ public_id: z.string(), type: z.string(), version: z.number() }).passthrough();

/**
 * Saves a ready effect as generations/<generationId>, authenticated. Safe to repeat: it
 * looks first, and the upload never overwrites. Answers { found: false } when Cloudinary
 * refuses the copy. Throws CloudinaryUnavailableError when the answer is lost, so the
 * job's next tick looks again before saving again.
 */
export async function saveEffect(generationId: string, source: DeliverableImage, transformation: string): Promise<FindResult> {
  const publicId = resultPublicId(generationId);
  const existing = await findAs("authenticated", publicId);
  if (existing.found) return existing;

  const answer = await uploadApiPost(
    "/image/upload",
    {
      asset_folder: RESULT_FOLDER,
      overwrite: "false",
      public_id: publicId,
      timestamp: unixSeconds(),
      type: "authenticated",
    },
    effectUrl(source, transformation),
    undefined,
    SAVE_TIMEOUT_MS,
  );
  if (answer.status >= 500) throw new CloudinaryUnavailableError(`Saving ${publicId} answered ${answer.status}.`);
  if (answer.status >= 400 || !uploadAnswerSchema.safeParse(answer.body).success) {
    console.error(`[effect ${generationId}] save refused`, answer.status, JSON.stringify(answer.body).slice(0, 300));
    return { found: false };
  }
  const saved = await findAs("authenticated", publicId);
  if (!saved.found) throw new CloudinaryUnavailableError(`Saved ${publicId}, but the Admin API can't see it yet.`);
  return saved;
}
