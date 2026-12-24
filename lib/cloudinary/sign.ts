import { createHash } from "node:crypto";
import { cloudinaryConfig } from "./config";

/*
 * Cloudinary's two signatures, with SHA-256 (Cloudinary accepts SHA-1 and SHA-256;
 * plan 05 step 1 proved SHA-256 for both). npm run check:uploads proves them against
 * the real account on every run.
 */

function sha256(text: string) {
  return createHash("sha256").update(text).digest();
}

/**
 * The signature for an Upload API call: every field except file, api_key, cloud name
 * and resource type, sorted by name, joined as name=value with &, then the secret.
 */
export function signParams(params: Record<string, string>): string {
  const toSign = Object.keys(params)
    .sort()
    .map((name) => `${name}=${params[name]}`)
    .join("&");
  return sha256(toSign + cloudinaryConfig().apiSecret).toString("hex");
}

/**
 * The s--XXXXXXXX-- part of a delivery URL: the first 8 characters of the URL-safe
 * base64 digest of everything after it (transformation, version, public id and
 * extension), then the secret. It covers the transformation, so changing one breaks it.
 */
export function signDeliveryPath(path: string): string {
  return sha256(path + cloudinaryConfig().apiSecret).toString("base64url").slice(0, 8);
}
