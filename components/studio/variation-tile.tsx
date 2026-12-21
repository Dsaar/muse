"use client";

import { Clock, LoaderCircle, RotateCcw, TriangleExclamationPoint, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { ImageTile, type ImageTileAspect } from "@/components/ui/image-tile";
import type { Asset, GenerationStatus } from "@/lib/data/types";

/** md: a tile in the conversation. sm: a preview thumbnail. lg: the preview itself, before anything is done. */
export type TileSize = "sm" | "md" | "lg";

const aspects: Record<TileSize, ImageTileAspect> = { sm: "square", md: "9/10", lg: "4/5" };

const looks: Record<Exclude<GenerationStatus, "succeeded">, { icon: LucideIcon; label: string; box: string; iconClass?: string }> = {
  queued: { icon: Clock, label: "Waiting", box: "border border-dashed border-line-faint bg-sand" },
  running: {
    icon: LoaderCircle,
    label: "Generating",
    box: "bg-mint-soft motion-safe:animate-pulse",
    iconClass: "text-teal-deep motion-safe:animate-spin",
  },
  failed: { icon: TriangleExclamationPoint, label: "Failed", box: "border border-line-soft bg-paper" },
};

const aspectClasses: Record<TileSize, string> = { sm: "aspect-square", md: "aspect-9/10", lg: "aspect-4/5" };

type VariationTileProps = {
  status: GenerationStatus;
  /** The result, once the status is succeeded. */
  asset: Asset | null;
  /** Names the tile, like "Variation 1". */
  label: string;
  size?: TileSize;
  selected?: boolean;
  onSelect?: () => void;
  /** Image sizes hint for next/image. */
  sizes?: string;
};

/** One variation in whichever of its four states it's in: Waiting, Generating, Done or Failed. */
export function VariationTile({ status, asset, label, size = "md", selected = false, onSelect, sizes }: VariationTileProps) {
  if (status === "succeeded" && asset) {
    return (
      <button
        type="button"
        aria-label={`${label}, done`}
        aria-pressed={selected}
        onClick={onSelect}
        className={cn(
          "focus-ring block w-full cursor-pointer rounded-lg transition",
          selected ? "ring-3 ring-teal ring-offset-2 ring-offset-paper" : "hover:opacity-90 active:translate-y-px",
        )}
      >
        <ImageTile src={asset.thumb.src} alt={asset.thumb.alt} aspect={aspects[size]} sizes={sizes} />
      </button>
    );
  }

  const look = looks[status === "succeeded" ? "failed" : status];
  const Icon = look.icon;
  return (
    <div
      role="img"
      aria-label={`${label}, ${look.label.toLowerCase()}${status === "failed" ? ", credit refunded" : ""}`}
      className={cn(
        "relative flex flex-col items-center justify-center gap-2 overflow-hidden rounded-lg p-2 text-center",
        size === "lg" && "gap-3 rounded-xl",
        aspectClasses[size],
        look.box,
      )}
    >
      <Icon aria-hidden className={cn(size === "lg" ? "size-10" : size === "md" ? "size-7" : "size-5", look.iconClass)} strokeWidth={1.5} />
      <span className={cn("font-mono uppercase tracking-wide", size === "sm" ? "text-xs" : "text-code")}>{look.label}</span>
      {status === "failed" && size !== "sm" ? (
        <>
          <span className="text-xs text-ink-muted">Credit refunded</span>
          <Button size="sm" icon={RotateCcw} disabled title="Not connected yet: this studio shows sample data" className="mt-1">
            Retry
          </Button>
        </>
      ) : null}
    </div>
  );
}
