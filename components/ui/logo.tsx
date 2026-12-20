import { cn } from "./cn";

/** The AdMuse mark: a dot and two leaves, redrawn from the design board. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 76 40" aria-hidden className={cn("h-7.5 w-auto text-teal", className)}>
      <circle cx="15" cy="15" r="9" fill="currentColor" />
      <path d="M24 36V26C24 14 33 6 47 6V22C47 30 40 36 33 36Z" fill="currentColor" />
      <path d="M48 36V26C48 14 57 6 71 6V21C66 21 64.5 24 62.5 28C60 33.5 57 36 53 36Z" fill="currentColor" />
    </svg>
  );
}

/** The mark plus the AdMuse wordmark. markOnly hides the word, for tight spaces. */
export function Logo({ markOnly = false, className }: { markOnly?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-3", className)}>
      <LogoMark />
      <span className={cn("font-display text-wordmark font-bold", markOnly && "sr-only")}>AdMuse</span>
    </span>
  );
}
