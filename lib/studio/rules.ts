/** The input limits from AGENTS.md, shared by the browser and the server. */

export const PROMPT_MAX_LENGTH = 500;

export const productPhotoRule = {
  types: ["image/jpeg", "image/png", "image/webp"],
  typeNames: "JPG, PNG or WebP",
  maxBytes: 10 * 1024 * 1024,
};

export const productPhotoHint = "JPG, PNG or WebP, up to 10 MB";
