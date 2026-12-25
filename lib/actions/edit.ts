import { LAYOUT_SECTION, NEVER_SECTION, parseDirection } from "./brief";

/*
 * Edit (plan 08): one change to the selected version, made by the same Image Generation
 * model as Generate, with that version as image [1]. A pure function of the user's words,
 * so the same words always give the same text. Any change to the wording is a new
 * EDIT_TEMPLATE, and npm run check:brief fails until it's bumped. The NEVER and LAYOUT
 * sections are the brief's own (brief-2), so an edit keeps the same rules and the same
 * bands the square crop needs.
 */
export const EDIT_TEMPLATE = "edit-1";

export type EditBrief = { prompt: string; template: typeof EDIT_TEMPLATE };

export function buildEdit(input: { userPrompt: string }): EditBrief {
  const words = input.userPrompt.trim();
  if (!words) throw new Error("An edit needs the user's words.");
  const { headline } = parseDirection(words);

  const change = [`Edit the advertisement in image [1]. Make only this change: ${words}`];
  if (headline) change.push(`The headline becomes exactly "${headline}", letter for letter.`);

  const keep = [
    "KEEP EVERYTHING ELSE",
    "Keep the product exactly as it is in image [1]: its shape, proportions, colors, materials, label, logo and every printed word, sharp and readable. " +
      "Keep the headline's words, typography and position, the layout, the lighting and the colors, except where the change needs them to differ. " +
      "Add no other products.",
  ];

  const prompt = [change, keep, NEVER_SECTION, LAYOUT_SECTION].map((section) => section.join("\n")).join("\n\n");
  return { prompt, template: EDIT_TEMPLATE };
}
