import { hasWords } from "@/lib/studio/rules";
import { seedFor } from "./generate";

/*
 * Background and Remove (plan 08): Cloudinary's generative effects, as the exact
 * transformation each job requests. The job saves this string on its Generation before
 * the first request, so what was sent is never a guess.
 *
 * Cloudinary doesn't document how to escape , ; : / ( ) inside an effect's prompt, and
 * ; : ( ) are its own delimiters. So the words keep letters, digits, spaces, apostrophes
 * and hyphens, anything else becomes a space, and the result is percent-encoded
 * (check:effects proved signed URLs carry encoded text). The user's own words stay on the
 * Message as they typed them. A change to what these build is a new template version, and
 * npm run check:brief pins both.
 */
export const BACKGROUND_TEMPLATE = "background-1";
export const REMOVE_TEMPLATE = "remove-1";

/** The words as they go into a transformation, or null when nothing usable is left. */
export function cleanEffectText(text: string | null): string | null {
  if (!text) return null;
  const kept = text
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}\p{M} '-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!hasWords(kept)) return null;
  return encodeURIComponent(kept).replace(/'/g, "%27");
}

/** Seeds stay small and positive. A Retry is a new job, so it gets a new seed and a new background (or new 16:9 sides). */
export function effectSeed(generationId: string): number {
  return (seedFor(generationId) % 999_999) + 1;
}

/** e_gen_background_replace: the product (the foreground) stays, the rest is painted anew. Words are optional. */
export function backgroundEffect(input: { prompt: string | null; generationId: string }): { transformation: string; template: string } {
  const words = cleanEffectText(input.prompt);
  const seed = `seed_${effectSeed(input.generationId)}`;
  const transformation = words ? `e_gen_background_replace:prompt_${words};${seed}` : `e_gen_background_replace:${seed}`;
  return { transformation, template: BACKGROUND_TEMPLATE };
}

/** e_gen_remove, with the object's shadow too: a leftover shadow looks wrong in an ad. */
export function removeEffect(input: { prompt: string | null }): { transformation: string; template: string } {
  const words = cleanEffectText(input.prompt);
  if (!words) throw new Error("Remove needs words that say what to remove.");
  return { transformation: `e_gen_remove:prompt_${words};remove-shadow_true`, template: REMOVE_TEMPLATE };
}
