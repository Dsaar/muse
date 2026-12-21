import { useId } from "react";
import { cn } from "./cn";

const insets = {
  /** Titled panels: side padding 26 px on desktop. */
  md: "px-5 pb-5 pt-2 md:gap-6 md:px-6.5 md:pb-6 md:pt-1.5",
  /** Titled panels that are denser: 20 px. */
  sm: "px-5 pb-5 pt-2 md:gap-6 md:pb-6 md:pt-1.5",
  /** Untitled panels that hold a CornerFrame: the marks sit 14 px inside the border. */
  frame: "p-3 md:p-3.5",
};

type PanelProps = {
  /** The visible heading. Leave it out for an untitled panel and give a label instead. */
  title?: string;
  /** Names an untitled panel for screen readers. */
  label?: string;
  /** Muted text after the title, like "(8PT SYSTEM)". */
  suffix?: string;
  inset?: keyof typeof insets;
  className?: string;
  children: React.ReactNode;
};

/** A section box, titled or not. */
export function Panel({ title, label, suffix, inset = "md", className, children }: PanelProps) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={title ? titleId : undefined}
      aria-label={title ? undefined : label}
      className={cn(
        "flex flex-col rounded-xl border border-line bg-paper shadow-panel",
        title ? "gap-5" : "",
        insets[inset],
        className,
      )}
    >
      {title ? (
        <h2 id={titleId} className="font-display text-h2 font-bold uppercase">
          {title}
          {suffix ? <span className="ml-2 font-sans text-nav font-normal normal-case tracking-normal">{suffix}</span> : null}
        </h2>
      ) : null}
      {children}
    </section>
  );
}
