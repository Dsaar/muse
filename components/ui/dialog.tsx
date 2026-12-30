"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { cn } from "./cn";
import { IconButton } from "./icon-button";

const sides = {
  /** A sheet from the left edge, full height. */
  left: "mr-auto h-dvh max-h-none w-[min(22rem,88vw)] border-r border-line backdrop:bg-ink/40",
  /** A centred box, for a confirmation like Delete chat (plan 13). */
  center: "m-auto max-h-[90dvh] w-[min(32rem,92vw)] rounded-2xl border border-line backdrop:bg-ink/40",
};

type DialogProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  side?: keyof typeof sides;
  className?: string;
  children: React.ReactNode;
};

/** A modal on the native <dialog>: focus stays inside, Esc and the backdrop close it. */
export function Dialog({ open, onClose, title, side = "left", className, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      // React passes a nested dialog's close event up the component tree, so a confirm
      // opened from inside this one would close it too (plan 13). Only its own close counts.
      onClose={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onClick={(event) => {
        // A click on the dialog itself, not its content, is a click on the backdrop.
        if (event.target === event.currentTarget) onClose();
      }}
      className={cn("m-0 bg-paper p-0 text-ink shadow-panel", sides[side], className)}
    >
      <div className={cn("flex h-full flex-col gap-4", side === "center" ? "p-5 md:p-6" : "p-4")}>
        <div className="flex items-center justify-between gap-3">
          <h2 id={titleId} className="font-mono text-nav uppercase text-ink-muted">
            {title}
          </h2>
          <IconButton icon={X} label="Close" onClick={onClose} />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </div>
    </dialog>
  );
}
