import { cn } from "@/components/ui/cn";

type SwatchProps = {
  name: string;
  hex: string;
  /** A token utility, like "bg-mint". */
  fill: string;
  bordered?: boolean;
};

export function Swatch({ name, hex, fill, bordered }: SwatchProps) {
  return (
    <figure className="flex flex-col gap-2">
      <span aria-hidden className={cn("h-20 w-full rounded-lg", fill, bordered && "border border-line-soft")} />
      <figcaption className="flex flex-col gap-0.5 px-2">
        <span className="text-body font-semibold leading-tight">{name}</span>
        <span className="font-mono text-code text-ink-muted">{hex}</span>
      </figcaption>
    </figure>
  );
}
