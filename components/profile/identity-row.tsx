"use client";

import { useUser } from "@clerk/nextjs";
import { CalendarDays, Pencil } from "lucide-react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Block } from "@/components/studio/skeletons";
import { useClerkScreens } from "./clerk-screens";

const since = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric" });

/**
 * The person's photo, name, email and join date, read live from Clerk (plan 13): an edit
 * in Clerk's modal shows here at once, with no reload. Nothing is copied to our database.
 */
export function IdentityRow() {
  const { isLoaded, user } = useUser();
  const screens = useClerkScreens();

  if (!isLoaded || !user) {
    return (
      <div role="status" aria-label="Loading your profile" className="flex items-center gap-6">
        <Block className="h-30 w-31 shrink-0 rounded-2xl" />
        <div className="flex flex-1 flex-col gap-3">
          <Block className="h-8 w-60" />
          <Block className="h-5 w-48" />
          <Block className="h-4 w-40" />
        </div>
      </div>
    );
  }

  const email = user.primaryEmailAddress?.emailAddress ?? "";
  const name = user.fullName?.trim() || email.split("@")[0] || "Your profile";

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-5">
      <div className="relative h-30 w-31 shrink-0">
        <Image src={user.imageUrl} alt="" fill sizes="124px" className="rounded-2xl object-cover" />
        <button
          type="button"
          onClick={screens.account}
          aria-label="Change your photo"
          title="Change your photo"
          className="focus-ring absolute -bottom-2 -right-3 inline-flex size-10 cursor-pointer items-center justify-center rounded-full border border-line bg-paper transition hover:bg-sand"
        >
          <Pencil aria-hidden className="size-4.5" strokeWidth={1.75} />
        </button>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="truncate font-display text-name font-bold">{name}</p>
        <p className="truncate text-plan">{email}</p>
        {user.createdAt ? (
          <p className="mt-1 flex items-center gap-4 text-body">
            <CalendarDays aria-hidden className="size-5 shrink-0" strokeWidth={1.75} />
            Member since {since.format(user.createdAt)}
          </p>
        ) : null}
      </div>
      <Button variant="outline" size="pill" icon={Pencil} onClick={screens.account} className="max-md:w-full md:self-end xl:mb-4">
        Edit Profile
      </Button>
    </div>
  );
}
