"use client";

import { useLayoutEffect, useRef, type Ref } from "react";
import { cn } from "@/components/ui/cn";
import { CornerFrame } from "@/components/ui/corner-frame";
import { Panel } from "@/components/ui/panel";
import { ImageTile } from "@/components/ui/image-tile";
import { Tag } from "@/components/ui/tag";
import { assistantLine } from "@/lib/studio/assistant-line";
import type { ImageRef, Message, MessageKind, PlanView } from "@/lib/data/types";
import { Composer, type EditMode } from "./composer";
import { ConversationTopBar } from "./conversation-top-bar";
import { MessageBubble, NoPromptNote } from "./message-bubble";
import { useMessageStatus } from "./use-message-status";
import { VariationTile } from "./variation-tile";

/** When the assistant last spoke about a message: its newest finished generation, or when it was sent. */
function replyTime(message: Message): Date {
  const finished = message.generations.flatMap((g) => (g.finishedAt ? [g.finishedAt.getTime()] : []));
  return new Date(Math.max(message.createdAt.getTime(), ...finished));
}

/** The pill each kind of message shows before its prompt. Generate shows none. */
const kindTags: Record<Exclude<MessageKind, "generate">, string> = {
  edit: "Edit",
  background: "Background",
  remove: "Remove",
  fill169: "16:9",
};

type TurnProps = {
  message: Message;
  selectedId: string | null;
  onSelect: (assetId: string) => void;
  onRetry: (generationId: string) => void;
  retrying: ReadonlySet<string>;
};

/** What a turn's bubble says when the user typed nothing. Only Generate and Background allow that. */
function noPromptText(kind: MessageKind) {
  return kind === "background" ? "No prompt. Cloudinary picks the background." : undefined;
}

/** For an edit turn: the version it came from, so branches stay readable (plan 08). */
function SourceChip({ source }: { source: NonNullable<Message["source"]> }) {
  return (
    <span className="mb-2 flex items-center gap-2">
      <ImageTile src={source.thumb.src} alt={source.thumb.alt} sizes="32px" className="size-8 shrink-0" />
      <span className="font-mono text-xs uppercase text-ink-muted">From {source.label}</span>
    </span>
  );
}

/** One prompt and the assistant's answer with its variations. Polls while any of them is in flight. */
function Turn({ message, selectedId, onSelect, onRetry, retrying }: TurnProps) {
  const statuses = message.generations.map((g) => g.status);
  useMessageStatus(message.id, statuses);
  const isEdit = message.kind !== "generate";

  return (
    <li className="flex flex-col gap-6 md:gap-8">
      <MessageBubble from="user" sender={message.sender} time={message.createdAt}>
        {message.source ? <SourceChip source={message.source} /> : null}
        {message.kind !== "generate" ? (
          <Tag size="sm" className="mb-1 mr-2">
            {kindTags[message.kind]}
          </Tag>
        ) : null}
        {message.prompt ?? <NoPromptNote text={noPromptText(message.kind)} />}
      </MessageBubble>
      <div className="flex flex-col gap-5">
        <MessageBubble from="assistant" time={replyTime(message)}>
          <span aria-live="polite">{assistantLine(message.kind, message.generations)}</span>
        </MessageBubble>
        <ul
          aria-label="Variations"
          className={cn(
            "grid max-w-120 gap-3 md:ml-9.5 md:gap-4",
            message.generations.length > 3 ? "grid-cols-4" : "grid-cols-3",
          )}
        >
          {message.generations.map((generation, index) => (
            <li key={generation.id} className="flex flex-col gap-1.5">
              <VariationTile
                status={generation.status}
                asset={generation.asset}
                label={isEdit ? (generation.asset ? `Version ${generation.asset.version}` : "New version") : `Variation ${index + 1}`}
                selected={generation.asset !== null && generation.asset.id === selectedId}
                onSelect={generation.asset ? () => onSelect(generation.asset!.id) : undefined}
                sizes="(max-width: 768px) 30vw, 150px"
                refunded={generation.refunded}
                onRetry={generation.status === "failed" ? () => onRetry(generation.id) : undefined}
                retrying={retrying.has(generation.id)}
              />
              {isEdit && generation.asset ? (
                <span className="text-center font-mono text-xs uppercase text-ink-muted">V{generation.asset.version}</span>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </li>
  );
}

/** A chat saved with its photo before anything was generated: the photo, the first prompt as the title, and where things stand. */
function Opening({ photo, title, savedAt }: { photo: ImageRef; title: string; savedAt: Date }) {
  return (
    <li className="flex flex-col gap-6 md:gap-8">
      <MessageBubble from="user" time={savedAt}>
        <span className="flex items-center gap-4">
          <ImageTile src={photo.src} alt={photo.alt} sizes="96px" className="size-24 shrink-0" />
          <span className="min-w-0">{title}</span>
        </span>
      </MessageBubble>
      <MessageBubble from="assistant">Photo saved. Describe your ad below, or leave it blank, and pick how many variations to make.</MessageBubble>
    </li>
  );
}

type ConversationProps = {
  /** Shown while the chat has no messages yet. */
  opening: { photo: ImageRef; title: string; savedAt: Date };
  messages: Message[];
  selectedId: string | null;
  onSelect: (assetId: string) => void;
  onResize: () => void;
  /** Send a prompt in this chat. Resolves true when it was accepted. */
  onGenerate: (prompt: string) => Promise<boolean>;
  /** Why a prompt can't be sent now, or null. */
  generateBlocker: string | null;
  /** How many variations Generate makes, picked on the composer's line (plan 12). */
  variations: number;
  onVariationsChange: (count: number) => void;
  /** The open workspace's plan and generations left (plan 12). */
  plan: PlanView;
  sending: boolean;
  /** The last action's error, shown above the composer. */
  problem: string | null;
  onRetry: (generationId: string) => void;
  /** Failed variations whose Retry is on its way to the server. */
  retrying: ReadonlySet<string>;
  /** Press Edit: put the composer in edit mode on the selected version. */
  onStartEdit: () => void;
  /** Set while the composer is in edit mode (plan 08). */
  edit: EditMode | null;
  /** The composer, so phones can scroll to it when Edit is pressed in the preview. */
  composerRef?: Ref<HTMLDivElement>;
};

/** The middle column: top bar, the messages (scrolling inside the panel from 768 px), and the composer. */
export function Conversation({
  opening,
  messages,
  selectedId,
  onSelect,
  onResize,
  onGenerate,
  generateBlocker,
  variations,
  onVariationsChange,
  plan,
  sending,
  problem,
  onRetry,
  retrying,
  onStartEdit,
  edit,
  composerRef,
}: ConversationProps) {
  const scrollRef = useRef<HTMLOListElement>(null);

  // Open at the newest message, like any chat, and follow a new turn when one is sent.
  const turns = messages.length;
  useLayoutEffect(() => {
    const list = scrollRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [turns]);

  return (
    <Panel label="Conversation" inset="frame" className="md:min-h-0">
      <CornerFrame corners={["tr", "bl", "br"]} className="flex h-full flex-col gap-4 pb-5 pt-0.5 md:gap-5 md:px-0.5 md:pb-7">
        <ConversationTopBar />
        <ol ref={scrollRef} className="flex flex-col gap-8 py-3 md:min-h-0 md:flex-1 md:overflow-y-auto md:px-3.5 md:py-6">
          {messages.length === 0 ? <Opening {...opening} /> : null}
          {messages.map((message) => (
            <Turn key={message.id} message={message} selectedId={selectedId} onSelect={onSelect} onRetry={onRetry} retrying={retrying} />
          ))}
        </ol>
        {problem ? (
          <p role="alert" className="px-4 text-xs font-medium text-ink">
            {problem}
          </p>
        ) : null}
        <Composer
          mode="chat"
          variations={variations}
          onVariationsChange={onVariationsChange}
          plan={plan}
          hasSelection={selectedId !== null}
          onResize={onResize}
          onGenerate={onGenerate}
          generateBlocker={generateBlocker}
          pending={sending}
          onStartEdit={onStartEdit}
          edit={edit}
          promptRef={composerRef}
        />
      </CornerFrame>
    </Panel>
  );
}
