import Image, { type StaticImageData } from "next/image";
import { cn } from "./cn";

type ImageTileProps = {
  src: StaticImageData | string;
  alt: string;
  /** Sizes hint for next/image, so phones download a smaller file. */
  sizes?: string;
  className?: string;
};

/** A rounded photo that fills its box. Set the box size or aspect with className. */
export function ImageTile({ src, alt, sizes = "(max-width: 768px) 33vw, 140px", className }: ImageTileProps) {
  return (
    <div className={cn("relative overflow-hidden rounded-lg bg-sand", className)}>
      <Image src={src} alt={alt} fill sizes={sizes} className="object-cover" />
    </div>
  );
}
