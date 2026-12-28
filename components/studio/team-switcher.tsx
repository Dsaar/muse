"use client";

import { ClerkLoaded, ClerkLoading, OrganizationSwitcher } from "@clerk/nextjs";
import { ChevronsUpDown } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/components/ui/cn";
import { useHydrated } from "./use-hydrated";

type Elements = NonNullable<NonNullable<ComponentProps<typeof OrganizationSwitcher>["appearance"]>["elements"]>;

const popoverCard = "rounded-xl border border-line bg-paper shadow-raised";

/** The open menu, the same from both triggers. Clerk owns the items: Personal, each team, invitations, Create team, Manage. */
const popover: Elements = {
  organizationSwitcherPopoverCard: `${popoverCard} max-md:w-80`,
  organizationSwitcherPopoverMain: "bg-paper",
  organizationSwitcherPopoverActionButton: "text-sm text-ink hover:bg-mint-soft",
  organizationSwitcherPopoverActionButtonIcon: "text-ink",
  organizationSwitcherPreviewButton: "hover:bg-mint-soft",
  organizationSwitcherInvitationAcceptButton: "rounded-full border border-ink bg-transparent text-ink shadow-none hover:bg-mint-soft",
  organizationSwitcherPopoverFooter: "bg-transparent bg-none",
  organizationPreviewMainIdentifier: "font-medium text-ink",
  organizationPreviewSecondaryIdentifier: "text-ink-muted",
  userPreviewMainIdentifier: "font-medium text-ink",
  userPreviewSecondaryIdentifier: "text-ink-muted",
};

/** Beside the avatar in the header, below 1280 px: the team's round mark, with its name from 1024 px. */
const header: Elements = {
  ...popover,
  organizationSwitcherTrigger:
    "focus-ring size-11 justify-center rounded-full border border-line p-0 shadow-none transition hover:bg-sand focus:shadow-none lg:h-13 lg:w-auto lg:justify-start lg:pl-1.5 lg:pr-4",
  organizationPreview: "gap-2.5",
  organizationPreviewAvatarBox: "size-8 rounded-full lg:size-9",
  organizationPreviewTextContainer: "max-lg:hidden max-w-28 truncate text-sm font-medium text-ink",
  // In Personal the trigger shows the user's own preview instead of a team's.
  userPreview: "gap-2.5",
  userPreviewAvatarBox: "size-8 rounded-full lg:size-9",
  userPreviewTextContainer: "max-lg:hidden max-w-28 truncate text-sm font-medium text-ink",
  organizationSwitcherTriggerIcon: "hidden",
};

/** At the bottom of the sidebar, right above the account row, and shaped like it. */
const sidebar: Elements = {
  ...popover,
  rootBox: "w-full",
  organizationSwitcherTrigger: "focus-ring h-14 w-full justify-start rounded-full pl-2 pr-11 shadow-none transition hover:bg-mint-soft focus:shadow-none",
  organizationPreview: "min-w-0 gap-3",
  organizationPreviewAvatarBox: "size-10 rounded-full",
  organizationPreviewTextContainer: "min-w-0 truncate text-sm font-medium text-ink",
  userPreview: "min-w-0 gap-3",
  userPreviewAvatarBox: "size-10 rounded-full",
  userPreviewTextContainer: "min-w-0 truncate text-sm font-medium text-ink",
  organizationSwitcherTriggerIcon: "hidden",
};

/*
 * Every way out of a workspace lands on /studio: the chat that was open belongs to the
 * workspace just left, so it would now be a 404 (plan 09).
 */
const studio = "/studio";

/** What shows until Clerk has loaded, sized like the real trigger so nothing moves. */
export function TeamSwitcherPlaceholder({ variant }: { variant: "header" | "sidebar" }) {
  return variant === "header" ? (
    <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-full border border-line lg:h-13 lg:w-36">
      <span className="size-8 rounded-full bg-sand lg:size-9" />
    </span>
  ) : (
    <span aria-hidden className="flex h-14 items-center gap-3 pl-2">
      <span className="size-10 shrink-0 rounded-full bg-sand" />
      <span className="h-3 w-24 rounded-full bg-sand" />
    </span>
  );
}

/**
 * Personal and the user's teams (Clerk Organizations). Creating a team, inviting people
 * (Manage → Members), accepting invitations and switching all happen in Clerk's own menu.
 * Switching changes the session's active organization, which is the workspace every
 * request reads (lib/auth.ts). Nothing about teams is stored on our side but their id.
 */
export function TeamSwitcher({ variant, className }: { variant: "header" | "sidebar"; className?: string }) {
  const hydrated = useHydrated();

  const placeholder = <TeamSwitcherPlaceholder variant={variant} />;

  const switcher = (
    <OrganizationSwitcher
      appearance={{ elements: variant === "header" ? header : sidebar }}
      afterCreateOrganizationUrl={studio}
      afterSelectOrganizationUrl={studio}
      afterSelectPersonalUrl={studio}
      afterLeaveOrganizationUrl={studio}
    />
  );

  return (
    <div className={cn("relative", variant === "sidebar" && "w-full", className)}>
      {hydrated ? (
        <>
          <ClerkLoading>{placeholder}</ClerkLoading>
          <ClerkLoaded>
            {switcher}
            {variant === "sidebar" ? (
              <ChevronsUpDown aria-hidden className="pointer-events-none absolute right-4 top-1/2 size-4.5 -translate-y-1/2 text-ink-muted" strokeWidth={1.75} />
            ) : null}
          </ClerkLoaded>
        </>
      ) : (
        placeholder
      )}
    </div>
  );
}
