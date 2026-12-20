import { cn } from "./cn";

type GlowStreakProps = {
  /** Degrees. The board's streaks lean at about -55. */
  angle?: number;
  /** Position and size with className, for example "left-4 top-10 w-40". */
  className?: string;
};

/** A soft, blurred teal streak used as decoration. Hidden from screen readers. */
export function GlowStreak({ angle = -55, className }: GlowStreakProps) {
  return (
    <span
      aria-hidden
      className={cn(
        "pointer-events-none absolute h-4.5 w-30 rounded-full bg-linear-to-r from-transparent via-teal to-transparent blur-glow",
        className,
      )}
      style={{ rotate: `${angle}deg` }}
    />
  );
}
