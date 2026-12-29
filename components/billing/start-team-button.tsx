"use client";

import { useClerk } from "@clerk/nextjs";
import { ArrowRight } from "lucide-react";
import { Button, type ButtonSize, type ButtonVariant } from "@/components/ui/button";

type StartTeamButtonProps = {
  children: React.ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** An arrow after the label. A plain value: server components render this button. */
  arrow?: boolean;
  className?: string;
};

/**
 * Team is bought by a team's admin for the open team (plan 12). From Personal, this opens
 * Clerk's Create organization: Clerk makes the new team active with its creator as admin,
 * then comes back to /pricing, where that admin's Team button opens checkout.
 */
export function StartTeamButton({ children, variant = "outline", size = "xl", arrow = false, className }: StartTeamButtonProps) {
  const clerk = useClerk();
  return (
    <Button
      variant={variant}
      size={size}
      iconEnd={arrow ? ArrowRight : undefined}
      className={className}
      onClick={() => clerk.openCreateOrganization({ afterCreateOrganizationUrl: () => "/pricing", skipInvitationScreen: true })}
    >
      {children}
    </Button>
  );
}
