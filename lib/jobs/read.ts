/**
 * Running one product read (plan 07): the row first, then AI Vision, then a compare and
 * set (invariant 5). Runs in after(), so it never throws: a read is optional, and any
 * trouble just leaves the ad to generate without it.
 */
import { CloudinaryUnavailableError } from "@/lib/cloudinary/http";
import { readProductFacts, visionSourceUrl } from "@/lib/cloudinary/vision";
import { failRead, finishRead } from "@/lib/data/product-reads";

export async function runRead(userId: string, readId: string, publicId: string): Promise<void> {
  try {
    const result = await readProductFacts({ uri: visionSourceUrl(publicId) });
    if (result.kind === "ready") {
      await finishRead(userId, readId, result.facts);
      return;
    }
    // A 403 usually means the AI Vision add-on isn't registered: say so loudly.
    console.error(`[read ${readId}] ${result.kind}: ${result.message}`);
    await failRead(userId, readId, result.kind === "refused" ? "vision_refused" : "invalid_read");
  } catch (error) {
    if (!(error instanceof CloudinaryUnavailableError)) console.error(`[read ${readId}] unexpected error`, error);
    else console.error(`[read ${readId}] Vision unavailable`, error);
    await failRead(userId, readId, "vision_unavailable").catch((e) => console.error(`[read ${readId}] couldn't mark failed`, e));
  }
}
