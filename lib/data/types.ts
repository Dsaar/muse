/**
 * What the studio's pages and components receive. The data layer builds these
 * plain objects from Postgres (lib/data/studio.ts), so components never see rows.
 */

import type { PlanName } from "@/lib/plans";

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
  /** 1 for a Generate variation, its parent's + 1 for an edit (plan 08). Derived, so two branches can both have a V3. */
  version: number;
  /** Which Generate variation this version grew from: the root's slot. 0 for the product photo. */
  variation: number;
  /** The headline drawn on every format and download by a signed overlay (plan 10), or null. */
  headline: string | null;
  /** The preview at each format, cropped and with the headline drawn. 16:9 is null until its fill has succeeded. */
  views: Record<Format, ImageRef | null>;
  /** The 16:9 fill's job, once someone has pressed Make 16:9 on this image (plan 10). */
  fill: FillState | null;
};

/** Make 16:9 on one image: its one message and the newest job in it (a Retry replaces the failed one). */
export type FillState = { messageId: string; generationId: string; status: GenerationStatus; refunded: boolean };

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

/** Every paid action is a message: a prompt or a pill press. */
export type MessageKind = "generate" | "edit" | "background" | "remove" | "fill169";

/**
 * Who sent a prompt in a team chat (plan 09): Clerk's name and photo, read when the chat
 * loads and never stored. "You" for the viewer's own.
 */
export type Sender = {
  name: string;
  image: string | null;
  isYou: boolean;
  /** False for "Teammate" (Clerk didn't answer) and "Former member": no initial to show. */
  known: boolean;
};

/** One prompt or pill press and the generations it paid for. */
export type Message = {
  id: string;
  kind: MessageKind;
  /** The Clerk user id of whoever sent it. */
  senderId: string;
  /** Set in team chats only (lib/clerk/people.ts). Personal chats are all the viewer's. */
  sender: Sender | null;
  /** Generate, Edit and Remove have one, Background may, and Make 16:9 never does. */
  prompt: string | null;
  /** The image it acted on: the product photo for Generate, a result for every other kind. */
  sourceAssetId: string;
  /** For Edit, Background and Remove: the version it came from, to show in the turn. Null for Generate. */
  source: { thumb: ImageRef; label: string } | null;
  createdAt: Date;
  generations: Generation[];
};

export type ChatSummary = {
  id: string;
  title: string;
  thumb: ImageRef;
  updatedAt: Date;
  /** Whether the viewer may delete it: their own, or any as a team admin (plan 13). */
  canDelete: boolean;
};

export type Chat = Omit<ChatSummary, "canDelete"> & {
  /** The uploaded product photo. */
  product: ImageRef;
  selectedAssetId: string | null;
  messages: Message[];
};

/** The open workspace's plan and pool this period (plan 12). none: a team without a plan. */
export type Usage = {
  plan: PlanName | "none";
  used: number;
  /** The plan's monthly generations plus this period's grants. */
  limit: number;
  left: number;
  maxVariations: number;
  /** The 1st of next month, UTC: when the pool starts again. */
  resetsOn: Date;
  /** What Upgrade opens here, or null. */
  canBuy: "pro" | "team" | null;
};

/** Usage plus what the Upgrade button needs: the Clerk plan id for canBuy, null when it couldn't be read. */
export type PlanView = Usage & { checkoutPlanId: string | null };

/** The narrow answer the studio polls for while a message is in flight. */
export type MessageStatus = { id: string; generations: Array<{ id: string; status: GenerationStatus }> };

export function isFinal(status: GenerationStatus) {
  return status === "succeeded" || status === "failed";
}
