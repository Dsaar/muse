"use client";

import { Crop, Pencil, Plus, Sparkles } from "lucide-react";
import { useState, type Ref } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { PromptField } from "@/components/ui/prompt-field";
import { actionCost } from "@/lib/plans";
import { PROMPT_MAX_LENGTH } from "@/lib/studio/rules";
import type { Usage } from "@/lib/data/types";

/** Why every write is disabled in this plan. */
export const notConnected = "Not connected yet";

const credits = (count: number) => `${count} credit${count === 1 ? "" : "s"}`;

type ComposerProps = {
  /** chat: refine or add to a chat. new: the empty state's first prompt. */
  mode: "chat" | "new";
  usage: Usage;
  /** How many variations Generate would make. */
  variations: number;
  /** A done variation is selected, so Send means Edit. */
  hasSelection?: boolean;
  onResize?: () => void;
  onAttach?: () => void;
  promptRef?: Ref<HTMLDivElement>;
  /** New chats only: Generate with the prompt. Without it, Generate is disabled as "Not connected yet". */
  onGenerate?: (prompt: string) => void;
  /** Why Generate can't run yet, like "Add a product photo first". Null when it can. */
  generateBlocker?: string | null;
  /** Generate was pressed and the server hasn't answered. */
  pending?: boolean;
};

/** The prompt, what it will cost, and the actions under it. Only a new chat's Generate works so far. */
export function Composer({
  mode,
  usage,
  variations,
  hasSelection = false,
  onResize,
  onAttach,
  promptRef,
  onGenerate,
  generateBlocker = null,
  pending = false,
}: ComposerProps) {
  const [prompt, setPrompt] = useState("");
  const left = Math.max(0, usage.limit - usage.used);
  const generateCost = variations * actionCost.generate;
  const costLine =
    mode === "chat"
      ? `Generate · ${credits(generateCost)} · Edit · ${credits(actionCost.edit)} · ${left} left`
      : `Generate · ${credits(generateCost)} · ${left} left`;

  const connected = mode === "new" && onGenerate !== undefined;
  const generateHint = connected ? (generateBlocker ?? (pending ? "Saving your chat…" : undefined)) : notConnected;
  const canGenerate = connected && !generateBlocker && !pending && prompt.trim().length > 0;

  function generate(text: string = prompt) {
    if (canGenerate) onGenerate?.(text.trim());
  }

  return (
    <div ref={promptRef} className="flex flex-col gap-3">
      <PromptField
        label={hasSelection ? "Describe your next edit" : "Describe your ad"}
        placeholder={hasSelection ? "Describe your next edit…" : "Describe your ad…"}
        maxLength={PROMPT_MAX_LENGTH}
        submitLabel={hasSelection ? "Send as an edit" : "Send to generate"}
        submitDisabled={!connected || Boolean(generateBlocker) || pending}
        submitHint={generateHint}
        attachLabel="Add a product photo"
        onAttach={onAttach}
        onValueChange={setPrompt}
        onSubmit={(text) => generate(text)}
      />
      <p className="px-4 font-mono text-xs uppercase text-ink-subtle">{costLine}</p>
      <div className="flex flex-wrap gap-3 md:px-2.5 xl:flex-nowrap xl:justify-between xl:gap-2">
        <Button
          variant="action"
          size="snug"
          icon={Sparkles}
          iconFilled
          disabled={!canGenerate}
          title={generateHint ?? (prompt.trim() ? undefined : "Describe your ad first")}
          onClick={() => generate()}
        >
          {pending ? "Saving…" : "Generate"}
        </Button>
        {mode === "chat" ? (
          <>
            <Button size="snug" icon={Pencil} disabled title={notConnected}>
              Edit
            </Button>
            <Button size="snug" icon={Crop} onClick={onResize} disabled={!hasSelection} className="max-md:hidden">
              Resize
            </Button>
            <ButtonLink href="/studio" size="snug" icon={Plus} className="max-md:hidden">
              New chat
            </ButtonLink>
          </>
        ) : null}
      </div>
    </div>
  );
}
