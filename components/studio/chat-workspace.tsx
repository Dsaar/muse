"use client";

import { useRef, useState } from "react";
import { retryGeneration, sendEdit, sendPrompt } from "@/app/studio/actions";
import { isFinal, type Asset, type Chat, type Format } from "@/lib/data/types";
import type { EditKind } from "@/lib/studio/rules";
import { versionLabel, versionLine } from "@/lib/studio/versions";
import type { EditMode } from "./composer";
import { Conversation } from "./conversation";
import { PreviewPanel } from "./preview-panel";

type Done = { asset: Asset; messageId: string };

/** Every done variation in the chat, in order, with the prompt it came from. */
function doneVariations(chat: Chat): Done[] {
  return chat.messages.flatMap((message) =>
    message.generations.flatMap((generation) => (generation.asset ? [{ asset: generation.asset, messageId: message.id }] : [])),
  );
}

/** Which variation the preview opens on: the saved choice, else the newest prompt's first done one. */
function initialSelection(chat: Chat, done: Done[]): string | null {
  if (done.some((d) => d.asset.id === chat.selectedAssetId)) return chat.selectedAssetId;
  const newest = chat.messages.at(-1);
  return done.find((d) => d.messageId === newest?.id)?.asset.id ?? null;
}

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const isPhone = () => window.matchMedia("(max-width: 767px)").matches;

/**
 * Sending a prompt and retrying a variation. Each press gets its own idempotency key,
 * so the server makes one message (or one retry) however often that press arrives.
 * The actions refresh the page, and the new jobs' polls take it from there.
 */
function useChatActions(chatId: string) {
  const [sending, setSending] = useState(false);
  const [retrying, setRetrying] = useState<ReadonlySet<string>>(new Set());
  const [problem, setProblem] = useState<string | null>(null);

  async function send(prompt: string): Promise<boolean> {
    setProblem(null);
    setSending(true);
    try {
      const result = await sendPrompt({ chatId, prompt, idempotencyKey: crypto.randomUUID() });
      if (!result.ok) setProblem(result.error);
      return result.ok;
    } catch {
      setProblem("Couldn't send your prompt. Try again.");
      return false;
    } finally {
      setSending(false);
    }
  }

  async function retry(generationId: string) {
    setProblem(null);
    setRetrying((ids) => new Set(ids).add(generationId));
    try {
      const result = await retryGeneration({ generationId, idempotencyKey: crypto.randomUUID() });
      if (!result.ok) setProblem(result.error);
    } catch {
      setProblem("Couldn't retry. Try again.");
    } finally {
      setRetrying((ids) => {
        const next = new Set(ids);
        next.delete(generationId);
        return next;
      });
    }
  }

  /** Edit, Background or Remove on one version (plan 08). */
  async function edit(kind: EditKind, sourceAssetId: string, prompt: string): Promise<boolean> {
    setProblem(null);
    setSending(true);
    try {
      const result = await sendEdit({ chatId, kind, sourceAssetId, prompt, idempotencyKey: crypto.randomUUID() });
      if (!result.ok) setProblem(result.error);
      return result.ok;
    } catch {
      setProblem("Couldn't send your edit. Try again.");
      return false;
    } finally {
      setSending(false);
    }
  }

  return { sending, retrying, problem, send, retry, edit };
}

/**
 * A chat's conversation and preview, which share the selected variation and format.
 * Selection follows Chat.selectedAssetId, else the newest prompt's first done variation, until the user
 * picks one; that pick is browser state until a server action saves it. Edit puts the
 * composer in edit mode on the selected version, and a sent edit goes back to following
 * the newest result, so the new version shows as soon as it lands (plan 08).
 * Renders two grid items, so the layout's grid places them as columns.
 */
export function ChatWorkspace({ chat }: { chat: Chat }) {
  const done = doneVariations(chat);
  // Null until the user picks a variation: the preview follows the chat until then.
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [format, setFormat] = useState<Format>("4:5");
  const [resizing, setResizing] = useState(false);
  // Null in Generate mode; the chosen pill while the composer edits the selected version (plan 08).
  const [editKind, setEditKind] = useState<EditKind | null>(null);
  const previewTop = useRef<HTMLDivElement>(null);
  const composerTop = useRef<HTMLDivElement>(null);
  const actions = useChatActions(chat.id);

  // Until the user picks one, follow the newest prompt's first done variation, so results
  // that arrive while the chat is open are selected (and downloadable) at once. A refresh
  // can also drop a variation; fall back rather than point at nothing.
  const fallbackId = initialSelection(chat, done);
  const selected = done.find((d) => d.asset.id === chosenId) ?? done.find((d) => d.asset.id === fallbackId) ?? null;
  const siblings = selected ? done.filter((d) => d.messageId === selected.messageId).map((d) => d.asset) : [];
  const newest = chat.messages.at(-1);
  const pending = selected ? null : (newest?.generations[0] ?? null);
  // One job at a time per chat: the server refuses a second one too.
  const inFlight = chat.messages.find((message) => message.generations.some((g) => !isFinal(g.status)));
  const blocker = inFlight ? (inFlight.kind === "generate" ? "Wait for these variations to finish" : "Wait for this edit to finish") : null;
  // The selected version's line for the strip: from V1, then forward along its newest branch.
  const doneAssets = done.map((d) => d.asset);
  const lineIds = versionLine(doneAssets, selected?.asset.id ?? null);
  const versions = lineIds.flatMap((id) => doneAssets.filter((asset) => asset.id === id));

  function showPreviewOnPhone() {
    if (isPhone()) previewTop.current?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth" });
  }

  function select(assetId: string) {
    setChosenId(assetId);
    showPreviewOnPhone();
  }

  function startEdit() {
    setEditKind((kind) => kind ?? "edit");
    if (isPhone()) composerTop.current?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "center" });
  }

  async function sendEditOf(kind: EditKind, prompt: string): Promise<boolean> {
    if (!selected) return false;
    const accepted = await actions.edit(kind, selected.asset.id, prompt);
    // Follow the new version, as with new variations: the preview shows it as soon as it lands.
    if (accepted) setChosenId(null);
    return accepted;
  }

  const edit: EditMode | null = editKind
    ? {
        kind: editKind,
        target: selected
          ? { thumb: selected.asset.thumb, label: versionLabel(selected.asset.variation, selected.asset.version), version: selected.asset.version }
          : null,
        onKindChange: setEditKind,
        onStop: () => setEditKind(null),
        onSend: sendEditOf,
      }
    : null;

  function toggleResize() {
    setResizing((open) => !open);
    showPreviewOnPhone();
  }

  return (
    <>
      <Conversation
        opening={{ photo: chat.thumb, title: chat.title, savedAt: chat.updatedAt }}
        messages={chat.messages}
        selectedId={selected?.asset.id ?? null}
        onSelect={select}
        onResize={toggleResize}
        onGenerate={actions.send}
        generateBlocker={blocker}
        sending={actions.sending}
        problem={actions.problem}
        onRetry={actions.retry}
        retrying={actions.retrying}
        onStartEdit={startEdit}
        edit={edit}
        composerRef={composerTop}
      />
      <PreviewPanel
        asset={selected?.asset ?? null}
        pending={pending}
        onRetryPending={pending ? () => void actions.retry(pending.id) : undefined}
        retryingPending={pending ? actions.retrying.has(pending.id) : false}
        siblings={siblings}
        versions={versions}
        onEdit={startEdit}
        onSelect={setChosenId}
        format={format}
        onFormatChange={setFormat}
        resizing={resizing}
        onResize={toggleResize}
        anchorRef={previewTop}
      />
    </>
  );
}
