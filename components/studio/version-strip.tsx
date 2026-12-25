"use client";

import type { Asset } from "@/lib/data/types";
import { VariationTile } from "./variation-tile";

type VersionStripProps = {
  /** The selected version's line, from V1 (lib/studio/versions.ts). */
  versions: Asset[];
  selectedId: string | null;
  onSelect?: (assetId: string) => void;
};

/**
 * The versions of the ad in the preview (plan 08): from the original variation to the
 * selected version, then forward along its newest branch. Pick any one to go back to it;
 * the next edit starts from there. It scrolls sideways when the line is long, so it fits
 * any width.
 */
export function VersionStrip({ versions, selectedId, onSelect }: VersionStripProps) {
  return (
    <ul aria-label="Versions" className="mx-auto flex w-fit max-w-full gap-3 overflow-x-auto p-1.5 md:gap-4">
      {versions.map((version) => (
        <li key={version.id} className="flex w-18 shrink-0 flex-col gap-1.5">
          <VariationTile
            status="succeeded"
            asset={version}
            label={`Version ${version.version}`}
            size="sm"
            selected={version.id === selectedId}
            onSelect={() => onSelect?.(version.id)}
            sizes="72px"
          />
          <span className="text-center font-mono text-xs uppercase text-ink-muted">V{version.version}</span>
        </li>
      ))}
    </ul>
  );
}
