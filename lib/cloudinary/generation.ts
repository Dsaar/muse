import { z } from "zod";
import { adminGet, CloudinaryUnavailableError, generateApi, unixSeconds, uploadApiPost } from "./http";
import { uploadFormats, type UploadFormat } from "./uploads";

/*
 * Cloudinary Image Generation, the only provider (AGENTS.md: Images). Jobs call start,
 * check and find, then makePrivate. Every result lives at generations/<generationId>
 * (invariant 8), so a job that lost its task id can still find what it paid for.
 *
 * Facts from the guide and the plan 06 probes:
 *   - A start answers 202 { data: { status: "pending", task_id } }, or 4xx { error: { code, message } }
 *     when it starts nothing (an unknown reference asset is 422 MG_00706).
 *   - An unknown model id is accepted with 202 and the task ends "failed": the model is only
 *     checked inside the task.
 *   - Results land as public `upload` images (the preset's type is ignored), so the job
 *     renames each one to `authenticated` before anything links to it.
 */

const RESULT_FOLDER = "generations";
export const RESULTS_PRESET = "admuse_results";

const START_TIMEOUT_MS = 20_000;
const CHECK_TIMEOUT_MS = 10_000;

export function resultPublicId(generationId: string): string {
  return `${RESULT_FOLDER}/${z.uuid().parse(generationId)}`;
}

export type GenerationRequest = {
  generationId: string;
  /** The product photo, by its Cloudinary asset_id (Asset.cloudinaryAssetId). */
  sourceAssetId: string;
  prompt: string;
  model: string;
  seed: number;
  aspectRatio: string;
  resolution: string;
};

export type StartResult =
  | { kind: "started"; taskId: string }
  /** Cloudinary answered 4xx: nothing started, nothing billed. */
  | { kind: "refused"; code: string; message: string };

const startedSchema = z.object({ data: z.object({ task_id: z.string().min(1) }) });
const errorSchema = z.object({ error: z.object({ code: z.string().optional(), message: z.string().optional() }) });

function refusal(status: number, body: unknown): { code: string; message: string } {
  const parsed = errorSchema.safeParse(body);
  const code = parsed.success ? (parsed.data.error.code ?? `HTTP_${status}`) : `HTTP_${status}`;
  const message = parsed.success ? (parsed.data.error.message ?? "") : "";
  return { code, message: `${code}: ${message}`.slice(0, 500) };
}

/**
 * Starts one image. Sent at most once per job: a timeout, network error or 5xx throws
 * CloudinaryUnavailableError, which means the start is unknown and must not be sent again.
 */
export async function startGeneration(request: GenerationRequest): Promise<StartResult> {
  const answer = await generateApi(
    "POST",
    "/image_to_image",
    {
      prompt: request.prompt,
      reference_images: [{ source_type: "managed_asset", asset_id: request.sourceAssetId }],
      model: { id: request.model },
      image_size: { aspect_ratio: request.aspectRatio, resolution: request.resolution },
      target: { target_type: "managed_asset", public_id: resultPublicId(request.generationId), upload_preset: RESULTS_PRESET },
      seed: request.seed,
      async: true,
    },
    START_TIMEOUT_MS,
  );
  if (answer.status >= 400) return { kind: "refused", ...refusal(answer.status, answer.body) };
  const started = startedSchema.safeParse(answer.body);
  // A 2xx without a task id: something may have started. Treat it as unknown.
  if (!started.success) throw new CloudinaryUnavailableError(`Start answered ${answer.status} without a task id.`);
  return { kind: "started", taskId: started.data.data.task_id };
}

export type CheckResult =
  | { kind: "pending" }
  /** refused: Cloudinary turned the request down (an effect's X-Cld-Error), rather than a task that ran and failed. */
  | { kind: "failed"; message: string; refused?: boolean }
  /** The key can't upload, so the image wasn't kept: a failure. */
  | { kind: "temporary" }
  | { kind: "done" };

const storageSchema = z.object({ storage_type: z.string().optional(), public_id: z.string().optional() }).passthrough();
const resultAssetSchema = z.object({ storage: storageSchema }).passthrough();
/** The guide nests the asset under data.result, either directly or as data.result.assets[0]. */
const taskSchema = z.object({
  data: z.object({
    status: z.string(),
    result: z
      .object({ assets: z.array(resultAssetSchema).optional(), storage: storageSchema.optional() })
      .passthrough()
      .nullable()
      .optional(),
  }),
});

/** Asks how a task is doing. Throws CloudinaryUnavailableError when Cloudinary can't answer. */
export async function checkGeneration(taskId: string): Promise<CheckResult> {
  const answer = await generateApi("GET", `/tasks/${encodeURIComponent(taskId)}`, undefined, CHECK_TIMEOUT_MS);
  if (answer.status >= 400) return { kind: "failed", message: refusal(answer.status, answer.body).message };
  const parsed = taskSchema.safeParse(answer.body);
  if (!parsed.success) throw new CloudinaryUnavailableError("Task answer didn't match the expected shape.");
  const { status, result } = parsed.data.data;

  if (status === "failed") return { kind: "failed", message: "The provider reported the task failed." };
  const storage = result?.assets?.[0]?.storage ?? result?.storage;
  if (!storage) return { kind: "pending" };
  if (storage.storage_type === "temporary") return { kind: "temporary" };
  return { kind: "done" };
}

/** A result image's facts, as the Admin API reports them. These become the Asset row. */
export type GeneratedImage = {
  publicId: string;
  cloudinaryAssetId: string;
  version: number;
  width: number;
  height: number;
  format: UploadFormat;
  bytes: number;
};

const resourceSchema = z.object({
  asset_id: z.string().min(1),
  public_id: z.string(),
  type: z.enum(["upload", "authenticated"]),
  format: z.string(),
  version: z.number().int().positive(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  bytes: z.number().int().positive(),
});

export type FindResult =
  | { found: false }
  | { found: true; type: "upload" | "authenticated"; image: GeneratedImage }
  /** There, but in a format we don't store. */
  | { found: true; type: "upload" | "authenticated"; image: null };

/** Looks for one image by delivery type and public id, with its facts when we can store it. */
export async function findAs(type: "upload" | "authenticated", publicId: string): Promise<FindResult> {
  const answer = await adminGet(`/resources/image/${type}/${publicId}`);
  if (answer.status === 404) return { found: false };
  if (answer.status !== 200) throw new CloudinaryUnavailableError(`Admin API answered ${answer.status} for ${type}/${publicId}.`);
  const resource = resourceSchema.parse(answer.body);
  const format = uploadFormats.find((f) => f === resource.format);
  if (resource.public_id !== publicId || !format) return { found: true, type, image: null };
  return {
    found: true,
    type,
    image: {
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

/** Looks for a job's result: private first (already renamed), then where generation puts it. */
export async function findResult(generationId: string): Promise<FindResult> {
  const publicId = resultPublicId(generationId);
  const done = await findAs("authenticated", publicId);
  return done.found ? done : findAs("upload", publicId);
}

/**
 * Moves a result from public `upload` to `authenticated` under the same public id, and
 * clears the public copy from the CDN. Safe to repeat: when the public copy is gone, it
 * reports what is already private. Answers { found: false } when there's no result at all.
 */
export async function makePrivate(generationId: string): Promise<FindResult> {
  const publicId = resultPublicId(generationId);
  const before = await findResult(generationId);
  if (!before.found || before.type === "authenticated") return before;

  const answer = await uploadApiPost("/image/rename", {
    from_public_id: publicId,
    invalidate: "true",
    overwrite: "false",
    timestamp: unixSeconds(),
    to_public_id: publicId,
    to_type: "authenticated",
    type: "upload",
  });
  if (answer.status >= 400 && answer.status !== 404) {
    throw new CloudinaryUnavailableError(`Rename answered ${answer.status}: ${JSON.stringify(answer.body).slice(0, 300)}`);
  }
  const after = await findAs("authenticated", publicId);
  if (!after.found) throw new CloudinaryUnavailableError(`Rename of ${publicId} left no authenticated image.`);
  return after;
}
