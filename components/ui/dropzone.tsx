"use client";

import { ImagePlus, X } from "lucide-react";
import { useId, useState, type DragEvent, type Ref } from "react";
import { Button } from "./button";
import { cn } from "./cn";
import { IconButton } from "./icon-button";
import { ImageTile } from "./image-tile";

export type DropzoneRule = { types: string[]; typeNames: string; maxBytes: number };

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
  className?: string;
};

/** Drop or choose one image. Checks type and size, then shows it. Nothing leaves the browser here. */
export function Dropzone({ title, hint, rule, buttonLabel = "Choose photo", disabled, onFileChange, inputRef, className }: DropzoneProps) {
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
      <div className={cn("flex items-center gap-4 rounded-xl border border-line-faint p-3", className)}>
        {input}
        <ImageTile src={file.url} alt={`Product photo: ${file.name}`} sizes="96px" className="size-24 shrink-0" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="truncate text-sm font-medium">{file.name}</span>
          <span className="font-mono text-xs uppercase text-ink-subtle">Product photo</span>
          {error ? <span className="text-xs text-ink">{error}</span> : null}
        </div>
        <IconButton icon={X} label="Remove photo" onClick={remove} disabled={disabled} />
      </div>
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
