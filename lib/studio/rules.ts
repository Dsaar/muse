/** The input limits from AGENTS.md, shared by the browser and the server. */

export const PROMPT_MAX_LENGTH = 500;

export const productPhotoRule = {
  types: ["image/jpeg", "image/png", "image/webp"],
  typeNames: "JPG, PNG or WebP",
  maxBytes: 10 * 1024 * 1024,
};

export const productPhotoHint = "JPG, PNG or WebP, up to 10 MB";

/** The pills that act on a selected version (plan 08). Each makes one new image from it. */
export const editKinds = ["edit", "background", "remove"] as const;
export type EditKind = (typeof editKinds)[number];

/**
 * Each pill's prompt rule. Background and Remove put their words inside a Cloudinary URL
 * transformation, so they're shorter, and they need at least one letter or digit.
 */
export const editRules: Record<EditKind, { maxLength: number; required: boolean }> = {
  edit: { maxLength: PROMPT_MAX_LENGTH, required: true },
  background: { maxLength: 200, required: false },
  remove: { maxLength: 100, required: true },
};

/** True when the text has at least one letter or digit, in any script. */
export function hasWords(text: string): boolean {
  return /[\p{L}\p{N}]/u.test(text);
}
