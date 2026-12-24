"use client";

import { useRef, useState } from "react";
import type { Asset, Chat, Format, Usage } from "@/lib/data/types";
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
 * A chat's conversation and preview, which share the selected variation and format.
 * Selection opens at Chat.selectedAssetId and is browser state after that, until a server action saves it.
 * Renders two grid items, so the layout's grid places them as columns.
 */
export function ChatWorkspace({ chat, usage }: { chat: Chat; usage: Usage }) {
  const done = doneVariations(chat);
  const [chosenId, setChosenId] = useState(() => initialSelection(chat, done));
  const [format, setFormat] = useState<Format>("4:5");
  const [resizing, setResizing] = useState(false);
  const previewTop = useRef<HTMLDivElement>(null);

  // A refresh can drop a variation; fall back rather than point at nothing.
  const selected = done.find((d) => d.asset.id === chosenId) ?? null;
  const siblings = selected ? done.filter((d) => d.messageId === selected.messageId).map((d) => d.asset) : [];
  const newest = chat.messages.at(-1);
  const pending = selected ? null : (newest?.generations[0] ?? null);

  function showPreviewOnPhone() {
    if (isPhone()) previewTop.current?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth" });
  }

  function select(assetId: string) {
    setChosenId(assetId);
    showPreviewOnPhone();
  }

  function toggleResize() {
    setResizing((open) => !open);
    showPreviewOnPhone();
  }

  return (
    <>
      <Conversation
        opening={{ photo: chat.thumb, title: chat.title, savedAt: chat.updatedAt }}
        messages={chat.messages}
        usage={usage}
        selectedId={selected?.asset.id ?? null}
        onSelect={select}
        onResize={toggleResize}
      />
      <PreviewPanel
        asset={selected?.asset ?? null}
        pending={pending}
        siblings={siblings}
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
