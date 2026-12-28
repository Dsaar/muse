"use client";

import { useState } from "react";
import { VariationTile } from "@/components/studio/variation-tile";
import type { Asset } from "@/lib/data/types";

// placeholder: cropped from design board
const image = { src: "/design-system/perfume.jpg", width: 125, height: 130, alt: "Placeholder: a perfume bottle" };
const done: Asset = { id: "done", full: image, thumb: image, parentId: null, version: 1, variation: 3, headline: null, views: { "1:1": image, "4:5": image, "16:9": null }, fill: null };

/** A variation in each state: Waiting, Generating, Done, Failed with Retry (and while it's sent), and Failed after a refund. */
export function VariationStates() {
  const [retrying, setRetrying] = useState(false);
  return (
    <div className="grid grid-cols-3 gap-3 md:grid-cols-6 md:gap-4">
      <VariationTile status="queued" asset={null} label="Variation 1" />
      <VariationTile status="running" asset={null} label="Variation 2" />
      <VariationTile status="succeeded" asset={done} label="Variation 3" onSelect={() => {}} selected sizes="150px" />
      <VariationTile
        status="failed"
        asset={null}
        label="Variation 4"
        onRetry={() => {
          setRetrying(true);
          setTimeout(() => setRetrying(false), 1500);
        }}
        retrying={retrying}
      />
      <VariationTile status="failed" asset={null} label="Variation 5" retrying onRetry={() => {}} />
      <VariationTile status="failed" asset={null} label="Variation 6" refunded onRetry={() => {}} />
    </div>
  );
}
