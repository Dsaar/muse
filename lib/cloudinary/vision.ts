import { z } from "zod";
import { cloudinaryConfig } from "./config";
import { analysisApi, CloudinaryUnavailableError } from "./http";
import { signDeliveryPath } from "./sign";

/*
 * Cloudinary AI Vision (the Analyze API, Public Beta): one read of a product photo, right
 * after upload (plan 07). It asks what the product is, its category, colors and materials,
 * as JSON that must match a schema. The answer is checked twice: the wrapper, then the
 * facts, which are strict, short and limited to plain characters, because they end up
 * inside the creative brief and text in a photo must not become an instruction there.
 */

const READ_TIMEOUT_MS = 30_000;

/** Bump when the read prompt or the facts' shape changes. Stored on each ProductRead. */
export const READ_SCHEMA_VERSION = 1;

export const productCategories = [
  "beauty",
  "fragrance",
  "apparel",
  "footwear",
  "jewelry_accessories",
  "bags",
  "electronics",
  "home",
  "kitchen",
  "food",
  "beverage",
  "health",
  "sports_outdoors",
  "toys_baby",
  "pet",
  "tools_auto",
  "stationery_books",
  "other",
] as const;
export type ProductCategory = (typeof productCategories)[number];

/** Lower case, one space between words. */
const normalize = (value: string) => value.replace(/\s+/g, " ").trim().toLowerCase();

/** Words that would turn a description into an instruction to the image model. */
const instructionWords = /\b(ignore|instructions?|prompts?|headlines?|write|says?|text|captions?|brands?|logos?)\b/;

const productSchema = z
  .string()
  .transform(normalize)
  .pipe(
    z
      .string()
      .min(2)
      .max(60)
      .regex(/^[\p{L}\p{N} ,'&/.-]+$/u)
      .refine((value) => value.split(" ").length <= 8, "Too many words")
      .refine((value) => !instructionWords.test(value), "Reads like an instruction"),
  );

const wordSchema = z
  .string()
  .transform(normalize)
  .pipe(z.string().min(2).max(24).regex(/^[\p{L} -]+$/u));

export const productFactsSchema = z.strictObject({
  product: productSchema,
  category: z.enum(productCategories),
  colors: z.array(wordSchema).min(1).max(4),
  materials: z.array(wordSchema).max(3),
});
export type ProductFacts = z.infer<typeof productFactsSchema>;

export const READ_PROMPT =
  "Look at the product in this photo and describe only what you can see. Never name a brand, and never repeat a logo or any printed text. " +
  "Answer only with JSON that matches this schema.\n```json\n" +
  JSON.stringify({
    type: "object",
    additionalProperties: false,
    required: ["product", "category", "colors", "materials"],
    properties: {
      product: { type: "string", description: "What the product is in 2 to 6 plain words, no brand, e.g. amber glass serum bottle" },
      category: { type: "string", enum: productCategories },
      colors: { type: "array", minItems: 1, maxItems: 4, items: { type: "string" }, description: "The product's main colors as plain names, dominant first" },
      materials: { type: "array", minItems: 0, maxItems: 3, items: { type: "string" }, description: "What the product visibly is made of, e.g. glass, leather" },
    },
  }) +
  "\n```";

/** Turns the model's answer text into facts, or null. Strips a ```json fence if there is one. */
export function parseFacts(value: string): ProductFacts | null {
  const fenced = value.match(/```(?:json)?\s*([\s\S]*?)```/);
  const text = (fenced ? fenced[1] : value).trim();
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  const parsed = productFactsSchema.safeParse(json);
  return parsed.success ? parsed.data : null;
}

/**
 * A signed URL of the photo for Vision to fetch: capped at 1024 px (fewer image tokens),
 * as JPEG. No version and no extension, so it needs only the public id, which the caller
 * builds from the session.
 */
export function visionSourceUrl(publicId: string): string {
  const path = `c_limit,w_1024/f_jpg/q_auto/${publicId}`;
  return `https://res.cloudinary.com/${cloudinaryConfig().cloudName}/image/authenticated/s--${signDeliveryPath(path)}--/${path}`;
}

export type VisionSource = { uri: string } | { asset_id: string };

export type ReadResult =
  | { kind: "ready"; facts: ProductFacts; tokens: number | null }
  /** Cloudinary answered 4xx (bad source, no add-on). */
  | { kind: "refused"; message: string }
  /** It answered, but not with facts we can keep. */
  | { kind: "invalid"; message: string };

const wrapperSchema = z.object({
  data: z.object({ analysis: z.object({ responses: z.array(z.object({ value: z.string() })).min(1) }) }),
  limits: z
    .object({ addons_quota: z.array(z.object({ type: z.string(), used_by_request: z.number().optional() })).optional() })
    .passthrough()
    .optional(),
});

/** One read. Throws CloudinaryUnavailableError on a timeout, network error or 5xx. Never retried. */
export async function readProductFacts(source: VisionSource): Promise<ReadResult> {
  const answer = await analysisApi("/analyze/ai_vision_general", { source, prompts: [READ_PROMPT] }, READ_TIMEOUT_MS);
  if (answer.status >= 400) {
    return { kind: "refused", message: `HTTP ${answer.status}: ${JSON.stringify(answer.body).slice(0, 400)}` };
  }
  const wrapper = wrapperSchema.safeParse(answer.body);
  if (!wrapper.success) {
    if (answer.status !== 200) throw new CloudinaryUnavailableError(`Analyze answered ${answer.status} without an analysis.`);
    return { kind: "invalid", message: `Unexpected answer: ${JSON.stringify(answer.body).slice(0, 400)}` };
  }
  const value = wrapper.data.data.analysis.responses[0].value;
  const facts = parseFacts(value);
  if (!facts) return { kind: "invalid", message: `Facts didn't match the schema: ${value.slice(0, 400)}` };
  const tokens = wrapper.data.limits?.addons_quota?.find((q) => q.type === "ai_vision")?.used_by_request ?? null;
  return { kind: "ready", facts, tokens };
}
