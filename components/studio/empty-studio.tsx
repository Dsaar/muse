"use client";

import { useRef, useState, useTransition } from "react";
import { createChat, readProduct, startUpload } from "@/app/studio/actions";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { CornerFrame } from "@/components/ui/corner-frame";
import { Dropzone, type DropzoneStatus } from "@/components/ui/dropzone";
import { Panel } from "@/components/ui/panel";
import { Tag } from "@/components/ui/tag";
import { GENERATE_VARIATIONS } from "@/lib/plans";
import { productPhotoHint, productPhotoRule } from "@/lib/studio/rules";
import type { Usage } from "@/lib/data/types";
import { Composer } from "./composer";
import { ConversationTopBar } from "./conversation-top-bar";
import { MessageBubble } from "./message-bubble";
import { PreviewPanel } from "./preview-panel";
import { uploadPhoto, type PhotoUpload } from "./upload-photo";

const variationChoices = [2, 3, 4];
/** Every prompt makes 2 for now; 3 and 4 come with billing's Pro plan (plan 06). */
const moreLater = "More variations come with Pro";

type Photo = { file: File; status: DropzoneStatus; uploadId: string | null };

/**
 * The product photo's trip to Cloudinary: ask the server for a signed place, then post
 * the file there straight from the browser. Only the uploadId is kept; at Generate the
 * server checks with Cloudinary what is really there.
 */
function usePhotoUpload() {
  const [photo, setPhoto] = useState<Photo | null>(null);
  const current = useRef<{ file: File; upload: PhotoUpload | null } | null>(null);

  function update(file: File, next: Partial<Photo>) {
    // A newer file or a removal wins over a late answer for an older one.
    if (current.current?.file !== file) return;
    setPhoto((previous) => (previous && previous.file === file ? { ...previous, ...next } : previous));
  }

  async function send(file: File) {
    current.current?.upload?.abort();
    current.current = { file, upload: null };
    setPhoto({ file, status: { state: "uploading", percent: 0 }, uploadId: null });
    try {
      const ticket = await startUpload();
      if (current.current?.file !== file) return;
      const upload = uploadPhoto(ticket, file, (percent) => update(file, { status: { state: "uploading", percent } }));
      current.current.upload = upload;
      await upload.done;
      update(file, { status: { state: "ready" }, uploadId: ticket.uploadId });
      // One AI Vision read of the photo, started now so it's usually ready by Generate.
      // Not awaited: the server answers at once, and ads generate without it anyway (plan 07).
      readProduct({ uploadId: ticket.uploadId }).catch(() => {});
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      update(file, { status: { state: "error", message: "Upload failed. Try again." } });
    }
  }

  function change(file: File | null) {
    if (file) {
      void send(file);
      return;
    }
    current.current?.upload?.abort();
    current.current = null;
    setPhoto(null);
  }

  /** The server couldn't use the stored photo: show why, and let Try again upload it afresh. */
  function fail(message: string) {
    if (photo) update(photo.file, { status: { state: "error", message }, uploadId: null });
  }

  return { photo, change, fail, retry: () => photo && void send(photo.file) };
}

/**
 * A new chat before its first prompt: a welcome line, the product photo, how many
 * variations, and the prompt. The photo uploads to Cloudinary as soon as it's chosen.
 */
export function EmptyStudio({ usage }: { usage: Usage }) {
  const photoInput = useRef<HTMLInputElement>(null);
  const { photo, change, fail, retry } = usePhotoUpload();
  const [pending, startTransition] = useTransition();
  const [problem, setProblem] = useState<string | null>(null);

  const blocker = !photo
    ? "Add a product photo first"
    : photo.status.state === "uploading"
      ? "Wait for the photo to finish uploading"
      : !photo.uploadId
        ? "Upload the photo again"
        : null;

  function generate(prompt: string) {
    if (!photo?.uploadId) return;
    // One key per press, so a repeat of this press can't queue a second message.
    const input = { uploadId: photo.uploadId, prompt, filename: photo.file.name, idempotencyKey: crypto.randomUUID() };
    setProblem(null);
    startTransition(async () => {
      // On success the action redirects to the new chat and never returns.
      const result = await createChat(input);
      if (result.startOver) fail(result.error);
      else setProblem(result.error);
    });
  }
  const options = variationChoices.map((count) => ({ value: String(count), label: String(count), disabled: count !== GENERATE_VARIATIONS }));

  return (
    <>
      <Panel label="New chat" inset="frame" className="md:min-h-0">
        <CornerFrame corners={["tr", "bl", "br"]} className="flex h-full flex-col gap-4 pb-5 pt-0.5 md:gap-5 md:px-0.5 md:pb-7">
          <ConversationTopBar />
          <div className="flex flex-col gap-6 py-3 md:min-h-0 md:flex-1 md:overflow-y-auto md:px-3.5 md:py-6">
            <MessageBubble from="assistant">Upload a product photo, then describe the ad you want, or leave it blank.</MessageBubble>
            <div className="flex flex-col gap-5 md:ml-14">
              <Dropzone
                title="Drop a product photo"
                hint={productPhotoHint}
                rule={productPhotoRule}
                inputRef={photoInput}
                onFileChange={change}
                status={photo?.status}
                onRetry={retry}
                disabled={pending}
              />
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <span className="font-mono text-code uppercase text-ink-muted">
                  Variations
                </span>
                {/* Disabled chips let the pointer through, so the wrapper's title shows on them. */}
                <span title={moreLater}>
                  <ChoiceChips label={`Variations. ${moreLater}.`} options={options} value={String(GENERATE_VARIATIONS)} />
                </span>
                {usage.plan === "free" ? (
                  <Tag tone="mint" size="sm">
                    Pro
                  </Tag>
                ) : null}
              </div>
              {problem ? (
                <p role="alert" className="text-xs font-medium text-ink">
                  {problem}
                </p>
              ) : null}
            </div>
          </div>
          <Composer
            mode="new"
            variations={GENERATE_VARIATIONS}
            onAttach={() => photoInput.current?.click()}
            onGenerate={generate}
            generateBlocker={blocker}
            pending={pending}
          />
        </CornerFrame>
      </Panel>
      <PreviewPanel asset={null} pending={null} siblings={[]} versions={[]} format="4:5" resizing={false} className="max-md:hidden" />
    </>
  );
}
