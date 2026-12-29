import type { Format } from "@/lib/data/types";

/*
 * Headline, resize and download (plan 10): what each format, headline and download adds
 * to a signed delivery URL. All of it is derived per request from cheap stored data, the
 * stored size and Asset.headline, so nothing here ever makes a new Cloudinary asset
 * (invariant 7). Only the 16:9 fill is stored (lib/actions/fill.ts).
 *
 * A change to what these build is a new HEADLINE_STYLE, and npm run check:brief pins them.
 */
export const HEADLINE_STYLE = "headline-1";
export const HEADLINE_MAX_LENGTH = 80;

export type Size = { width: number; height: number };

/** What a format does to the image, and the frame that comes out. */
export type Frame = { crop: string; width: number; height: number };

/**
 * 4:5 is a smart crop (g_auto) to an exact 4:5 frame: the ads come back at 816 × 1024, a
 * hair off 4:5. 1:1 is the centered square, never g_auto, because the brief keeps the
 * drawn headline and the product inside it (plan 07). 16:9 is the stored fill, already
 * 16:9, so it's delivered as it is.
 */
export function formatFrame(format: Format, size: Size): Frame {
  const { width, height } = size;
  switch (format) {
    case "4:5": {
      const frame = width / height > 4 / 5 ? { width: Math.round((height * 4) / 5), height } : { width, height: Math.round((width * 5) / 4) };
      return { crop: `c_fill,g_auto,w_${frame.width},h_${frame.height}`, ...frame };
    }
    case "1:1": {
      const side = Math.min(width, height);
      return { crop: `c_crop,g_center,w_${side},h_${side}`, width: side, height: side };
    }
    case "16:9":
      return { crop: "", width, height };
  }
}

/** Punctuation Chakra Petch draws. With Latin letters, digits and spaces, it's all a headline may hold. */
const HEADLINE_PUNCTUATION = ".,!?'\"‘’“”-–—:;()&/%+#@$€£*…";
const headlineCharacters = new RegExp(`^[\\p{Script=Latin}0-9 ${HEADLINE_PUNCTUATION.replace(/[-\\\]^]/g, "\\$&")}]*$`, "u");

export type CleanedHeadline = { ok: true; headline: string | null } | { ok: false; error: string };

/**
 * The headline as it's stored: one line, spaces collapsed, 1 to 80 characters, or null to
 * clear it. Emoji and letters Chakra Petch has no glyph for are refused, because
 * Cloudinary can't draw them ("Failed rendering text").
 */
export function cleanHeadline(input: string | null): CleanedHeadline {
  const text = (input ?? "").normalize("NFC").replace(/\s+/g, " ").trim();
  if (!text) return { ok: true, headline: null };
  if (text.length > HEADLINE_MAX_LENGTH) return { ok: false, error: `Keep it under ${HEADLINE_MAX_LENGTH} characters.` };
  if (!headlineCharacters.test(text)) return { ok: false, error: "Use letters, numbers and punctuation." };
  return { ok: true, headline: text };
}

/**
 * Text inside l_text, double-encoded as Cloudinary's docs advise, so , / % and every
 * symbol survive both the URL and the transformation parser (%2C becomes %252C). The
 * characters encodeURIComponent leaves alone are encoded too, because ! ( ) and ' mean
 * something in other transformation syntax.
 */
export function encodeLayerText(text: string): string {
  return encodeURIComponent(text)
    .replace(/[!'()*~]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
    .replace(/%/g, "%25");
}

/**
 * The headline in the house style: white Chakra Petch 700, centered, with a soft dark
 * shadow, in the bottom band the brief keeps plain. Every size is a share of `unit`, the
 * ad's own width, so the headline has the same pixel size and offset in every format.
 * Longer headlines get a smaller size, so they fit the band in two lines at most.
 *
 * Cloudinary trims a text layer tight to its letters and clips the shadow to that box, so
 * a transparent border first gives the shadow room (seen in plan 10 step 2). The border
 * grows the layer, so it comes off the offset from the bottom.
 */
export function headlineLayer(headline: string, unit: number): string {
  const share = headline.length <= 24 ? 0.075 : headline.length <= 48 ? 0.06 : 0.048;
  const size = Math.round(unit * share);
  const wrap = Math.round(unit * 0.84);
  const offset = Math.round(unit * 0.055);
  const room = Math.max(8, Math.round(size * 0.4));
  const drop = Math.max(2, Math.round(size * 0.06));
  return [
    `co_white,c_fit,w_${wrap},l_text:Chakra%20Petch@google_${size}_700_center:${encodeLayerText(headline)}`,
    `bo_${room}px_solid_rgb:00000000`,
    `e_shadow:60,co_black,x_0,y_${drop}`,
    `fl_layer_apply,g_south,y_${Math.max(0, offset - room)}`,
  ].join("/");
}

/** The crop, then the headline, as one transformation. Empty for a 16:9 fill with no headline. */
export function presentation(format: Format, size: Size, headline: string | null, unit: number): { transformation: string; frame: Frame } {
  const frame = formatFrame(format, size);
  const parts = [frame.crop, headline ? headlineLayer(headline, unit) : ""].filter(Boolean);
  return { transformation: parts.join("/"), frame };
}

/** "Built for rain!" becomes "built-for-rain": lower case a-z, 0-9 and hyphens, accents folded, at most 40. */
export function slug(text: string): string {
  const cut = text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  return cut || "ad";
}

/**
 * The download's file name, without the extension (Cloudinary adds .jpg):
 * admuse-built-for-rain-variation-1-v2-4x5. fl_attachment allows only letters, digits,
 * _ - ! and spaces, and this uses letters, digits and hyphens.
 */
export function downloadName(input: { title: string; variation: number; version: number; format: Format }): string {
  return `admuse-${slug(input.title)}-variation-${input.variation}-v${input.version}-${input.format.replace(":", "x")}`;
}

/** The long edge of a download without hd_download (plan 12). Pro and Team get the stored size. */
export const STANDARD_DOWNLOAD_PX = 640;

/**
 * What a download adds after the presentation: without HD, a scale down to 640 px on the
 * long edge (c_limit never enlarges), then a JPG at quality 90, as an attachment with its name.
 */
export function downloadDelivery(name: string, hd = true): string {
  const scale = hd ? "" : `c_limit,w_${STANDARD_DOWNLOAD_PX},h_${STANDARD_DOWNLOAD_PX}/`;
  return `${scale}f_jpg/q_90/fl_attachment:${name}`;
}
