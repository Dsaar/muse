"use client";

import { Crop, Download, ImagePlus, Pencil } from "lucide-react";
import type { CSSProperties, Ref } from "react";
import { Barcode } from "@/components/ui/barcode";
import { Button, buttonClasses } from "@/components/ui/button";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { cn } from "@/components/ui/cn";
import { CornerFrame } from "@/components/ui/corner-frame";
import { ImageTile, type ImageTileAspect } from "@/components/ui/image-tile";
import { Panel } from "@/components/ui/panel";
import { actionCost } from "@/lib/plans";
import { formats, type Asset, type Format, type Generation } from "@/lib/data/types";
import { notConnected } from "./composer";
import { VariationTile } from "./variation-tile";
import { VersionStrip } from "./version-strip";

const ratio: Record<Format, number> = { "1:1": 1, "4:5": 4 / 5, "16:9": 16 / 9 };
const tileAspect: Record<Format, ImageTileAspect> = { "1:1": "square", "4:5": "4/5", "16:9": "16/9" };
const formatOptions = formats.map((format) => ({ value: format, label: format }));

/** The 16:9 version is a stored generative fill, paid once per image. Until then, say what it costs. */
function FillNeeded() {
  return (
    <div className="flex aspect-video flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line-soft bg-sand p-4 text-center">
      <Crop aria-hidden className="size-7" strokeWidth={1.5} />
      <p className="text-sm font-medium">16:9 needs a generative fill</p>
      <p className="text-xs text-ink-muted">Uses {actionCost.fill169} credit, once for this image.</p>
      <Button size="sm" variant="action" disabled title={notConnected} className="mt-1">
        Make 16:9 · {actionCost.fill169} credit
      </Button>
    </div>
  );
}

/** Before any prompt: where the ad will appear. */
function EmptyPreview() {
  return (
    <div className="flex aspect-4/5 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-line-soft bg-sand p-6 text-center">
      <ImagePlus aria-hidden className="size-10 text-ink-muted" strokeWidth={1.25} />
      <p className="font-mono text-code uppercase tracking-wide text-ink-muted">Your ad appears here</p>
    </div>
  );
}

type PreviewPanelProps = {
  /** The selected done variation. */
  asset: Asset | null;
  /** Shown big when nothing is selected yet: the newest message's first variation, in whatever state it's in. */
  pending: Generation | null;
  /** Retry the pending variation when it failed. */
  onRetryPending?: () => void;
  retryingPending?: boolean;
  /** The selected variation and its done siblings from the same prompt. */
  siblings: Asset[];
  /** The selected version's line, from V1 (plan 08). Shown instead of the siblings when it has more than one version. */
  versions: Asset[];
  /** Press Edit: put the composer in edit mode on the selected version. */
  onEdit?: () => void;
  onSelect?: (assetId: string) => void;
  format: Format;
  onFormatChange?: (format: Format) => void;
  /** Show the format chips. */
  resizing: boolean;
  onResize?: () => void;
  /** The top of the panel, so phones can scroll to it. */
  anchorRef?: Ref<HTMLDivElement>;
  className?: string;
};

/** The right column: the chosen version at the chosen format, its versions or siblings, and Edit, Resize and Download. */
export function PreviewPanel({
  asset,
  pending,
  onRetryPending,
  retryingPending = false,
  siblings,
  versions,
  onEdit,
  onSelect,
  format,
  onFormatChange,
  resizing,
  onResize,
  anchorRef,
  className,
}: PreviewPanelProps) {
  const image = asset ? (format === "16:9" ? asset.fill169 : asset.full) : null;
  const canDownload = image !== null;

  let content: React.ReactNode;
  if (asset && image) {
    content = <ImageTile src={image.src} alt={image.alt} aspect={tileAspect[format]} radius="xl" sizes="(max-width: 768px) 100vw, 440px" preload />;
  } else if (asset) {
    content = <FillNeeded />;
  } else if (pending) {
    content = (
      <VariationTile
        status={pending.status}
        asset={pending.asset}
        label="Newest variation"
        size="lg"
        refunded={pending.refunded}
        onRetry={onRetryPending}
        retrying={retryingPending}
      />
    );
  } else {
    content = <EmptyPreview />;
  }

  // From 768 px the image fits the panel's height as well as its width, at its own aspect.
  const fitStyle = { "--ratio": asset ? ratio[format] : ratio["4:5"] } as CSSProperties;

  return (
    <Panel label="Preview" inset="frame" className={cn("md:min-h-0", className)}>
      <CornerFrame className="flex h-full flex-col gap-5 px-1.5 pb-6 pt-8 md:gap-6 md:pb-7 md:pl-3 md:pr-5.5 md:pt-8.5">
        <div ref={anchorRef} className="absolute -top-4 scroll-mt-4" />
        <Barcode vertical seed="admuse-preview" bars={52} className="absolute right-0.5 top-8.5 w-3.5 max-md:hidden" />
        <div className="flex min-h-0 flex-1 items-center justify-center md:[container-type:size]">
          <div style={fitStyle} className="w-full md:w-[min(100cqw,calc(100cqh*var(--ratio)))]">
            {content}
          </div>
        </div>

        {versions.length > 1 ? (
          <VersionStrip versions={versions} selectedId={asset?.id ?? null} onSelect={onSelect} />
        ) : siblings.length > 1 ? (
          <ul aria-label="Variations from this prompt" className="mx-auto grid w-full max-w-97 grid-cols-3 gap-3 md:gap-4">
            {siblings.map((sibling, index) => (
              <li key={sibling.id}>
                <VariationTile
                  status="succeeded"
                  asset={sibling}
                  label={`Variation ${index + 1}`}
                  size="sm"
                  selected={sibling.id === asset?.id}
                  onSelect={() => onSelect?.(sibling.id)}
                  sizes="120px"
                />
              </li>
            ))}
          </ul>
        ) : null}

        {resizing && asset ? (
          <ChoiceChips
            label="Format"
            options={formatOptions}
            value={format}
            onValueChange={(value) => onFormatChange?.(value as Format)}
            className="justify-center"
          />
        ) : null}

        <div className="flex flex-wrap gap-3 md:flex-nowrap md:gap-4">
          <Button size="snug" icon={Pencil} onClick={onEdit} disabled={!asset || !onEdit} className="grow">
            Edit
          </Button>
          <Button size="snug" icon={Crop} onClick={onResize} disabled={!asset} aria-expanded={resizing} className="grow">
            Resize
          </Button>
          {asset && canDownload ? (
            <a
              href={`/api/assets/${encodeURIComponent(asset.id)}/download?format=${encodeURIComponent(format)}`}
              download
              className={buttonClasses({ variant: "action", size: "snug" }, "grow")}
            >
              <Download aria-hidden className="size-4.5" strokeWidth={1.75} />
              Download
            </a>
          ) : (
            <Button variant="action" size="snug" icon={Download} disabled className="grow">
              Download
            </Button>
          )}
        </div>
      </CornerFrame>
    </Panel>
  );
}
