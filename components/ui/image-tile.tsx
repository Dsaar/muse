import Image, { type StaticImageData } from "next/image";
import { cn } from "./cn";

const aspects = {
  /** Fill the box the parent gives it. */
  fill: "",
  square: "aspect-square",
  "9/10": "aspect-9/10",
  "4/5": "aspect-4/5",
  "16/9": "aspect-video",
};

export type ImageTileAspect = keyof typeof aspects;

type ImageTileProps = {
  src: StaticImageData | string;
  alt: string;
  /** Sizes hint for next/image, so phones download a smaller file. */
  sizes?: string;
  aspect?: ImageTileAspect;
  /** Load first, for the largest image on screen. */
  preload?: boolean;
  className?: string;
};

/** A rounded photo that covers its box. Give the box a size, or an aspect and a width. */
export function ImageTile({ src, alt, sizes = "(max-width: 768px) 33vw, 140px", aspect = "fill", preload, className }: ImageTileProps) {
  return (
    <div className={cn("relative overflow-hidden rounded-lg bg-sand", aspects[aspect], className)}>
      <Image src={src} alt={alt} fill sizes={sizes} preload={preload} className="object-cover" />
    </div>
  );
}
