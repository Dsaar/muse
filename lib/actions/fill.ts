import { effectSeed } from "./effects";
import type { Size } from "./presentation";

/*
 * Make 16:9 (plan 10): Cloudinary's generative fill widens the 4:5 ad to 16:9 by painting
 * the sides. It runs once per image as an effect job (the plan 08 engine), and the result
 * is saved as its own asset, so every later 16:9 view and download transforms the saved
 * image and runs no AI. It fills the clean pixels: the headline overlay goes on top at
 * delivery, so a new headline never runs the fill again.
 *
 * The size is explicit (the source's height, and 16:9 of it), so the URL is the same on
 * every tick. The seed is per job, so a Retry paints new sides. npm run check:brief pins it.
 */
export const FILL_TEMPLATE = "fill-1";

/** The 16:9 frame around an image: its own height, and the width 16:9 needs. */
export function fillSize(source: Size): Size {
  return { width: Math.round((source.height * 16) / 9), height: source.height };
}

export function fillEffect(input: { generationId: string; source: Size }): { transformation: string; template: string } {
  const { width, height } = fillSize(input.source);
  return { transformation: `b_gen_fill:seed_${effectSeed(input.generationId)},c_pad,w_${width},h_${height}`, template: FILL_TEMPLATE };
}
