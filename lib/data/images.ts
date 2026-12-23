/**
 * The only code that turns a stored asset into image URLs.
 *
 * Until the uploads plan wires up Cloudinary, the only assets are the dev seed's
 * placeholders: public ids under dev-samples/ that point at the local files in
 * public/studio-samples. The uploads plan replaces this body with signed
 * Cloudinary URLs (full size and a thumbnail crop) and keeps the signature.
 */
import type { ImageRef } from "./types";

type StoredImage = { publicId: string; format: "jpg" | "png" | "webp"; width: number; height: number };

const devPrefix = "dev-samples/";

/** Dev samples whose design crop for tiles is a separate, smaller file. */
const devThumbs: Record<string, { file: string; width: number; height: number }> = {
  "perfume-1-full": { file: "perfume-1.jpg", width: 134, height: 138 },
};

export function assetImages(asset: StoredImage, alt: string): { full: ImageRef; thumb: ImageRef } {
  if (!asset.publicId.startsWith(devPrefix)) {
    throw new Error(`No URL for ${asset.publicId}: Cloudinary isn't wired up yet.`);
  }
  const stem = asset.publicId.slice(asset.publicId.lastIndexOf("/") + 1);
  const full = { src: `/studio-samples/${stem}.${asset.format}`, width: asset.width, height: asset.height, alt };
  const crop = devThumbs[stem];
  const thumb = crop ? { src: `/studio-samples/${crop.file}`, width: crop.width, height: crop.height, alt } : full;
  return { full, thumb };
}
