import Image from "next/image";
import { cn } from "@/components/ui/cn";
// placeholder: cropped from design. The design draws the "AdMuse Creative Profile" caption and the mark into the photo, so they come with it.
import portrait from "@/public/profile/portrait.jpg";

/** The profile page's brand photo card (plan 13). Decorative: it says nothing about the person. */
export function ProfilePhotoCard({ className }: { className?: string }) {
  return (
    <div className={cn("relative aspect-376/448 w-full overflow-hidden rounded-2xl", className)}>
      <Image src={portrait} alt="" fill sizes="376px" priority className="object-cover" />
    </div>
  );
}
