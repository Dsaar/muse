import Link from "next/link";
import { LoaderCircle, type LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "./cn";

export type ButtonVariant = "primary" | "action" | "secondary" | "outline" | "ghost";
export type ButtonSize = "sm" | "md" | "snug" | "lg" | "xl" | "pill" | "sm-pill";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-ink text-cream hover:bg-ink-muted",
  action: "bg-yellow text-ink hover:brightness-95",
  secondary: "border border-line-soft text-ink hover:border-ink hover:bg-paper active:bg-sand",
  /** An ink outline, like the pricing page's Get started (plan 11). */
  outline: "border-[1.5px] border-ink text-ink hover:bg-sand active:bg-sand",
  ghost: "bg-mint-soft text-ink hover:bg-mint",
};

/** The uppercase display label most buttons use. */
const label = "font-display font-medium uppercase";

/** Each size carries its own type, so xl can be sentence case without fighting a shared class. */
const sizes: Record<ButtonSize, string> = {
  /** Small, for actions inside a tile, like Retry. */
  sm: cn("h-8 gap-2 px-3.5 text-label-xs", label),
  md: cn("h-9.5 gap-3 px-5 text-label", label),
  /** Tighter sides, for a row of several actions, like under the studio's composer. */
  snug: cn("h-10 gap-2.5 px-4 text-label", label),
  /** Tall, for the full-width New chat button. */
  lg: cn("h-12 gap-3 px-6 text-label", label),
  /** The pricing cards' buttons: tall, sentence case, in Inter (plan 11). */
  xl: "h-14.5 gap-3 px-8 font-sans text-plan font-semibold normal-case",
  /** The profile page's sentence case buttons, like Edit Profile and Manage Plan (plan 13). */
  pill: "h-12 gap-3 px-6 font-display text-lede font-medium normal-case",
  /** The smaller sentence case button inside a row, like Change (plan 13). */
  "sm-pill": "h-9 gap-2 px-5 font-display text-body font-medium normal-case",
};

export type ButtonAlign = "center" | "start";

type ButtonLook = { variant?: ButtonVariant; size?: ButtonSize; align?: ButtonAlign };

/** The button look, for elements that aren't a Button, like a download link. */
export function buttonClasses({ variant = "secondary", size = "md", align = "center" }: ButtonLook = {}, className?: string) {
  return cn(
    "focus-ring inline-flex shrink-0 cursor-pointer select-none items-center whitespace-nowrap rounded-full",
    align === "center" ? "justify-center" : "justify-start",
    "transition active:translate-y-px",
    "disabled:pointer-events-none disabled:not-aria-busy:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 aria-busy:cursor-wait",
    sizes[size],
    variants[variant],
    className,
  );
}

type ContentProps = {
  icon?: LucideIcon;
  /** An icon after the label, like the arrow on Upgrade to Pro. */
  iconEnd?: LucideIcon;
  /** Fill the icon's shape, like the primary button's sparkles. */
  iconFilled?: boolean;
  loading?: boolean;
  children: React.ReactNode;
};

function ButtonContent({ icon: Icon, iconEnd: IconEnd, iconFilled, loading, children }: ContentProps) {
  return (
    <>
      {loading ? (
        <LoaderCircle aria-hidden className="size-4.5 animate-spin" strokeWidth={1.75} />
      ) : Icon ? (
        <Icon
          aria-hidden
          className="size-4.5"
          strokeWidth={1.75}
          fill={iconFilled ? "currentColor" : "none"}
        />
      ) : null}
      {children}
      {IconEnd ? <IconEnd aria-hidden className="size-5.5" strokeWidth={1.75} /> : null}
    </>
  );
}

type ButtonProps = ComponentProps<"button"> &
  Omit<ContentProps, "children"> & ButtonLook;

export function Button({
  variant = "secondary",
  size = "md",
  align = "center",
  icon,
  iconEnd,
  iconFilled,
  loading = false,
  disabled,
  className,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClasses({ variant, size, align }, className)}
      {...props}
    >
      <ButtonContent icon={icon} iconEnd={iconEnd} iconFilled={iconFilled} loading={loading}>
        {children}
      </ButtonContent>
    </button>
  );
}

type ButtonLinkProps = ComponentProps<typeof Link> &
  Omit<ContentProps, "loading" | "children"> & ButtonLook & { children: React.ReactNode };

export function ButtonLink({ variant = "secondary", size = "md", align = "center", icon, iconEnd, iconFilled, className, children, ...props }: ButtonLinkProps) {
  return (
    <Link className={buttonClasses({ variant, size, align }, className)} {...props}>
      <ButtonContent icon={icon} iconEnd={iconEnd} iconFilled={iconFilled}>
        {children}
      </ButtonContent>
    </Link>
  );
}
