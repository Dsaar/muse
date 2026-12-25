"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { cn } from "./cn";

type Option = { value: string; label: string; disabled?: boolean };

type ChoiceChipsProps = {
  options: Option[];
  /** Names the group for screen readers. */
  label: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** Chips as wide as their words, for longer labels like "Background". Default: one fixed width, like the ratios. */
  fit?: boolean;
  className?: string;
};

/** A single choice shown as chips, like the 1:1, 4:5 and 16:9 ratios. A radio group. */
export function ChoiceChips({ options, label, value, defaultValue, onValueChange, fit = false, className }: ChoiceChipsProps) {
  const [inner, setInner] = useState(defaultValue ?? options[0]?.value);
  const selected = value ?? inner;
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  function choose(next: string) {
    setInner(next);
    onValueChange?.(next);
  }

  function onKeyDown(event: KeyboardEvent, index: number) {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    for (let i = 1; i <= options.length; i++) {
      const nextIndex = (index + step * i + options.length) % options.length;
      if (!options[nextIndex].disabled) {
        choose(options[nextIndex].value);
        refs.current[nextIndex]?.focus();
        return;
      }
    }
  }

  return (
    <div role="radiogroup" aria-label={label} className={cn("flex flex-wrap gap-4.5", className)}>
      {options.map((option, index) => {
        const isSelected = option.value === selected;
        return (
          <button
            key={option.value}
            ref={(element) => {
              refs.current[index] = element;
            }}
            type="button"
            role="radio"
            aria-checked={isSelected}
            tabIndex={isSelected ? 0 : -1}
            disabled={option.disabled}
            onClick={() => choose(option.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              "focus-ring h-7.5 cursor-pointer rounded-full font-display text-label-sm font-medium text-ink transition",
              fit ? "px-4" : "w-18.5",
              "disabled:pointer-events-none disabled:opacity-50",
              isSelected ? "bg-mint" : "border border-line-faint hover:border-line-soft hover:bg-paper",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
