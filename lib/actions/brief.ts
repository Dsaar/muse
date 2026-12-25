import type { ProductCategory, ProductFacts } from "@/lib/cloudinary/vision";

/*
 * The creative brief: the prompt each Generate job sends to GPT Image 2.5 (plan 07).
 * A pure function of the user's words, the product read (optional) and the slot, so the
 * same inputs always give the same text. Any change to the wording is a new
 * BRIEF_TEMPLATE, and npm run check:brief fails until it's bumped. The job saves the
 * text and the version with each image.
 *
 * The user's words always lead and are sent verbatim. Quoted words become the headline
 * exactly; platform names only set where the ad runs. Each slot has its own territory and
 * copy voice. The product, its label and its logo stay exactly as photographed.
 */

/**
 * brief-1 (plan 07) asked for "the middle 80% of the height", and the model set headlines
 * at or above the band's top edge, so 2 of 4 lost part of the headline in the square crop.
 * brief-2 names the bands in concrete terms.
 */
export const BRIEF_TEMPLATE = "brief-2";

type Territory = { name: string; direction: string; voice: string };

/** One per slot: slot 1 is Hero, 2 Twist, 3 Moment, 4 Graphic. A retry keeps its slot's. */
export const territories: readonly Territory[] = [
  {
    name: "Hero",
    direction: "The product alone and monumental, in studio-grade light, on a bold, simple set built from its own colors and materials.",
    voice: "confident, spare, declarative",
  },
  {
    name: "Twist",
    direction: "A surprising visual metaphor, scale shift or juxtaposition that dramatizes the truth.",
    voice: "witty, with a light play on words, never a pun on a brand",
  },
  {
    name: "Moment",
    direction: "The product in the one moment it matters, in real light, with at most a hint of a person (hands only), cinematic.",
    voice: 'warm, sensory, speaking to "you"',
  },
  {
    name: "Graphic",
    direction: "A poster: a flat, bold color field, a strong geometric composition, type as a major visual element.",
    voice: "punchy and rhythmic, 2 to 4 words",
  },
];

export function territoryFor(slot: number): Territory {
  return territories[(((slot - 1) % territories.length) + territories.length) % territories.length];
}

type Platform = { pattern: RegExp; placement: string; tone: string };

/** Whole words, any case. The placement and tone only nudge: the user's own words lead. */
const platforms: readonly Platform[] = [
  { pattern: /\b(instagram|insta)\b/i, placement: "an Instagram feed post", tone: "it should stop a fast scroll" },
  { pattern: /\bfacebook\b/i, placement: "a Facebook feed post", tone: "it should read at a glance in a busy feed" },
  { pattern: /\btik ?tok\b/i, placement: "a TikTok ad", tone: "it should feel bold and native, never corporate" },
  { pattern: /\bpinterest\b/i, placement: "a Pinterest pin", tone: "it should feel editorial and aspirational" },
  { pattern: /\blinkedin\b/i, placement: "a LinkedIn feed post", tone: "it should feel calm and professional" },
  { pattern: /\btwitter\b/i, placement: "a post on X", tone: "it should feel sharp and conversational" },
  { pattern: /\byoutube\b/i, placement: "a YouTube ad", tone: "it should feel cinematic" },
  { pattern: /\bsnapchat\b/i, placement: "a Snapchat ad", tone: "it should feel playful and immediate" },
  { pattern: /\bthreads\b/i, placement: "a Threads post", tone: "it should feel conversational and understated" },
  { pattern: /\bgoogle (display )?ads?\b/i, placement: "a Google display ad", tone: "it should stay legible at small sizes" },
  { pattern: /\bamazon\b/i, placement: "an Amazon product ad", tone: "it should keep a clean product focus" },
  { pattern: /\betsy\b/i, placement: "an Etsy listing ad", tone: "it should feel handmade and warm, with a clean product focus" },
  { pattern: /\bshopify\b/i, placement: "an online store banner", tone: "it should keep a clean product focus" },
];

const categoryLabels: Record<ProductCategory, string> = {
  beauty: "beauty",
  fragrance: "fragrance",
  apparel: "apparel",
  footwear: "footwear",
  jewelry_accessories: "jewelry and accessories",
  bags: "bags",
  electronics: "electronics",
  home: "home",
  kitchen: "kitchen",
  food: "food",
  beverage: "beverage",
  health: "health",
  sports_outdoors: "sports and outdoors",
  toys_baby: "toys and baby",
  pet: "pet",
  tools_auto: "tools and auto",
  stationery_books: "stationery and books",
  other: "general",
};

/** Straight or curly double quotes, 1 to 80 characters inside. Single quotes clash with apostrophes. */
const quotePattern = /"([^"\n]{1,80})"|\u201c([^\u201d\n]{1,80})\u201d/g;

export type Direction = {
  /** The user's words, verbatim (trimmed), or null when they typed nothing. */
  text: string | null;
  headline: string | null;
  support: string | null;
  placements: { placement: string; tone: string }[];
};

/** Reads the user's words: quotes for the copy, platform names (outside quotes) for placement. */
export function parseDirection(userPrompt: string | null): Direction {
  const text = userPrompt?.trim() || null;
  if (!text) return { text: null, headline: null, support: null, placements: [] };

  const quoted: string[] = [];
  for (const match of text.matchAll(quotePattern)) {
    const inner = (match[1] ?? match[2] ?? "").trim();
    if (inner) quoted.push(inner);
  }
  const outside = text.replace(quotePattern, " ");
  const placements = platforms.filter((p) => p.pattern.test(outside)).map(({ placement, tone }) => ({ placement, tone }));
  return { text, headline: quoted[0] ?? null, support: quoted[1] ?? null, placements };
}

function list(words: string[]): string {
  return words.length <= 1 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

function article(word: string): string {
  return /^[aeiou]/i.test(word) ? "an" : "a";
}

/** The facts line, or null without a read. */
export function factsLine(facts: ProductFacts | null): string | null {
  if (!facts) return null;
  const made = facts.materials.length > 0 ? `, made of ${list(facts.materials)}` : "";
  const category = categoryLabels[facts.category];
  return `It is ${article(facts.product)} ${facts.product}, ${article(category)} ${category} product, in ${list(facts.colors)}${made}.`;
}

/**
 * What no ad may contain. Shared with the edit template (lib/actions/edit.ts), so a change
 * here is a new BRIEF_TEMPLATE and a new EDIT_TEMPLATE.
 */
export const NEVER_SECTION: readonly string[] = [
  "NEVER",
  "No prices, discounts or offers. No ratings, reviews, awards, certifications, or health, performance or environmental claims. " +
    "No brand names, logos, trademarks, websites or handles, except what is printed on the product or written by the client. " +
    "No watermarks, interface elements, borders or mockup frames.",
];

/** The bands every size keeps (plan 07, brief-2). Shared with the edit template, like NEVER_SECTION. */
export const LAYOUT_SECTION: readonly string[] = [
  "LAYOUT",
  "Portrait 4:5. The same image will also be cropped to a centered square, which cuts off the top 10% and the bottom 10% of the canvas, and widened to 16:9. " +
    "Keep the top 15% and the bottom 15% of the canvas as plain background: no text and no part of the product there. " +
    "Start the headline below the top 15% line and keep the whole product above the bottom 15% line, with clear space around both. " +
    "The headline may sit above, beside or across the product, but never in those bands.",
];

export type Brief = { prompt: string; template: typeof BRIEF_TEMPLATE };

export function buildBrief(input: { userPrompt: string | null; facts: ProductFacts | null; slot: number }): Brief {
  const direction = parseDirection(input.userPrompt);
  const territory = territoryFor(input.slot);
  const facts = factsLine(input.facts);

  const product = [
    "PRODUCT, UNCHANGED",
    "Use the exact product from image [1]. Keep its shape, proportions, colors, materials, label, logo and every printed word exactly as photographed, sharp and readable. Do not redraw, restyle, translate or add to the label or logo, and add no other products.",
    ...(facts ? [facts] : []),
  ];

  const client = ["CLIENT DIRECTION, WHICH LEADS"];
  if (direction.text) client.push(`The client wrote: ${direction.text}`, "Follow it over every default below.");
  else client.push("The client gave no direction, so every creative decision is yours.");
  if (direction.headline) client.push(`The headline is exactly "${direction.headline}", letter for letter, with nothing added or changed.`);
  if (direction.support) client.push(`The one supporting line is exactly "${direction.support}".`);
  if (direction.placements.length > 0) {
    client.push(
      `It runs as ${list(direction.placements.map((p) => p.placement))}, so ${list(direction.placements.map((p) => p.tone))}. ` +
        "Platform names only say where it runs: never show a platform name, logo or interface.",
    );
  }

  const idea = [
    "THE IDEA",
    "First find the strongest truth about this product: something real and visible about what it is, what it is made of or how it is used, never a claim. " +
      "Turn that truth into one simple, unexpected idea a viewer gets in a second. " +
      `Execute it in this territory: ${territory.name}. ${territory.direction}`,
  ];

  const headline = ["THE HEADLINE"];
  if (!direction.headline) headline.push(`Write one headline of 2 to 6 words that lands the idea, in this voice: ${territory.voice}.`);
  headline.push(
    "Design the headline as part of the ad: deliberate typography, clear hierarchy, strong contrast with what is behind it, spelled correctly. " +
      `Add no other text besides the headline${direction.support ? ", the supporting line" : ""} and what is printed on the product.`,
  );

  const prompt = [
    ["Art direct and design one finished, print-quality advertisement for the product in image [1]."],
    product,
    client,
    idea,
    headline,
    NEVER_SECTION,
    LAYOUT_SECTION,
  ]
    .map((section) => section.join("\n"))
    .join("\n\n");

  return { prompt, template: BRIEF_TEMPLATE };
}
