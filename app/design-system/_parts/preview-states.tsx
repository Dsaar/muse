"use client";

import { PreviewPanel, type FillControls, type HeadlineControls } from "@/components/studio/preview-panel";
import type { Asset, FillState, Format } from "@/lib/data/types";

// placeholder: cropped from design board
const image = { src: "/design-system/perfume.jpg", width: 125, height: 130, alt: "Placeholder: a perfume bottle" };

const ad = (fill: FillState | null, headline: string | null = null): Asset => ({
  id: `ad-${fill?.status ?? "none"}-${headline ?? ""}`,
  full: image,
  thumb: image,
  parentId: null,
  version: 1,
  variation: 1,
  headline,
  views: { "1:1": image, "4:5": image, "16:9": null },
  fill,
});
const fillIn = (status: FillState["status"]): FillState => ({ messageId: "m", generationId: "g", status, refunded: false });

const headline = (problem: string | null = null): HeadlineControls => ({ onSave: async () => false, saving: false, problem });
const fill = (blocker: string | null = null): FillControls => ({ onMake: () => {}, onRetry: () => {}, pressing: false, blocker, problem: null });

/** One preview panel at a fixed height, as the studio's column gives it. Nothing is sent. */
function Preview({ asset, format = "16:9", editing = false, problem = null, blocker = null }: { asset: Asset; format?: Format; editing?: boolean; problem?: string | null; blocker?: string | null }) {
  return (
    <div className="h-170">
      <PreviewPanel
        asset={asset}
        pending={null}
        siblings={[]}
        versions={[]}
        onEdit={() => {}}
        format={format}
        resizing
        onResize={() => {}}
        editingHeadline={editing}
        onHeadline={() => {}}
        headline={headline(problem)}
        fill={fill(blocker)}
        className="h-full"
      />
    </div>
  );
}

/** Plan 10: the headline editor, and Make 16:9 ready, blocked, making and failed. */
export function PreviewStates() {
  return (
    <div className="grid gap-8 md:grid-cols-2">
      <Preview asset={ad(null, "Built for rain")} format="4:5" editing />
      <Preview asset={ad(null)} format="1:1" editing problem="Use letters, numbers and punctuation." />
      <Preview asset={ad(null)} />
      <Preview asset={ad(null)} blocker="Wait for these variations to finish" />
      <Preview asset={ad(fillIn("running"))} />
      <Preview asset={ad(fillIn("failed"))} />
    </div>
  );
}
