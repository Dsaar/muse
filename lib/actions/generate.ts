import { createHash } from "node:crypto";
import type { GenerationRequest } from "@/lib/cloudinary/generation";

/*
 * Generate: what one variation asks the provider for (AGENTS.md: Actions). The model,
 * the size and the prompt template live here, so changing any of them is one line.
 */

/** GPT Image 2.5, standard tier, edit capable (image_to_image takes only edit models). Plan 06. */
export const GENERATE_MODEL = "gpt-image-2.5-flare-edit";

/** Every prompt makes this many variations, until billing turns on Pro's 4. */
export const GENERATE_VARIATIONS = 2;

/** 4:5 is the preview's default format, and 1:1 is a crop of it. 1K keeps each image cheap. */
const ASPECT_RATIO = "4:5";
const RESOLUTION = "1K";

/** The user's words go last, so the instruction to keep the product intact always comes first. */
export function generatePrompt(userPrompt: string): string {
  return (
    "Create a polished product advertisement photo featuring the exact product from image [1]. " +
    "Keep the product identical: same shape, colors, materials, label and any text on it. " +
    `Scene and style: ${userPrompt.trim()}`
  );
}

/** A seed per job, from its id: stable for that job, different for each variation and retry. */
function seedFor(generationId: string): number {
  return createHash("sha256").update(generationId).digest().readUInt32BE(0) % 2_147_483_647;
}

export function generateRequest(input: { generationId: string; sourceAssetId: string; userPrompt: string }): GenerationRequest {
  return {
    generationId: input.generationId,
    sourceAssetId: input.sourceAssetId,
    prompt: generatePrompt(input.userPrompt),
    model: GENERATE_MODEL,
    seed: seedFor(input.generationId),
    aspectRatio: ASPECT_RATIO,
    resolution: RESOLUTION,
  };
}
