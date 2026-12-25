"use client";

import { Plus, Send } from "lucide-react";
import { useId, useState, type KeyboardEvent } from "react";
import { cn } from "./cn";

type PromptFieldProps = {
  /** Read by screen readers. The design shows no visible label. */
  label: string;
  placeholder?: string;
  defaultValue?: string;
  maxLength?: number;
  /** Disables typing and both buttons. */
  disabled?: boolean;
  /** Disables only Send, for example while nothing can be sent yet. */
  submitDisabled?: boolean;
  /** Send works with nothing typed, for a prompt that's optional. */
  allowEmpty?: boolean;
  /** Explains a disabled Send, shown as its tooltip. */
  submitHint?: string;
  submitLabel?: string;
  attachLabel?: string;
  onAttach?: () => void;
  onSubmit?: (text: string) => void;
  onValueChange?: (text: string) => void;
  className?: string;
};

const counterFrom = 0.9;

/** The pill composer: attach, a textarea that grows to four lines, and send. Enter sends, Shift+Enter breaks the line. */
export function PromptField({
  label,
  placeholder,
  defaultValue = "",
  maxLength = 500,
  disabled = false,
  submitDisabled = false,
  allowEmpty = false,
  submitHint,
  submitLabel = "Send",
  attachLabel = "Add a product photo",
  onAttach,
  onSubmit,
  onValueChange,
  className,
}: PromptFieldProps) {
  const id = useId();
  const [text, setText] = useState(defaultValue);
  const canSend = !disabled && !submitDisabled && (allowEmpty || text.trim().length > 0);
  const showCounter = text.length >= maxLength * counterFrom;

  function change(next: string) {
    setText(next);
    onValueChange?.(next);
  }

  function send() {
    if (canSend) onSubmit?.(text.trim());
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send();
    }
  }

  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <div
        className={cn(
          "flex min-h-12.5 items-end gap-1 rounded-2xl border border-line px-1.5 py-1.5 transition-colors",
          "focus-within:border-ink focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-teal/70",
          disabled && "pointer-events-none opacity-50",
        )}
      >
        <button
          type="button"
          aria-label={attachLabel}
          title={attachLabel}
          disabled={disabled || !onAttach}
          onClick={onAttach}
          className="focus-ring inline-flex size-9.5 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink transition hover:bg-sand disabled:cursor-default disabled:hover:bg-transparent"
        >
          <Plus aria-hidden className="size-6" strokeWidth={1.5} />
        </button>
        <label htmlFor={id} className="sr-only">
          {label}
        </label>
        <textarea
          id={id}
          rows={1}
          value={text}
          maxLength={maxLength}
          disabled={disabled}
          placeholder={placeholder}
          onChange={(event) => change(event.target.value)}
          onKeyDown={onKeyDown}
          className="field-sizing-content max-h-32 min-w-0 flex-1 resize-none self-center bg-transparent px-3 py-1.5 text-body text-ink outline-none placeholder:text-ink-subtle"
        />
        <button
          type="button"
          aria-label={submitLabel}
          title={submitDisabled && submitHint ? submitHint : submitLabel}
          disabled={!canSend}
          onClick={send}
          className="focus-ring inline-flex size-9.5 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink transition hover:bg-sand disabled:cursor-default disabled:text-ink-subtle disabled:hover:bg-transparent"
        >
          <Send aria-hidden className="size-5.5" strokeWidth={1.5} />
        </button>
      </div>
      {showCounter ? (
        <p aria-live="polite" className="self-end px-4 font-mono text-xs text-ink-subtle">
          {text.length}/{maxLength}
        </p>
      ) : null}
    </div>
  );
}
