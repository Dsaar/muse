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
  /** A failed job gave its generation back (a refund entry, plan 12). False for jobs from before billing, which cost 0. */
  refunded?: boolean;
  /** Failed only: start a new try in this slot. Without it, no Retry button shows. */
  onRetry?: () => void;
  /** Retry was pressed and the server hasn't answered yet. */
  retrying?: boolean;
};

/** One variation in whichever of its four states it's in: Waiting, Generating, Done or Failed. */
export function VariationTile({
  status,
  asset,
  label,
  size = "md",
  selected = false,
  onSelect,
  sizes,
  refunded = false,
  onRetry,
  retrying = false,
}: VariationTileProps) {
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
      // A Retry button can't live inside role="img" (its children are hidden from screen readers).
      role={status === "failed" && onRetry && size !== "sm" ? "group" : "img"}
      aria-label={`${label}, ${look.label.toLowerCase()}${status === "failed" && refunded ? ", credit refunded" : ""}`}
      className={cn(
        "relative flex flex-col items-center justify-center gap-2 overflow-hidden rounded-lg p-2 text-center",
        size === "lg" && "gap-3 rounded-xl",
        aspectClasses[size],
        look.box,
      )}
    >
      <Icon
        aria-hidden
        className={cn(
          size === "lg" ? "size-10" : size === "md" ? "size-7" : "size-5",
          // Phone tiles are about 105 px wide: a failed one keeps its label and Retry, and drops the icon.
          size === "md" && status === "failed" && "max-md:hidden",
          look.iconClass,
        )}
        strokeWidth={1.5}
      />
      <span className={cn("font-mono uppercase tracking-wide", size === "sm" ? "text-xs" : "text-code")}>{look.label}</span>
      {status === "failed" && size !== "sm" && refunded ? <span className="text-xs text-ink-muted">Credit refunded</span> : null}
      {status === "failed" && size !== "sm" && onRetry ? (
        <Button
          size="sm"
          icon={RotateCcw}
          loading={retrying}
          title={retrying ? "Retrying…" : undefined}
          onClick={onRetry}
          aria-label={retrying ? `Retrying ${label.toLowerCase()}` : `Retry ${label.toLowerCase()}`}
          className="md:mt-1"
        >
          Retry
        </Button>
      ) : null}
    </div>
  );
}
