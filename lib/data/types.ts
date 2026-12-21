/**
 * What the studio's pages and components receive. The data layer returns these
 * plain objects, whatever it reads from (the sample today, Postgres later), so the
 * components never change when the source does.
 */

/** One image at one size. With Cloudinary, src is a URL the server signed. */
export type ImageRef = { src: string; width: number; height: number; alt: string };

export type Format = "1:1" | "4:5" | "16:9";
export const formats: Format[] = ["1:1", "4:5", "16:9"];

export type Asset = {
  id: string;
  /** For the large preview. */
  full: ImageRef;
  /** For tiles and thumbnails. */
  thumb: ImageRef;
  /** The asset this one was edited from. Pixels never change; edits make new assets. */
  parentId: string | null;
  /** The stored 16:9 generative fill, once someone has paid for it. */
  fill169: ImageRef | null;
};

/** The job statuses, in the only order they can move: queued, running, then succeeded or failed. */
export type GenerationStatus = "queued" | "running" | "succeeded" | "failed";

export type Generation = {
  id: string;
  status: GenerationStatus;
  /** Set once the generation succeeded. */
  asset: Asset | null;
  /** A failed generation gives its credit back in the same transaction. */
  refunded: boolean;
  finishedAt: Date | null;
};

/** One prompt and the generations it paid for. */
export type Message = {
  id: string;
  kind: "generate" | "edit";
  prompt: string;
  /** For an edit, the asset being refined. */
  sourceAssetId: string | null;
  createdAt: Date;
  generations: Generation[];
};

export type ChatSummary = { id: string; title: string; thumb: ImageRef; updatedAt: Date };

export type Chat = ChatSummary & {
  /** The uploaded product photo. */
  product: ImageRef;
  selectedAssetId: string | null;
  messages: Message[];
};

export type Usage = { plan: "free" | "pro"; used: number; limit: number; maxVariations: number };

/** The narrow answer the studio polls for while a message is in flight. */
export type MessageStatus = { id: string; generations: Array<{ id: string; status: GenerationStatus }> };

export function isFinal(status: GenerationStatus) {
  return status === "succeeded" || status === "failed";
}
