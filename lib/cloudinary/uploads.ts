import { randomUUID } from "node:crypto";
import { z } from "zod";
import { productPhotoRule } from "@/lib/studio/rules";
import { cloudinaryConfig } from "./config";
import { adminGet, unixSeconds, uploadApiPost } from "./http";
import { signParams } from "./sign";

/*
 * Product photo uploads. The server names the place (uploads/<userId>/<uploadId>) and
 * signs every parameter; the browser only carries the bytes there. At Generate the
 * server rebuilds the same path from the session and asks Cloudinary what is really
 * there, so the browser never names a path and never vouches for a file.
 */

const UPLOAD_ROOT = "uploads";

/** The formats we store, as Cloudinary names them. JPEG files are reported as "jpg". */
export const uploadFormats = ["jpg", "png", "webp"] as const;
export type UploadFormat = (typeof uploadFormats)[number];

/** Clerk ids are letters, digits and underscores, which keeps them safe inside a public id. */
const userIdSchema = z.string().regex(/^[A-Za-z0-9_]+$/);

export function uploadFolder(userId: string): string {
  return `${UPLOAD_ROOT}/${userIdSchema.parse(userId)}`;
}

export function uploadPublicId(userId: string, uploadId: string): string {
  return `${uploadFolder(userId)}/${z.uuid().parse(uploadId)}`;
}

/** What the browser needs to post one file: where, the signed fields, and the id to send back at Generate. */
export type UploadTicket = { uploadUrl: string; fields: Record<string, string>; uploadId: string };

/**
 * Signed fields for one upload into the user's folder. Every field is signed, so changing
 * the path, the type or the formats breaks the signature. overwrite=false means a replayed
 * ticket can't replace the photo. Cloudinary accepts the signature for one hour.
 */
export function signUpload(userId: string, uploadId: string = randomUUID(), now: number = Date.now()): UploadTicket {
  const { cloudName, apiKey } = cloudinaryConfig();
  const params = {
    allowed_formats: uploadFormats.join(","),
    asset_folder: uploadFolder(userId),
    overwrite: "false",
    public_id: uploadPublicId(userId, uploadId),
    timestamp: unixSeconds(now),
    type: "authenticated",
  };
  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    fields: { ...params, api_key: apiKey, signature: signParams(params) },
    uploadId,
  };
}

/** The facts about an uploaded photo, as Cloudinary reports them. These become the Asset row. */
export type VerifiedUpload = {
  publicId: string;
  cloudinaryAssetId: string;
  version: number;
  width: number;
  height: number;
  format: UploadFormat;
  bytes: number;
};

export type FindUploadResult =
  | { found: true; upload: VerifiedUpload }
  /** Missing, or someone else's: the path is built from the caller's id, so both look the same. */
  | { found: false; reason: "not_found" }
  /** There, but not a photo we accept. */
  | { found: false; reason: "invalid" };

const resourceSchema = z.object({
  asset_id: z.string().min(1),
  public_id: z.string(),
  resource_type: z.literal("image"),
  type: z.literal("authenticated"),
  format: z.string(),
  version: z.number().int().positive(),
  width: z.number().int(),
  height: z.number().int(),
  bytes: z.number().int(),
});

/**
 * Asks Cloudinary's Admin API about the photo at uploads/<userId>/<uploadId>.
 * Throws CloudinaryUnavailableError when Cloudinary can't answer (after one retry).
 */
export async function findUpload(userId: string, uploadId: string): Promise<FindUploadResult> {
  const publicId = uploadPublicId(userId, uploadId);
  const answer = await adminGet(`/resources/image/authenticated/${publicId}`);
  if (answer.status === 404) return { found: false, reason: "not_found" };
  if (answer.status !== 200) throw new Error(`Cloudinary Admin API answered ${answer.status} for ${publicId}.`);

  const parsed = resourceSchema.safeParse(answer.body);
  if (!parsed.success) return { found: false, reason: "invalid" };
  const resource = parsed.data;
  const format = uploadFormats.find((f) => f === resource.format);
  const valid =
    resource.public_id === publicId &&
    format !== undefined &&
    resource.width > 0 &&
    resource.height > 0 &&
    resource.bytes > 0 &&
    resource.bytes <= productPhotoRule.maxBytes;
  if (!valid || !format) return { found: false, reason: "invalid" };

  return {
    found: true,
    upload: {
      publicId,
      cloudinaryAssetId: resource.asset_id,
      version: resource.version,
      width: resource.width,
      height: resource.height,
      format,
      bytes: resource.bytes,
    },
  };
}

/** Deletes one image and clears it from the CDN. Safe to repeat: a second call answers "not found". */
export async function destroyImage(publicId: string, type: "authenticated" | "upload"): Promise<string> {
  const answer = await uploadApiPost("/image/destroy", { invalidate: "true", public_id: publicId, timestamp: unixSeconds(), type });
  const result = (answer.body as { result?: unknown } | null)?.result;
  return typeof result === "string" ? result : `HTTP ${answer.status}`;
}

/** One page of the Admin API's resource list: only the ids are read (invariant 9). */
const resourceListSchema = z.object({
  resources: z.array(z.object({ public_id: z.string() })),
  next_cursor: z.string().optional(),
});

/** At most this many pages of 500 (10,000 photos), so a bad cursor can't loop forever. */
const MAX_LIST_PAGES = 20;

/**
 * Every photo in the user's upload folder (uploads/<userId>/), including ones that never
 * became a chat (plan 13, account deletion). Admin API GETs: one per 500 photos, each
 * with a timeout and one retry (lib/cloudinary/http.ts). Throws when Cloudinary can't
 * answer or answers something else, so the caller stops and can try again.
 */
export async function listUploads(userId: string): Promise<string[]> {
  const prefix = `${uploadFolder(userId)}/`;
  const ids: string[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_LIST_PAGES; page++) {
    const query = new URLSearchParams({ prefix, max_results: "500" });
    if (cursor) query.set("next_cursor", cursor);
    const answer = await adminGet(`/resources/image/authenticated?${query}`);
    if (answer.status !== 200) throw new Error(`Cloudinary listed uploads with HTTP ${answer.status}.`);
    const parsed = resourceListSchema.parse(answer.body);
    // The prefix also matches uploads/<userId>_other/…, so keep only this exact folder.
    ids.push(...parsed.resources.map((r) => r.public_id).filter((id) => id.startsWith(prefix)));
    cursor = parsed.next_cursor;
    if (!cursor) return ids;
  }
  throw new Error(`More than ${MAX_LIST_PAGES} pages of uploads for ${userId}.`);
}
