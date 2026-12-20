import { useId } from "react";
import { cn } from "./cn";

type PanelProps = {
  title: string;
  /** Muted text after the title, like "(8PT SYSTEM)". */
  suffix?: string;
  /** Side padding on desktop: md is 26 px, sm is 20 px for denser panels. */
  inset?: "md" | "sm";
  className?: string;
  children: React.ReactNode;
};

/** A titled section box. */
export function Panel({ title, suffix, inset = "md", className, children }: PanelProps) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        "flex flex-col gap-5 rounded-xl border border-line bg-paper px-5 pb-5 pt-2 shadow-panel md:gap-6 md:pb-6 md:pt-1.5",
        inset === "md" ? "md:px-6.5" : "md:px-5",
        className,
      )}
    >
      <h2 id={titleId} className="font-display text-h2 font-bold uppercase">
        {title}
        {suffix ? <span className="ml-2 font-sans text-nav font-normal normal-case tracking-normal">{suffix}</span> : null}
      </h2>
      {children}
    </section>
  );
}
