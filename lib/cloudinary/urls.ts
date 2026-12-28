import { cloudinaryConfig } from "./config";
import { signDeliveryPath } from "./sign";

/*
 * Delivery URLs for authenticated images. Without its signature, or with any change
 * to the transformation, Cloudinary answers 401, so the browser only ever sees URLs
 * the server made. They don't expire, so they're only made inside reads scoped by userId.
 */

export type DeliverableImage = { publicId: string; version: number; format: string };

/** A signed URL for one image with one transformation, like "c_limit,w_1600/f_auto/q_auto". */
export function signedImageUrl(image: DeliverableImage, transformation: string): string {
  const path = `${transformation ? `${transformation}/` : ""}v${image.version}/${image.publicId}.${image.format}`;
  const { cloudName } = cloudinaryConfig();
  return `https://res.cloudinary.com/${cloudName}/image/authenticated/s--${signDeliveryPath(path)}--/${path}`;
}

/**
 * A signed URL for a transformation that carries percent-encoded text: an effect prompt
 * like "e_gen_remove:prompt_the%20shadow" (plan 08), or a headline layer in a Google font
 * like "l_text:Chakra%20Petch@google_61_700_center:Built%2520for%2520rain" (plan 10).
 * Cloudinary checks these signatures over the path decoded once, so the signature covers
 * "prompt_the shadow" while the URL carries "%20". Signed as sent, both answer 401
 * "Unauthenticated access". Plain l_text in a built-in font verifies either way, so
 * decoded is the one rule (check:effects proves each case).
 */
export function signedEncodedUrl(image: DeliverableImage, transformation: string): string {
  const path = `${transformation}/v${image.version}/${image.publicId}.${image.format}`;
  const { cloudName } = cloudinaryConfig();
  return `https://res.cloudinary.com/${cloudName}/image/authenticated/s--${signDeliveryPath(decodeURIComponent(path))}--/${path}`;
}
