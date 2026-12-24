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
