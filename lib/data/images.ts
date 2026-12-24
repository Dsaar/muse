/**
 * The only code that turns a stored asset into image URLs.
 *
 * Real assets are authenticated Cloudinary images, shown only through URLs the server
 * signed (lib/cloudinary/urls.ts): a full size capped at 1600 px wide and a 400 px square
 * thumbnail. Callers only reach this inside reads scoped by userId.
 *
 * The dev seed's placeholders (public ids under dev-samples/) point at the local files
 * in public/studio-samples instead.
 */
import { signedImageUrl } from "@/lib/cloudinary/urls";
import type { ImageRef } from "./types";

type StoredImage = { publicId: string; version: number; format: "jpg" | "png" | "webp"; width: number; height: number };

const PREVIEW_MAX_WIDTH = 1600;
const THUMB_SIZE = 400;

/**
 * WebP, named outright. Signed f_auto URLs of authenticated images answer 401 when the
 * browser's Accept lists image/jxl (Chrome and Safari both do), so f_auto can't be used
 * here (found in plan 05; npm run check:uploads keeps proving it). Every current browser
 * shows WebP, and it keeps PNG transparency.
 */
const DELIVERY_FORMAT = "f_webp/q_auto";

const devPrefix = "dev-samples/";

/** Dev samples whose design crop for tiles is a separate, smaller file. */
const devThumbs: Record<string, { file: string; width: number; height: number }> = {
  "perfume-1-full": { file: "perfume-1.jpg", width: 134, height: 138 },
};

function devImages(asset: StoredImage, alt: string): { full: ImageRef; thumb: ImageRef } {
  const stem = asset.publicId.slice(asset.publicId.lastIndexOf("/") + 1);
  const full = { src: `/studio-samples/${stem}.${asset.format}`, width: asset.width, height: asset.height, alt };
  const crop = devThumbs[stem];
  const thumb = crop ? { src: `/studio-samples/${crop.file}`, width: crop.width, height: crop.height, alt } : full;
  return { full, thumb };
}

export function assetImages(asset: StoredImage, alt: string): { full: ImageRef; thumb: ImageRef } {
  if (asset.publicId.startsWith(devPrefix)) return devImages(asset, alt);

  // c_limit never upscales, so a small photo keeps its own size.
  const scale = Math.min(1, PREVIEW_MAX_WIDTH / asset.width);
  const full = {
    src: signedImageUrl(asset, `c_limit,w_${PREVIEW_MAX_WIDTH}/${DELIVERY_FORMAT}`),
    width: Math.round(asset.width * scale),
    height: Math.round(asset.height * scale),
    alt,
  };
  const thumb = {
    src: signedImageUrl(asset, `c_fill,g_auto,h_${THUMB_SIZE},w_${THUMB_SIZE}/${DELIVERY_FORMAT}`),
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    alt,
  };
  return { full, thumb };
}
