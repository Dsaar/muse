import Image, { type StaticImageData } from "next/image";
import type { LucideIcon } from "lucide-react";
import { cn } from "./cn";

const tones = {
  mint: "bg-mint",
  /** A raised paper disc, like the assistant's avatar. */
  paper: "border border-line-faint bg-paper shadow-raised",
};

type AvatarProps = {
  src?: StaticImageData | string;
  alt: string;
  /** Shown when there is no photo. */
  initials?: string;
  /** Shown when there is no photo, in place of initials. */
  icon?: LucideIcon;
  /** Anything else to show in the circle, like the logo mark. Decorative. */
  children?: React.ReactNode;
  tone?: keyof typeof tones;
  className?: string;
};

/** A round photo, or an icon, mark or initials on a disc. Size it with className. */
export function Avatar({ src, alt, initials, icon: Icon, children, tone = "mint", className }: AvatarProps) {
  return (
    <span
      role={src ? undefined : "img"}
      aria-label={src ? undefined : alt}
      className={cn("relative inline-flex size-13.5 shrink-0 items-center justify-center overflow-hidden rounded-full", tones[tone], className)}
    >
      {src ? (
        <Image src={src} alt={alt} fill sizes="54px" className="object-cover" />
      ) : Icon ? (
        <Icon aria-hidden className="size-1/2" strokeWidth={1.5} />
      ) : children ? (
        children
      ) : (
        <span aria-hidden className="font-display text-label font-semibold uppercase">
          {initials}
        </span>
      )}
    </span>
  );
}
