import { cn } from "./cn";

/** Bar widths from a seed, so the same seed always draws the same barcode. */
function barWidths(seed: string, count: number) {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return Array.from({ length: count }, () => {
    hash = (hash * 1103515245 + 12345) >>> 0;
    return 1 + ((hash >>> 16) % 3);
  });
}

type BarcodeProps = {
  seed?: string;
  bars?: number;
  vertical?: boolean;
  /** Digits along the side, for the vertical barcode. */
  digits?: string;
  className?: string;
};

/** A decorative barcode. Hidden from screen readers. */
export function Barcode({ seed = "admuse", bars = 34, vertical = false, digits, className }: BarcodeProps) {
  const widths = barWidths(seed, bars);
  return (
    <div aria-hidden className={cn("flex gap-1.5", vertical ? "flex-row" : "flex-col", className)}>
      {vertical && digits ? (
        <div className="flex flex-col justify-between font-mono text-xs leading-none text-ink-subtle [writing-mode:vertical-rl]">
          {digits}
        </div>
      ) : null}
      <div className={cn("flex flex-1 gap-0.5", vertical ? "flex-col" : "flex-row")}>
        {widths.map((width, index) => (
          <span
            key={index}
            className="shrink-0 bg-ink-subtle"
            style={vertical ? { height: width } : { width }}
          />
        ))}
      </div>
    </div>
  );
}
