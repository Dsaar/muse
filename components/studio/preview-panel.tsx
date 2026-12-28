"use client";

import { Crop, Download, ImagePlus, LoaderCircle, Pencil, TriangleAlert, Type } from "lucide-react";
import type { CSSProperties, FormEvent, Ref } from "react";
import { Barcode } from "@/components/ui/barcode";
import { Button, buttonClasses } from "@/components/ui/button";
import { ChoiceChips } from "@/components/ui/choice-chips";
import { cn } from "@/components/ui/cn";
import { CornerFrame } from "@/components/ui/corner-frame";
import { ImageTile, type ImageTileAspect } from "@/components/ui/image-tile";
import { Panel } from "@/components/ui/panel";
import { TextField } from "@/components/ui/text-field";
import { HEADLINE_MAX_LENGTH } from "@/lib/actions/presentation";
import { actionCost } from "@/lib/plans";
import { formats, isFinal, type Asset, type Format, type Generation } from "@/lib/data/types";
import { VariationTile } from "./variation-tile";
import { VersionStrip } from "./version-strip";

const ratio: Record<Format, number> = { "1:1": 1, "4:5": 4 / 5, "16:9": 16 / 9 };
const tileAspect: Record<Format, ImageTileAspect> = { "1:1": "square", "4:5": "4/5", "16:9": "16/9" };
const formatOptions = formats.map((format) => ({ value: format, label: format }));

/** Make 16:9 (plan 10): what the panel can do about a missing 16:9 version. */
export type FillControls = {
  onMake: () => void;
  onRetry: (generationId: string) => void;
  /** Make 16:9 or Retry was pressed and the server hasn't answered yet. */
  pressing: boolean;
  /** Why Make 16:9 can't run now: another job in the chat (one at a time). */
  blocker: string | null;
  problem: string | null;
};

/**
 * The 16:9 version is a stored generative fill, made once per image (plan 10). Until it
 * exists, this box offers it (with its cost), shows it being made, or offers a Retry.
 */
function FillNeeded({ fill, controls }: { fill: Asset["fill"]; controls?: FillControls }) {
  const making = fill !== null && !isFinal(fill.status);
  const failed = fill?.status === "failed";

  let title = "16:9 needs a generative fill";
  let line = `Uses ${actionCost.fill169} credit, once for this image.`;
  if (making) {
    title = "Making the 16:9 version";
    line = "Usually under a minute. Every 16:9 view and download reuses it.";
  } else if (failed) {
    title = "Couldn't make 16:9";
    line = fill.refunded ? "Credit refunded. Try again." : "Try again.";
  }

  return (
    <div
      role="status"
      className="flex aspect-video flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line-soft bg-sand p-4 text-center"
    >
      {making ? (
        <LoaderCircle aria-hidden className="size-7 animate-spin" strokeWidth={1.5} />
      ) : failed ? (
        <TriangleAlert aria-hidden className="size-7" strokeWidth={1.5} />
      ) : (
        <Crop aria-hidden className="size-7" strokeWidth={1.5} />
      )}
      <p className="text-sm font-medium">{title}</p>
      <p className="text-xs text-ink-muted">{line}</p>
      {making ? null : failed ? (
        <Button
          size="sm"
          className="mt-1"
          onClick={() => controls?.onRetry(fill.generationId)}
          disabled={!controls || controls.blocker !== null}
          loading={controls?.pressing}
          title={controls?.blocker ?? undefined}
        >
          Retry 16:9
        </Button>
      ) : (
        <Button
          size="sm"
          variant="action"
          className="mt-1"
          onClick={controls?.onMake}
          disabled={!controls || controls.blocker !== null}
          loading={controls?.pressing}
          title={controls?.blocker ?? undefined}
        >
          Make 16:9 · {actionCost.fill169} credit
        </Button>
      )}
      {controls?.problem ? (
        <p className="text-xs text-ink">{controls.problem}</p>
      ) : !making && controls?.blocker ? (
        <p className="text-xs text-ink-muted">{controls.blocker}.</p>
      ) : null}
    </div>
  );
}

/** The headline on the selected version (plan 10): what the panel can do about it. */
export type HeadlineControls = {
  /** Saves the headline, or clears it with null. True when it was saved. */
  onSave: (headline: string | null) => Promise<boolean>;
  saving: boolean;
  problem: string | null;
};

/**
 * Type a headline, drawn on the ad in every format and download by an overlay, never
 * saved as a new image. Enter saves. Remove clears it. Keyed by the asset, so switching
 * versions starts from that version's headline.
 */
function HeadlineEditor({ asset, controls, onDone }: { asset: Asset; controls: HeadlineControls; onDone: () => void }) {
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = String(new FormData(event.currentTarget).get("headline") ?? "");
    if (await controls.onSave(text)) onDone();
  }

  async function remove() {
    if (await controls.onSave(null)) onDone();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 md:flex-row md:items-start">
      <TextField
        key={asset.id}
        name="headline"
        label="Headline"
        placeholder="Add a headline"
        defaultValue={asset.headline ?? ""}
        maxLength={HEADLINE_MAX_LENGTH}
        autoComplete="off"
        autoFocus
        invalid={controls.problem !== null}
        message={controls.problem ?? "Drawn on every size and download."}
        className="min-w-0 grow"
      />
      <div className="flex gap-3">
        <Button type="submit" variant="primary" loading={controls.saving} className="grow">
          Save
        </Button>
        {asset.headline ? (
          <Button onClick={remove} disabled={controls.saving} className="grow">
            Remove
          </Button>
        ) : null}
      </div>
    </form>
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
  /** Show the headline editor (plan 10). */
  editingHeadline?: boolean;
  onHeadline?: () => void;
  headline?: HeadlineControls;
  /** Make 16:9 and its Retry (plan 10). */
  fill?: FillControls;
  /** The top of the panel, so phones can scroll to it. */
  anchorRef?: Ref<HTMLDivElement>;
  className?: string;
};

/** The right column: the chosen version at the chosen format with its headline, its versions or siblings, and Edit, Headline, Resize and Download. */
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
  editingHeadline = false,
  onHeadline,
  headline,
  fill,
  anchorRef,
  className,
}: PreviewPanelProps) {
  const image = asset ? asset.views[format] : null;
  const canDownload = image !== null;

  let content: React.ReactNode;
  if (asset && image) {
    content = <ImageTile src={image.src} alt={image.alt} aspect={tileAspect[format]} radius="xl" sizes="(max-width: 768px) 100vw, 440px" preload />;
  } else if (asset) {
    content = <FillNeeded fill={asset.fill} controls={fill} />;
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

        {editingHeadline && asset && headline ? <HeadlineEditor asset={asset} controls={headline} onDone={() => onHeadline?.()} /> : null}

        {resizing && asset ? (
          <ChoiceChips
            label="Format"
            options={formatOptions}
            value={format}
            onValueChange={(value) => onFormatChange?.(value as Format)}
            className="justify-center"
          />
        ) : null}

        {/* A 2 × 2 grid at every width: four labeled buttons need about 540 px, more than the column has at 1440. */}
        <div className="grid grid-cols-2 gap-3 md:gap-4">
          <Button size="snug" icon={Pencil} onClick={onEdit} disabled={!asset || !onEdit} className="grow">
            Edit
          </Button>
          <Button size="snug" icon={Type} onClick={onHeadline} disabled={!asset || !onHeadline} aria-expanded={editingHeadline} className="grow">
            Headline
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
