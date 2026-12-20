import { useId } from "react";
import { cn } from "./cn";

type PanelProps = {
  title: string;
  /** Muted text after the title, like "(8PT SYSTEM)". */
  suffix?: string;
  className?: string;
  children: React.ReactNode;
};

/** A titled section box. */
export function Panel({ title, suffix, className, children }: PanelProps) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className={cn("flex flex-col gap-5 rounded-xl border border-line bg-paper px-5 pb-5 pt-3 shadow-panel md:px-6.5 md:pb-6", className)}
    >
      <h2 id={titleId} className="font-display text-h2 font-bold uppercase">
        {title}
        {suffix ? <span className="ml-2 font-mono text-nav font-normal tracking-normal">{suffix}</span> : null}
      </h2>
      {children}
    </section>
  );
}
