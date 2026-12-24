"use client";

import { ImagePlus, X } from "lucide-react";
import { useId, useState, type DragEvent, type ReactNode, type Ref } from "react";
import { Button } from "./button";
import { cn } from "./cn";
import { IconButton } from "./icon-button";
import { ImageTile } from "./image-tile";

export type DropzoneRule = { types: string[]; typeNames: string; maxBytes: number };

/** Where the chosen file is on its way. The dropzone shows it; whoever moves the file sets it. */
export type DropzoneStatus = { state: "uploading"; percent: number } | { state: "ready" } | { state: "error"; message: string };

/** Why a file can't be used, or null when it can. */
export function checkFile(file: File, rule: DropzoneRule): string | null {
  if (!rule.types.includes(file.type)) return `Use a ${rule.typeNames} file.`;
  if (file.size > rule.maxBytes) return `Use a file up to ${Math.round(rule.maxBytes / 1024 / 1024)} MB.`;
  return null;
}

type DropzoneProps = {
  title: string;
  /** The rule in words, like "JPG, PNG or WebP, up to 10 MB". */
  hint: string;
  rule: DropzoneRule;
  buttonLabel?: string;
  disabled?: boolean;
  /** Called with the accepted file, or null when it's removed. */
  onFileChange?: (file: File | null) => void;
  /** The hidden file input, so another button (like the composer's Plus) can open the picker. */
  inputRef?: Ref<HTMLInputElement>;
  /** The chosen file's progress, from whoever uploads it. */
  status?: DropzoneStatus;
  /** Shown as Try again when the status is an error. */
  onRetry?: () => void;
  className?: string;
};

type DropzoneFileProps = {
  name: string;
  /** A local preview URL (blob:) or an image path. */
  url: string;
  status?: DropzoneStatus;
  /** A check the dropzone made itself, like a wrong file type. */
  problem?: string | null;
  onRetry?: () => void;
  onRemove?: () => void;
  disabled?: boolean;
  /** The hidden input, so a new file can replace this one. */
  input?: ReactNode;
  className?: string;
};

function statusLabel(status: DropzoneStatus | undefined) {
  if (!status) return "Product photo";
  if (status.state === "uploading") return `Uploading · ${status.percent}%`;
  if (status.state === "ready") return "Product photo · Ready";
  return "Product photo";
}

/** The chosen file: its preview, its name, and where its upload is. */
export function DropzoneFile({ name, url, status, problem, onRetry, onRemove, disabled, input, className }: DropzoneFileProps) {
  const message = status?.state === "error" ? status.message : problem;
  return (
    <div className={cn("flex items-center gap-4 rounded-xl border p-3", status?.state === "error" ? "border-ink" : "border-line-faint", className)}>
      {input}
      <ImageTile src={url} alt={`Product photo: ${name}`} sizes="96px" className="size-24 shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="truncate text-sm font-medium">{name}</span>
        <span className="font-mono text-xs uppercase text-ink-subtle" aria-live="polite">
          {statusLabel(status)}
        </span>
        {status?.state === "uploading" ? (
          <span
            role="progressbar"
            aria-label="Upload progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={status.percent}
            className="h-1 w-full max-w-48 overflow-hidden rounded-full bg-line-faint"
          >
            <span className="block h-full bg-ink transition-[width]" style={{ width: `${status.percent}%` }} />
          </span>
        ) : null}
        {message ? (
          <span role="alert" className="text-xs font-medium text-ink">
            {message}
          </span>
        ) : null}
        {status?.state === "error" && onRetry ? (
          <Button size="sm" onClick={onRetry} disabled={disabled} className="mt-1 self-start">
            Try again
          </Button>
        ) : null}
      </div>
      {onRemove ? <IconButton icon={X} label="Remove photo" onClick={onRemove} disabled={disabled} /> : null}
    </div>
  );
}

/**
 * Drop or choose one image. Checks type and size, then shows it. The dropzone itself
 * sends nothing anywhere: whoever handles onFileChange moves the file and reports back
 * through status.
 */
export function Dropzone({ title, hint, rule, buttonLabel = "Choose photo", disabled, onFileChange, inputRef, status, onRetry, className }: DropzoneProps) {
  const id = useId();
  const [file, setFile] = useState<{ name: string; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  // Free the old preview when it's replaced or removed. Not on unmount: Next hides
  // routes under <Activity>, which runs cleanups, and the preview must survive that.
  function show(next: { name: string; url: string } | null) {
    if (file) URL.revokeObjectURL(file.url);
    setFile(next);
  }

  function accept(next: File | undefined) {
    if (!next) return;
    const problem = checkFile(next, rule);
    setError(problem);
    if (problem) return;
    show({ name: next.name, url: URL.createObjectURL(next) });
    onFileChange?.(next);
  }

  function remove() {
    show(null);
    setError(null);
    onFileChange?.(null);
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    if (!disabled) accept(event.dataTransfer.files[0]);
  }

  const input = (
    <input
      id={id}
      ref={inputRef}
      type="file"
      accept={rule.types.join(",")}
      disabled={disabled}
      className="sr-only"
      tabIndex={-1}
      onChange={(event) => {
        accept(event.target.files?.[0]);
        event.target.value = "";
      }}
    />
  );

  if (file) {
    return (
      <DropzoneFile
        name={file.name}
        url={file.url}
        status={status}
        problem={error}
        onRetry={onRetry}
        onRemove={remove}
        disabled={disabled}
        input={input}
        className={className}
      />
    );
  }

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
      className={cn(
        "relative flex items-center gap-4 rounded-xl border border-dashed p-4 transition-colors md:gap-5 md:p-5",
        dragging ? "border-ink bg-mint-soft" : error ? "border-ink" : "border-line-soft",
        disabled && "pointer-events-none opacity-50",
        className,
      )}
    >
      {input}
      <span className="flex size-14 shrink-0 items-center justify-center rounded-lg bg-mint">
        <ImagePlus aria-hidden className="size-7" strokeWidth={1.5} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-body font-semibold leading-tight">{title}</span>
        <span className="text-xs text-ink-muted">{hint}</span>
        {error ? (
          <span role="alert" className="text-xs font-medium text-ink">
            {error}
          </span>
        ) : null}
      </div>
      <Button
        size="sm"
        disabled={disabled}
        className="max-sm:hidden"
        onClick={() => (document.getElementById(id) as HTMLInputElement | null)?.click()}
      >
        {buttonLabel}
      </Button>
      <label htmlFor={id} className="focus-ring absolute inset-0 cursor-pointer rounded-xl sm:hidden">
        <span className="sr-only">{buttonLabel}</span>
      </label>
    </div>
  );
}
