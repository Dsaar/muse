import Image, { type StaticImageData } from "next/image";
import { TealRule } from "@/components/ui/teal-rule";

type AuthPhotoProps = {
  src: StaticImageData;
  alt: string;
  /** The line on the frosted card in the photo's top right. */
  caption: string;
};

/** The product photo beside the form, with a frosted caption card. Desktop only. */
export function AuthPhoto({ src, alt, caption }: AuthPhotoProps) {
  return (
    <div className="absolute inset-x-3 inset-y-6 overflow-hidden rounded-2xl bg-mint">
      <Image src={src} alt={alt} fill sizes="(min-width: 1024px) 50vw, 1px" loading="eager" placeholder="blur" className="object-cover" />
      <div className="absolute right-9 top-14 max-w-58 rounded-xl border border-white/70 bg-white/55 pb-5 pl-7.5 pr-6 pt-5.5 backdrop-blur-md">
        <p className="font-mono text-lede text-ink">{caption}</p>
        <TealRule className="mt-5 h-1 w-19.5" />
      </div>
    </div>
  );
}
