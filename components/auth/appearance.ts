import type { ClerkProvider, SignIn } from "@clerk/nextjs";
import type { ComponentProps } from "react";

/*
 * How Clerk's components look. Variables point at our tokens and live on the
 * provider, so Clerk's own screens (the profile modal) match too. Element classes go
 * on each component, never on the provider, where they'd leak into the modal.
 * Clerk's styles sit in the "clerk" CSS layer (declared in globals.css), below our
 * utilities, so these classes win without !important.
 */

type ProviderAppearance = NonNullable<ComponentProps<typeof ClerkProvider>["appearance"]>;
type ComponentAppearance = NonNullable<ComponentProps<typeof SignIn>["appearance"]>;
type Localization = NonNullable<ComponentProps<typeof ClerkProvider>["localization"]>;

export const providerAppearance: ProviderAppearance = {
  cssLayerName: "clerk",
  variables: {
    colorPrimary: "var(--color-ink)",
    colorForeground: "var(--color-ink)",
    colorMutedForeground: "var(--color-ink-muted)",
    colorBackground: "var(--color-paper)",
    colorInput: "transparent",
    colorInputForeground: "var(--color-ink)",
    colorBorder: "var(--color-line-soft)",
    colorRing: "var(--color-teal)",
    colorMuted: "var(--color-sand)",
    // The design system has no red: errors are ink text with a message, like TextField.
    colorDanger: "var(--color-ink)",
    colorWarning: "var(--color-ink)",
    fontFamily: "var(--font-sans)",
    borderRadius: "var(--radius-md)",
  },
  options: {
    socialButtonsPlacement: "bottom",
    socialButtonsVariant: "blockButton",
    // First and last name are optional on this instance, and Clerk hides optional fields by default.
    showOptionalFields: true,
    // Dev only: hides the "Development mode" badge so screens compare with the design.
    unsafe_disableDevelopmentModeWarnings: true,
  },
};

export const localization: Localization = {
  formFieldInputPlaceholder__emailAddress: "Email address",
  formFieldInputPlaceholder__password: "Password",
  formFieldInputPlaceholder__signUpPassword: "Password",
  formFieldInputPlaceholder__firstName: "First name",
  formFieldInputPlaceholder__lastName: "Last name",
  dividerText: "or",
  signIn: { start: { actionText: "New to AdMuse?", actionLink: "Sign up" } },
  // Clerk Organizations are "teams" here, and the personal account is "Personal" (plan 09).
  formFieldLabel__organizationName: "Team name",
  // Labels are screen reader only (app/clerk.css), so the placeholder is what people see.
  formFieldInputPlaceholder__organizationName: "Team name",
  organizationSwitcher: {
    personalWorkspace: "Personal",
    notSelected: "No team selected",
    action__createOrganization: "Create team",
    action__manageOrganization: "Manage team",
  },
  createOrganization: { title: "Create team", formButtonSubmit: "Create team" },
  organizationProfile: {
    navbar: { title: "Team", description: "Manage your team." },
    profilePage: {
      title: "Team profile",
      dangerSection: { leaveOrganization: { title: "Leave team" }, deleteOrganization: { title: "Delete team" } },
    },
    invitePage: { title: "Invite people", subtitle: "Invite people to this team." },
  },
};

/** Sign in and sign up. Field and button heights come from the page (AuthShell sets the --auth-* variables). */
export const authAppearance: ComponentAppearance = {
  elements: {
    rootBox: "w-full",
    cardBox: "w-full max-w-none overflow-visible rounded-none border-0 bg-transparent shadow-none",
    card: "gap-6 rounded-none border-0 bg-transparent p-0 shadow-none",
    headerTitle: "font-display text-h2 font-bold text-ink",
    headerSubtitle: "text-sm text-ink-muted",
    main: "gap-(--auth-gap)",
    form: "gap-(--auth-gap)",
    formFieldRow: "gap-3",
    formFieldLabel: "sr-only",
    formFieldInput:
      "max-h-none h-(--auth-field) rounded-xl border border-line bg-transparent pr-5 text-body text-ink shadow-none placeholder:text-ink-subtle hover:border-ink focus:border-ink",
    formFieldInputShowPasswordButton: "mr-2 text-ink hover:bg-sand",
    formFieldAction: "text-body font-medium text-ink underline underline-offset-4 hover:text-ink-muted",
    formFieldErrorText: "text-sm text-ink",
    formFieldHintText: "text-sm text-ink-subtle",
    buttonArrowIcon: "hidden",
    formButtonPrimary:
      "max-h-none h-(--auth-button) rounded-full bg-ink text-lede font-normal normal-case text-cream shadow-none after:hidden hover:bg-ink-muted",
    socialButtonsBlockButton:
      "max-h-none h-(--auth-social) rounded-full border border-ink bg-transparent shadow-none hover:bg-paper",
    socialButtonsBlockButtonText: "text-body font-medium text-ink",
    socialButtonsProviderIcon: "size-6",
    dividerLine: "bg-line-faint",
    dividerText: "text-body uppercase text-ink-muted",
    footer: "bg-transparent bg-none shadow-none",
    footerAction: "flex-wrap items-center justify-center gap-x-4 gap-y-2",
    footerActionText: "whitespace-nowrap text-body text-ink-muted",
    footerActionLink:
      "inline-flex h-10.5 items-center whitespace-nowrap rounded-full bg-mint px-5 text-body font-medium text-ink no-underline hover:bg-mint-soft hover:no-underline",
    identityPreview: "rounded-full border border-line-soft px-4 py-2",
    identityPreviewText: "text-sm text-ink",
    alert: "rounded-xl border border-line-soft bg-mint-wash shadow-none",
    alertText: "text-sm text-ink",
    identityPreviewEditButton: "text-ink",
    otpCodeFieldInput: "border border-line-soft text-ink",
    formResendCodeLink: "text-ink underline underline-offset-4",
    alternativeMethodsBlockButton: "max-h-none h-12 rounded-full border border-line-soft text-ink shadow-none hover:border-ink",
    backLink: "text-ink underline underline-offset-4",
  },
};
