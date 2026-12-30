import { useId } from "react";
import { cn } from "./cn";

const insets = {
  /** Titled panels: side padding 26 px on desktop. */
  md: "px-5 pb-5 pt-2 md:gap-6 md:px-6.5 md:pb-6 md:pt-1.5",
  /** Titled panels that are denser: 20 px. */
  sm: "px-5 pb-5 pt-2 md:gap-6 md:pb-6 md:pt-1.5",
  /** Untitled panels that hold a CornerFrame: the marks sit 14 px inside the border. */
  frame: "p-3 md:p-3.5",
  /** The profile page's boxes: 26 px top and bottom, 34 px at the sides from 768 px (plan 13). */
  lg: "px-5 py-5 md:px-8.5 md:py-6.5",
};

const radii = { xl: "rounded-xl", "2xl": "rounded-2xl" };

type PanelProps = {
  /** The visible heading. Leave it out for an untitled panel and give a label instead. */
  title?: string;
  /** Names an untitled panel for screen readers. */
  label?: string;
  /** Muted text after the title, like "(8PT SYSTEM)". */
  suffix?: string;
  inset?: keyof typeof insets;
  /** The corner radius: 16 px, or 24 px for the profile page's boxes. */
  rounded?: keyof typeof radii;
  className?: string;
  children: React.ReactNode;
};

/** A section box, titled or not. */
export function Panel({ title, label, suffix, inset = "md", rounded = "xl", className, children }: PanelProps) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={title ? titleId : undefined}
      aria-label={title ? undefined : label}
      className={cn(
        "flex flex-col border border-line bg-paper shadow-panel",
        radii[rounded],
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
