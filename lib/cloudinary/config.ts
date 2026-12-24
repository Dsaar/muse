import { z } from "zod";

/*
 * The Cloudinary account, from .env. Read on first use, so a missing value fails the
 * request that needs it with a clear message instead of failing the build.
 * The secret never leaves the server: only NEXT_PUBLIC_ values reach the browser.
 */

const schema = z.object({
  CLOUDINARY_CLOUD_NAME: z.string().min(1),
  CLOUDINARY_API_KEY: z.string().min(1),
  CLOUDINARY_API_SECRET: z.string().min(1),
});

export type CloudinaryConfig = { cloudName: string; apiKey: string; apiSecret: string };

let cached: CloudinaryConfig | null = null;

export function cloudinaryConfig(): CloudinaryConfig {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const missing = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Cloudinary isn't configured: set ${missing} in .env.`);
  }
  const env = parsed.data;
  cached = { cloudName: env.CLOUDINARY_CLOUD_NAME, apiKey: env.CLOUDINARY_API_KEY, apiSecret: env.CLOUDINARY_API_SECRET };
  return cached;
}
