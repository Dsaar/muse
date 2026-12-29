/**
 * The only code that turns a stored asset into image URLs.
 *
 * Real assets are authenticated Cloudinary images, shown only through URLs the server
 * signed (lib/cloudinary/urls.ts): a full size capped at 1600 px wide, a 400 px square
 * thumbnail, and each format's preview and download with the headline (plan 10).
 * Callers only reach this inside reads scoped by the workspace.
 *
 * The dev seed's placeholders (public ids under dev-samples/) point at the local files
 * in public/studio-samples instead.
 */
import { downloadDelivery, presentation } from "@/lib/actions/presentation";
import { signedEncodedUrl, signedImageUrl } from "@/lib/cloudinary/urls";
import type { Format, ImageRef } from "./types";

type StoredImage = { publicId: string; version: number; format: "jpg" | "png" | "webp"; width: number; height: number };

const PREVIEW_MAX_WIDTH = 1600;
/** The preview of a format with its headline (plan 10). The panel is at most about 600 px wide. */
const VIEW_MAX_WIDTH = 1200;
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

/**
 * The image to show or download at one format (plan 10): the ad itself for 1:1 and 4:5,
 * its stored 16:9 fill for 16:9 (null until there is one), with the ad's headline drawn
 * by an overlay. `unit` is the ad's width, so the headline has the same pixel size in
 * every format.
 */
function formatSource(ad: StoredImage, fill: StoredImage | null, format: Format) {
  return format === "16:9" ? fill : ad;
}

/**
 * Each format's preview: cropped, with the headline, capped at 1200 px wide. Signed over
 * the decoded path, because the headline's Google font name carries %20 (plan 10 step 2).
 * Dev samples have no Cloudinary image, so they show the file and the browser's crop.
 */
export function formatViews(ad: StoredImage, fill: StoredImage | null, headline: string | null, alt: string): Record<Format, ImageRef | null> {
  const view = (format: Format): ImageRef | null => {
    const source = formatSource(ad, fill, format);
    if (!source) return null;
    const label = format === "16:9" ? `${alt}, 16:9` : alt;
    if (source.publicId.startsWith(devPrefix)) return devImages(source, label).full;

    const { transformation, frame } = presentation(format, source, headline, ad.width);
    const scale = Math.min(1, VIEW_MAX_WIDTH / frame.width);
    return {
      src: signedEncodedUrl(source, [transformation, `c_limit,w_${VIEW_MAX_WIDTH}`, DELIVERY_FORMAT].filter(Boolean).join("/")),
      width: Math.round(frame.width * scale),
      height: Math.round(frame.height * scale),
      alt: label,
    };
  };
  return { "1:1": view("1:1"), "4:5": view("4:5"), "16:9": view("16:9") };
}

/**
 * The download (plan 10): the stored size at one format, with the headline, as a JPG at
 * quality 90 that Cloudinary sends as an attachment called `<name>.jpg`. Null for 16:9
 * before the fill exists. Dev samples download their file, uncropped.
 */
export function downloadUrl(ad: StoredImage, fill: StoredImage | null, headline: string | null, format: Format, name: string, hd = true): string | null {
  const source = formatSource(ad, fill, format);
  if (!source) return null;
  if (source.publicId.startsWith(devPrefix)) return devImages(source, "").full.src;
  const { transformation } = presentation(format, source, headline, ad.width);
  return signedEncodedUrl(source, [transformation, downloadDelivery(name, hd)].filter(Boolean).join("/"));
}
