import { Barcode } from "@/components/ui/barcode";

/** The strip under the pricing page: a barcode and the page's place, as on the design. Decoration only. */
export function PricingFooter() {
  return (
    <footer className="mt-auto flex items-center justify-between gap-4 lg:px-9">
      <Barcode seed="admuse-pricing" bars={52} className="h-5 w-24 overflow-hidden sm:w-42" />
      <p className="flex shrink-0 items-center gap-5 whitespace-nowrap font-mono text-code uppercase text-ink-subtle">
        AdMuse / Pricing
        <span aria-hidden className="flex gap-1.5">
          <span className="size-2.5 bg-line-soft" />
          <span className="size-2.5 bg-line-soft" />
          <span className="size-2.5 bg-line-soft" />
        </span>
      </p>
    </footer>
  );
}
