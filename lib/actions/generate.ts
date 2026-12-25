import { createHash } from "node:crypto";
import type { GenerationRequest } from "@/lib/cloudinary/generation";

export { GENERATE_VARIATIONS } from "@/lib/plans";

/*
 * Generate: what one variation asks the provider for (AGENTS.md: Actions). The model and
 * the size live here; the prompt is the creative brief (lib/actions/brief.ts, plan 07),
 * built and saved by the job before the start.
 */

/** GPT Image 2.5, standard tier, edit capable (image_to_image takes only edit models). Plan 06. */
export const GENERATE_MODEL = "gpt-image-2.5-flare-edit";

/** 4:5 is the preview's default format, and 1:1 is a crop of it. 1K keeps each image cheap. */
const ASPECT_RATIO = "4:5";
const RESOLUTION = "1K";

/** A seed per job, from its id: stable for that job, different for each variation and retry. */
export function seedFor(generationId: string): number {
  return createHash("sha256").update(generationId).digest().readUInt32BE(0) % 2_147_483_647;
}

/**
 * One image from one reference image, for Generate (the product photo) and Edit (the
 * selected version, plan 08). The prompt is sent exactly as given: the job has already
 * saved it on the Generation.
 */
export function generateRequest(input: { generationId: string; sourceAssetId: string; prompt: string }): GenerationRequest {
  return {
    generationId: input.generationId,
    sourceAssetId: input.sourceAssetId,
    prompt: input.prompt,
    model: GENERATE_MODEL,
    seed: seedFor(input.generationId),
    aspectRatio: ASPECT_RATIO,
    resolution: RESOLUTION,
  };
}
