"use client";

import { useRef, useState } from "react";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { CornerFrame } from "@/components/ui/corner-frame";
import { Dropzone } from "@/components/ui/dropzone";
import { Panel } from "@/components/ui/panel";
import { Tag } from "@/components/ui/tag";
import { productPhotoHint, productPhotoRule } from "@/lib/studio/rules";
import type { Usage } from "@/lib/data/types";
import { Composer } from "./composer";
import { ConversationTopBar } from "./conversation-top-bar";
import { MessageBubble } from "./message-bubble";
import { PreviewPanel } from "./preview-panel";

const variationChoices = [2, 3, 4];

/**
 * A new chat before its first prompt: a welcome line, the product photo, how many
 * variations, and the prompt. The photo stays in the browser; Generate is disabled
 * until the database plan connects it.
 */
export function EmptyStudio({ usage, sample }: { usage: Usage; sample: boolean }) {
  const [variations, setVariations] = useState(Math.min(3, usage.maxVariations));
  const photoInput = useRef<HTMLInputElement>(null);
  const options = variationChoices.map((count) => ({ value: String(count), label: String(count), disabled: count > usage.maxVariations }));

  return (
    <>
      <Panel label="New chat" inset="frame" className="md:min-h-0">
        <CornerFrame corners={["tr", "bl", "br"]} className="flex h-full flex-col gap-4 pb-5 pt-0.5 md:gap-5 md:px-0.5 md:pb-7">
          <ConversationTopBar sample={sample} />
          <div className="flex flex-col gap-6 py-3 md:min-h-0 md:flex-1 md:overflow-y-auto md:px-3.5 md:py-6">
            <MessageBubble from="assistant">Upload a product photo, then describe the ad you want.</MessageBubble>
            <div className="flex flex-col gap-5 md:ml-14">
              <Dropzone title="Drop a product photo" hint={productPhotoHint} rule={productPhotoRule} inputRef={photoInput} />
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <span className="font-mono text-code uppercase text-ink-muted">
                  Variations
                </span>
                <ChoiceChips
                  label="Variations"
                  options={options}
                  value={String(variations)}
                  onValueChange={(value) => setVariations(Number(value))}
                />
                {usage.plan === "free" ? (
                  <Tag tone="mint" size="sm">
                    Pro
                  </Tag>
                ) : null}
              </div>
            </div>
          </div>
          <Composer mode="new" usage={usage} variations={variations} onAttach={() => photoInput.current?.click()} />
        </CornerFrame>
      </Panel>
      <PreviewPanel asset={null} pending={null} siblings={[]} format="4:5" resizing={false} className="max-md:hidden" />
    </>
  );
}
