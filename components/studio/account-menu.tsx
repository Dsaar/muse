"use client";

import { ClerkLoaded, ClerkLoading, UserButton } from "@clerk/nextjs";
import { ChevronsUpDown, UserRound } from "lucide-react";
import type { ComponentProps } from "react";
import { useHydrated } from "./use-hydrated";

type Elements = NonNullable<NonNullable<ComponentProps<typeof UserButton>["appearance"]>["elements"]>;

const popoverCard = "rounded-xl border border-line bg-paper shadow-raised";

/** The open menu, the same from both triggers. Clerk owns the items: Manage account and Sign out. */
const popover: Elements = {
  userButtonPopoverCard: popoverCard,
  userButtonPopoverMain: "bg-paper",
  userPreviewMainIdentifier: "font-medium text-ink",
  userPreviewSecondaryIdentifier: "text-ink-muted",
  userButtonPopoverActionButton: "text-sm text-ink hover:bg-mint-soft",
  userButtonPopoverActionButtonIcon: "text-ink",
  // Profile, our own item (plan 13): Clerk styles custom items apart, muted, so match its own.
  userButtonPopoverCustomItemButton: "text-sm text-ink hover:bg-mint-soft",
  userButtonPopoverActionItemButtonIcon: "text-ink",
  userButtonPopoverFooter: "bg-transparent bg-none",
};

const header: Elements = {
  ...popover,
  // Aligned to the avatar's right edge, so on a phone it would run to the screen's left edge.
  userButtonPopoverCard: `${popoverCard} max-md:w-80`,
  userButtonTrigger: "focus-ring rounded-full shadow-none transition hover:opacity-85 focus:shadow-none",
  userButtonAvatarBox: "size-11 md:size-13.5",
};

const sidebar: Elements = {
  ...popover,
  rootBox: "w-full",
  userButtonTrigger: "focus-ring w-full rounded-full shadow-none transition hover:bg-mint-soft focus:shadow-none",
  userButtonBox: "h-14 w-full flex-row-reverse justify-end gap-3 pl-2 pr-11",
  userButtonOuterIdentifier: "truncate p-0 text-sm font-medium text-ink",
  userButtonAvatarBox: "size-10",
};

/**
 * Clerk's own items, with Profile first: our page with the person's plan, usage and account
 * (plan 13). An element, not a component: Clerk finds menu items by the type of its direct
 * children, so a wrapper component would be ignored.
 */
const menuItems = (
  <UserButton.MenuItems>
    <UserButton.Link label="Profile" labelIcon={<UserRound aria-hidden className="size-4" strokeWidth={1.75} />} href="/profile" />
    <UserButton.Action label="manageAccount" />
    <UserButton.Action label="signOut" />
  </UserButton.MenuItems>
);

/**
 * The signed in user's menu. In the header it's the avatar; at the bottom of the
 * sidebar it's a row with the name. Clerk's own data, so nothing is copied to ours.
 */
export function AccountMenu({ variant }: { variant: "header" | "sidebar" }) {
  const hydrated = useHydrated();

  if (variant === "header") {
    const placeholder = <span aria-hidden className="block size-11 shrink-0 rounded-full bg-sand md:size-13.5" />;
    if (!hydrated) return placeholder;
    return (
      <>
        <ClerkLoading>{placeholder}</ClerkLoading>
        <ClerkLoaded>
          <UserButton appearance={{ elements: header }}>
            {menuItems}
          </UserButton>
        </ClerkLoaded>
      </>
    );
  }

  const placeholder = (
    <span aria-hidden className="flex h-14 items-center gap-3 pl-2">
      <span className="size-10 shrink-0 rounded-full bg-sand" />
      <span className="h-3 w-28 rounded-full bg-sand" />
    </span>
  );
  if (!hydrated) return <div className="relative">{placeholder}</div>;
  return (
    <div className="relative">
      <ClerkLoading>{placeholder}</ClerkLoading>
      <ClerkLoaded>
        <UserButton showName appearance={{ elements: sidebar }}>
          {menuItems}
        </UserButton>
        <ChevronsUpDown aria-hidden className="pointer-events-none absolute right-4 top-1/2 size-4.5 -translate-y-1/2 text-ink-muted" strokeWidth={1.75} />
      </ClerkLoaded>
    </div>
  );
}
