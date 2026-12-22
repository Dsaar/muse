/**
 * SAMPLE DATA until the database plan. Read only: nothing here is ever written.
 * Only lib/data/studio.ts imports this file.
 *
 * Photos are placeholders cropped from the studio design board (prompts/02-studio.md).
 * In-flight jobs are frozen in time, which the real sweeper would never allow.
 */
import type { Asset, Chat, Generation, GenerationStatus, ImageRef, Message } from "../types";

/** The sample's own user. The data layer hands these chats to whoever is signed in. */
export const SAMPLE_OWNER_ID = "user_sample";
export const OTHER_USER_ID = "user_other";
/** A chat whose read throws, to show the studio's error state. Not listed in the sidebar. */
export const BROKEN_CHAT_ID = "chat_broken";

export type SampleChat = Chat & { ownerId: string };

const minute = 60 * 1000;
const day = 24 * 60 * minute;

function image(file: string, width: number, height: number, alt: string): ImageRef {
  return { src: `/studio-samples/${file}`, width, height, alt };
}

function asset(id: string, full: ImageRef, thumb: ImageRef): Asset {
  return { id, full, thumb, parentId: null, fill169: null };
}

function generation(id: string, status: GenerationStatus, finishedAt: Date | null, result: Asset | null = null): Generation {
  return { id, status, asset: result, refunded: status === "failed", finishedAt: status === "succeeded" || status === "failed" ? finishedAt : null };
}

/** A chat changes when its newest message is sent or one of its generations finishes. */
function lastActivity(messages: Message[], fallback: Date): Date {
  const times = messages.flatMap((m) => [m.createdAt, ...m.generations.map((g) => g.finishedAt)]).filter((t): t is Date => t !== null);
  return times.length ? new Date(Math.max(...times.map((t) => t.getTime()))) : fallback;
}

function message(id: string, prompt: string, createdAt: Date, generations: Generation[]): Message {
  return { id, kind: "generate", prompt, sourceAssetId: null, createdAt, generations };
}

const products = {
  perfume: image("product-perfume.jpg", 58, 58, "Product photo: a perfume bottle"),
  sneaker: image("product-sneaker.jpg", 58, 58, "Product photo: a white and green sneaker"),
  headphone: image("product-headphone.jpg", 58, 58, "Product photo: silver headphones"),
  skincare: image("product-skincare.jpg", 58, 58, "Product photo: a skincare jar"),
  coffee: image("product-coffee.jpg", 58, 58, "Product photo: a coffee cup"),
};

/** Every sample chat, with times relative to now so "today" stays today. */
export function sampleChats(now: Date): SampleChat[] {
  const ago = (ms: number) => new Date(now.getTime() - ms);

  const perfume = [
    asset(
      "asset_perfume_1",
      image("perfume-1-full.jpg", 417, 567, "Perfume ad: the bottle in a glass arc with white lilies on soft green"),
      image("perfume-1.jpg", 134, 138, "Perfume ad: the bottle in a glass arc with white lilies"),
    ),
    asset(
      "asset_perfume_2",
      image("perfume-2.jpg", 128, 142, "Perfume ad: the bottle on peach with falling petals"),
      image("perfume-2.jpg", 128, 142, "Perfume ad: the bottle on peach with falling petals"),
    ),
    asset(
      "asset_perfume_3",
      image("perfume-3.jpg", 128, 142, "Perfume ad: the bottle among lilies and draped silk"),
      image("perfume-3.jpg", 128, 142, "Perfume ad: the bottle among lilies and draped silk"),
    ),
  ];

  const chat = (
    ownerId: string,
    id: string,
    title: string,
    product: ImageRef,
    messages: Message[],
    selectedAssetId: string | null = null,
  ): SampleChat => ({
    ownerId,
    id,
    title,
    thumb: product,
    product,
    selectedAssetId,
    messages,
    updatedAt: lastActivity(messages, now),
  });

  const perfumeAt = ago(26 * minute);
  const sneakerAt = ago(1 * day);
  const headphoneAt = ago(2 * day);
  const skincareAt = ago(3 * day);
  const coffeeAt = ago(5 * day);

  return [
    chat(
      SAMPLE_OWNER_ID,
      "chat_perfume",
      "Perfume Campaign",
      products.perfume,
      [
        message(
          "msg_perfume_1",
          "Create a luxury perfume campaign for our new fragrance. Luxurious, modern, minimal. Use soft light, flower elements, and an elegant headline.",
          perfumeAt,
          perfume.map((result, index) => generation(`gen_perfume_${index + 1}`, "succeeded", ago(25 * minute - index * 10_000), result)),
        ),
      ],
      "asset_perfume_1",
    ),
    chat(SAMPLE_OWNER_ID, "chat_sneaker", "Sneaker Launch", products.sneaker, [
      message("msg_sneaker_1", "Bold launch ad for our new running shoe, clean studio light.", sneakerAt, [
        generation("gen_sneaker_1", "running", null),
        generation("gen_sneaker_2", "running", null),
        generation("gen_sneaker_3", "queued", null),
      ]),
    ]),
    chat(SAMPLE_OWNER_ID, "chat_headphone", "Headphone Ad", products.headphone, [
      message("msg_headphone_1", "Premium headphones on a calm, minimal set.", headphoneAt, [
        generation("gen_headphone_1", "running", null),
        generation("gen_headphone_2", "failed", new Date(headphoneAt.getTime() + 40_000)),
      ]),
    ]),
    chat(SAMPLE_OWNER_ID, "chat_skincare", "Skincare Product", products.skincare, [
      message("msg_skincare_1", "Fresh, soft skincare ad with natural textures.", skincareAt, [
        generation("gen_skincare_1", "queued", null),
        generation("gen_skincare_2", "queued", null),
      ]),
    ]),
    chat(SAMPLE_OWNER_ID, "chat_coffee", "Coffee Brand", products.coffee, [
      message("msg_coffee_1", "Warm, cosy coffee ad for a morning feel.", coffeeAt, [
        generation("gen_coffee_1", "failed", new Date(coffeeAt.getTime() + 35_000)),
        generation("gen_coffee_2", "failed", new Date(coffeeAt.getTime() + 38_000)),
      ]),
    ]),
    // Owned by someone else: proves a foreign id is a 404 everywhere.
    chat(OTHER_USER_ID, "chat_other", "Someone else's chat", products.perfume, [
      message("msg_other_1", "Not yours.", ago(10 * minute), [
        generation("gen_other_1", "running", null),
        generation("gen_other_2", "succeeded", ago(9 * minute), asset("asset_other_1", perfume[0].full, perfume[0].thumb)),
      ]),
    ]),
  ];
}
