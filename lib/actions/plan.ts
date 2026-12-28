import type { ProductFacts } from "@/lib/cloudinary/vision";
import type { MessageKind } from "@/lib/data/types";
import { buildBrief } from "./brief";
import { buildEdit } from "./edit";
import { backgroundEffect, removeEffect } from "./effects";
import { fillEffect } from "./fill";
import type { Size } from "./presentation";

/*
 * Which provider call each pill makes (AGENTS.md: Actions). Generate and Edit are Image
 * Generation tasks from one reference image; Background and Remove are generative effects
 * on the selected version's delivery URL (plan 08), and so is Make 16:9 (plan 10). Every kind makes one image per job
 * at generations/<generationId>.
 */

/** generation: an Image Generation task (start once, check the task). effect: a derived image (ask until ready). */
export type Engine = "generation" | "effect";

export function engineFor(kind: MessageKind): Engine {
  switch (kind) {
    case "generate":
    case "edit":
      return "generation";
    case "background":
    case "remove":
    case "fill169":
      return "effect";
  }
}

/** Only Generate waits for the product read: the other pills act on an ad that already has the product in it. */
export function needsProductRead(kind: MessageKind): boolean {
  return kind === "generate";
}

/**
 * What one job sends: the prompt (generation) or the transformation (effect), and the
 * template version that built it. Both are saved on the Generation before the start.
 */
export function planJob(input: {
  kind: MessageKind;
  userPrompt: string | null;
  slot: number;
  facts: ProductFacts | null;
  generationId: string;
  /** The image the job acts on. Make 16:9 sizes its frame from it. */
  source: Size;
}): { engine: Engine; text: string; template: string } {
  const engine = engineFor(input.kind);
  switch (input.kind) {
    case "generate": {
      const brief = buildBrief({ userPrompt: input.userPrompt, facts: input.facts, slot: input.slot });
      return { engine, text: brief.prompt, template: brief.template };
    }
    case "edit": {
      const edit = buildEdit({ userPrompt: input.userPrompt ?? "" });
      return { engine, text: edit.prompt, template: edit.template };
    }
    case "background": {
      const effect = backgroundEffect({ prompt: input.userPrompt, generationId: input.generationId });
      return { engine, text: effect.transformation, template: effect.template };
    }
    case "remove": {
      const effect = removeEffect({ prompt: input.userPrompt });
      return { engine, text: effect.transformation, template: effect.template };
    }
    case "fill169": {
      const effect = fillEffect({ generationId: input.generationId, source: input.source });
      return { engine, text: effect.transformation, template: effect.template };
    }
  }
}
