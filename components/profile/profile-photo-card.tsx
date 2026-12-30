"use client";

import { useUser } from "@clerk/nextjs";
import Image from "next/image";
import { Block } from "@/components/studio/skeletons";
import { cn } from "@/components/ui/cn";
import { LogoMark } from "@/components/ui/logo";
// placeholder: cropped from design. The design draws the "AdMuse Creative Profile" caption and the mark into the photo, so they come with it.
import portrait from "@/public/profile/portrait.jpg";

/**
 * The profile page's photo card (plan 13): the person's own photo from Clerk when they've
 * uploaded one (hasImage is false for Clerk's generated avatar), with the caption and mark
 * drawn over it as in the design. Without one, the placeholder crop, which carries both.
 * Read live, so a new photo in Clerk's modal shows here at once. Decorative: the identity
 * row beside it names the person.
 */
export function ProfilePhotoCard({ className }: { className?: string }) {
  const { isLoaded, user } = useUser();
  const frame = cn("relative aspect-376/448 w-full overflow-hidden rounded-2xl", className);

  if (!isLoaded) {
    return (
      <div className={frame}>
        <Block className="size-full" />
      </div>
    );
  }

  if (!user?.hasImage) {
    return (
      <div className={frame}>
        <Image src={portrait} alt="" fill sizes="376px" priority className="object-cover" />
      </div>
    );
  }

  return (
    <div className={frame}>
      <Image src={user.imageUrl} alt="" fill sizes="376px" priority className="object-cover" />
      {/* A soft shade under the caption, so white type reads on any photo. */}
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-2/5 bg-linear-to-t from-ink/55 to-transparent" />
      <p aria-hidden className="absolute bottom-4 left-5 font-display text-lede font-medium uppercase leading-snug text-white">
        AdMuse
        <br />
        Creative
        <br />
        Profile
      </p>
      <LogoMark className="absolute bottom-4 right-5 h-6 text-white" />
    </div>
  );
}
