"use client";

import { Crop, Eraser, Pencil, Plus, Sparkles, Wallpaper, X, type LucideIcon } from "lucide-react";
import { useState, type Ref } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { IconButton } from "@/components/ui/icon-button";
import { ImageTile } from "@/components/ui/image-tile";
import { PromptField } from "@/components/ui/prompt-field";
import { CreditNote } from "@/components/billing/credit-note";
import type { ImageRef, PlanView } from "@/lib/data/types";
import { creditBlock } from "@/lib/studio/credits-copy";
import { editKinds, editRules, PROMPT_MAX_LENGTH, type EditKind } from "@/lib/studio/rules";
import { VariationPicker } from "./variation-picker";

/** Why an action that isn't built yet is disabled. */
export const notConnected = "Not connected yet";

/** What each pill asks for and what its button says (plan 08). */
const pills: Record<EditKind, { chip: string; action: string; icon: LucideIcon; label: string; placeholder: string; line: string }> = {
  edit: {
    chip: "Edit",
    action: "Apply edit",
    icon: Pencil,
    label: "Describe the change",
    placeholder: "Describe the change, like \u201cmake the headline gold\u201d",
    line: "Edit",
  },
  background: {
    chip: "Background",
    action: "New background",
    icon: Wallpaper,
    label: "Describe the new background",
    placeholder: "Describe the new background, or leave it blank",
    line: "Background",
  },
  remove: {
    chip: "Remove",
    action: "Remove",
    icon: Eraser,
    label: "Say what to remove",
    placeholder: "What should go, like \u201cthe shadow\u201d",
    line: "Remove",
  },
};

const chipOptions = editKinds.map((kind) => ({ value: kind, label: pills[kind].chip }));

/** The version an edit acts on, as the composer shows it. */
export type EditTarget = { thumb: ImageRef; label: string; version: number };

/** Edit mode: which pill, on which version, and how to send or leave it. */
export type EditMode = {
  kind: EditKind;
  /** The selected version, or null while nothing is selected (a new version is still being made). */
  target: EditTarget | null;
  onKindChange: (kind: EditKind) => void;
  /** Back to Generate. */
  onStop: () => void;
  /** Send the pill with the prompt. Resolves true when it was accepted, which clears the prompt. */
  onSend: (kind: EditKind, prompt: string) => Promise<boolean>;
};

type ComposerProps = {
  /** chat: a prompt in a chat. new: the empty state's first prompt. */
  mode: "chat" | "new";
  /** How many variations Generate makes. */
  variations: number;
  /** Chats: pick 2 to 4 variations on the Generate line (plan 12). */
  onVariationsChange?: (count: number) => void;
  /** The open workspace's plan and generations left: blocks a press that can't fit and says why (plan 12). */
  plan?: PlanView;
  /** A done variation is selected, so Resize and Edit have something to act on. */
  hasSelection?: boolean;
  onResize?: () => void;
  onAttach?: () => void;
  promptRef?: Ref<HTMLDivElement>;
  /**
   * Generate with the prompt. Resolves true when it was accepted, which clears the
   * prompt. A new chat redirects instead of resolving.
   */
  onGenerate?: (prompt: string) => Promise<boolean> | void;
  /** Why nothing can be sent now, like "Add a product photo first". Null when it can. */
  generateBlocker?: string | null;
  /** Send was pressed and the server hasn't answered. */
  pending?: boolean;
  /** Chats only: press Edit to put the composer in edit mode on the selected version. */
  onStartEdit?: () => void;
  /** Set while the composer is in edit mode (plan 08). */
  edit?: EditMode | null;
};

/** The line above the chips: which version the pill acts on, and the way back to Generate. */
function TargetLine({ target, waiting, onStop }: { target: EditTarget | null; waiting: string | null; onStop: () => void }) {
  return (
    <div className="flex items-center gap-3 pl-2">
      {target ? <ImageTile src={target.thumb.src} alt={target.thumb.alt} sizes="32px" className="size-8 shrink-0" /> : null}
      <p className="min-w-0 flex-1 truncate font-mono text-xs uppercase text-ink-muted">
        {target ? `Editing ${target.label}` : (waiting ?? "Pick a version to edit")}
      </p>
      <IconButton icon={X} label="Back to Generate" tone="bare" onClick={onStop} />
    </div>
  );
}

/**
 * The prompt, what it makes, and the actions under it. In a chat, Send means Generate
 * from the product photo, until Edit puts the composer in edit mode for the selected
 * version: then Send runs the chosen pill (Edit, Background or Remove) on it (plan 08).
 * A Generate prompt may be blank (plan 07). Each image costs 1 generation (plan 12): a press
 * that needs more than is left, or any press in a team without a plan, is blocked with
 * the server's own words and an Upgrade note.
 */
export function Composer({
  mode,
  variations,
  onVariationsChange,
  plan,
  hasSelection = false,
  onResize,
  onAttach,
  promptRef,
  onGenerate,
  generateBlocker = null,
  pending = false,
  onStartEdit,
  edit = null,
}: ComposerProps) {
  const [prompt, setPrompt] = useState("");
  // A new key remounts the field, which empties it after a prompt is accepted.
  const [fieldKey, setFieldKey] = useState(0);

  function clear() {
    setPrompt("");
    setFieldKey((key) => key + 1);
  }

  if (edit) {
    const pill = pills[edit.kind];
    const rule = editRules[edit.kind];
    const editCredit = plan ? creditBlock(plan, 1) : null;
    const blocker = generateBlocker ?? editCredit ?? (edit.target ? null : "Pick a version to edit");
    const hint = blocker ?? (pending ? "Sending…" : undefined);
    const tooLong = prompt.trim().length > rule.maxLength;
    const canSend = !blocker && !pending && !tooLong && (!rule.required || prompt.trim().length > 0);

    async function send(text: string = prompt) {
      if (!canSend || !edit) return;
      if (await edit.onSend(edit.kind, text.trim())) clear();
    }

    return (
      <div ref={promptRef} className="flex flex-col gap-3">
        <TargetLine target={edit.target} waiting={generateBlocker} onStop={edit.onStop} />
        <ChoiceChips
          fit
          label="What to do with this version"
          options={chipOptions}
          value={edit.kind}
          onValueChange={(value) => edit.onKindChange(value as EditKind)}
          className="gap-3 px-2"
        />
        <PromptField
          key={fieldKey}
          label={pill.label}
          placeholder={pill.placeholder}
          defaultValue={prompt}
          maxLength={rule.maxLength}
          submitLabel={pill.action}
          submitDisabled={Boolean(blocker) || pending}
          allowEmpty={!rule.required}
          submitHint={hint}
          attachLabel="Add a product photo"
          onValueChange={setPrompt}
          onSubmit={(text) => void send(text)}
        />
        <p className="px-4 font-mono text-xs uppercase text-ink-subtle">
          {pill.line} · 1 image{edit.target ? ` from V${edit.target.version}` : ""} · 1 generation
        </p>
        {editCredit && plan ? <CreditNote message={editCredit} plan={plan} /> : null}
        <div className="flex flex-wrap gap-3 md:px-2.5 xl:flex-nowrap xl:justify-between xl:gap-2">
          <Button variant="action" size="snug" icon={pill.icon} disabled={!canSend} title={hint} onClick={() => void send()}>
            {pending ? "Sending…" : pill.action}
          </Button>
          <Button size="snug" icon={Crop} onClick={onResize} disabled={!hasSelection} className="max-md:hidden">
            Resize
          </Button>
          <ButtonLink href="/studio" size="snug" icon={Plus} className="max-md:hidden">
            New chat
          </ButtonLink>
        </div>
      </div>
    );
  }

  const connected = onGenerate !== undefined;
  const pendingHint = mode === "new" ? "Saving your chat…" : "Sending…";
  const credit = plan ? creditBlock(plan, variations) : null;
  const blocker = generateBlocker ?? credit;
  const generateHint = connected ? (blocker ?? (pending ? pendingHint : undefined)) : notConnected;
  // The prompt is optional: an empty one is art directed from the photo (plan 07).
  const canGenerate = connected && !blocker && !pending;

  async function generate(text: string = prompt) {
    if (!canGenerate || !onGenerate) return;
    const accepted = await onGenerate(text.trim());
    if (accepted) clear();
  }

  return (
    <div ref={promptRef} className="flex flex-col gap-3">
      <PromptField
        key={fieldKey}
        label="Describe your ad"
        placeholder="Describe your ad, or leave it blank"
        defaultValue={prompt}
        maxLength={PROMPT_MAX_LENGTH}
        submitLabel="Send to generate"
        submitDisabled={!connected || Boolean(blocker) || pending}
        allowEmpty
        submitHint={generateHint}
        attachLabel="Add a product photo"
        onAttach={onAttach}
        onValueChange={setPrompt}
        onSubmit={(text) => void generate(text)}
      />
      {onVariationsChange && plan ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 font-mono text-xs uppercase text-ink-subtle">
          <span>Generate ·</span>
          <VariationPicker value={variations} onChange={onVariationsChange} max={plan.maxVariations} left={plan.left} compact />
          <span>variations · {variations} generations</span>
        </div>
      ) : (
        <p className="px-4 font-mono text-xs uppercase text-ink-subtle">
          Generate · {variations} variations{plan ? ` · ${variations} generations` : ""}
        </p>
      )}
      {credit && plan ? <CreditNote message={credit} plan={plan} /> : null}
      <div className="flex flex-wrap gap-3 md:px-2.5 xl:flex-nowrap xl:justify-between xl:gap-2">
        <Button
          variant="action"
          size="snug"
          icon={Sparkles}
          iconFilled
          disabled={!canGenerate}
          title={generateHint ?? (prompt.trim() ? undefined : "Art direct an ad from your photo")}
          onClick={() => void generate()}
        >
          {pending ? (mode === "new" ? "Saving…" : "Sending…") : "Generate"}
        </Button>
        {mode === "chat" ? (
          <>
            <Button
              size="snug"
              icon={Pencil}
              onClick={onStartEdit}
              disabled={!hasSelection || !onStartEdit}
              title={hasSelection ? "Edit the selected version" : "Pick a done variation to edit"}
            >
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
