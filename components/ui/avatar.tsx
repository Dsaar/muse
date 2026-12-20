import Image, { type StaticImageData } from "next/image";
import { cn } from "./cn";

type AvatarProps = {
  src?: StaticImageData | string;
  alt: string;
  /** Shown when there is no photo. */
  initials?: string;
  className?: string;
};

/** A round photo, or initials on mint when there is none. Size it with className. */
export function Avatar({ src, alt, initials, className }: AvatarProps) {
  return (
    <span className={cn("relative inline-flex size-13.5 shrink-0 items-center justify-center overflow-hidden rounded-full bg-mint", className)}>
      {src ? (
        <Image src={src} alt={alt} fill sizes="54px" className="object-cover" />
      ) : (
        <span aria-label={alt} className="font-display text-label font-semibold uppercase">
          {initials}
        </span>
      )}
    </span>
  );
}
