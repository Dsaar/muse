import Link from "next/link";
import { LoaderCircle, type LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "./cn";

export type ButtonVariant = "primary" | "action" | "secondary" | "ghost";
export type ButtonSize = "sm" | "md" | "snug" | "lg";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-ink text-cream hover:bg-ink-muted",
  action: "bg-yellow text-ink hover:brightness-95",
  secondary: "border border-line-soft text-ink hover:border-ink hover:bg-paper active:bg-sand",
  ghost: "bg-mint-soft text-ink hover:bg-mint",
};

const sizes: Record<ButtonSize, string> = {
  /** Small, for actions inside a tile, like Retry. */
  sm: "h-8 gap-2 px-3.5 text-label-xs",
  md: "h-9.5 gap-3 px-5 text-label",
  /** Tighter sides, for a row of several actions, like under the studio's composer. */
  snug: "h-10 gap-2.5 px-4 text-label",
  /** Tall, for the full-width New chat button. */
  lg: "h-12 gap-3 px-6 text-label",
};

export type ButtonAlign = "center" | "start";

type ButtonLook = { variant?: ButtonVariant; size?: ButtonSize; align?: ButtonAlign };

/** The button look, for elements that aren't a Button, like a download link. */
export function buttonClasses({ variant = "secondary", size = "md", align = "center" }: ButtonLook = {}, className?: string) {
  return cn(
    "focus-ring inline-flex shrink-0 cursor-pointer select-none items-center whitespace-nowrap rounded-full",
    align === "center" ? "justify-center" : "justify-start",
    "font-display font-medium uppercase transition active:translate-y-px",
    "disabled:pointer-events-none disabled:not-aria-busy:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 aria-busy:cursor-wait",
    sizes[size],
    variants[variant],
    className,
  );
}

type ContentProps = {
  icon?: LucideIcon;
  /** Fill the icon's shape, like the primary button's sparkles. */
  iconFilled?: boolean;
  loading?: boolean;
  children: React.ReactNode;
};

function ButtonContent({ icon: Icon, iconFilled, loading, children }: ContentProps) {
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
      <ButtonContent icon={icon} iconFilled={iconFilled} loading={loading}>
        {children}
      </ButtonContent>
    </button>
  );
}

type ButtonLinkProps = ComponentProps<typeof Link> &
  Omit<ContentProps, "loading" | "children"> & ButtonLook & { children: React.ReactNode };

export function ButtonLink({ variant = "secondary", size = "md", align = "center", icon, iconFilled, className, children, ...props }: ButtonLinkProps) {
  return (
    <Link className={buttonClasses({ variant, size, align }, className)} {...props}>
      <ButtonContent icon={icon} iconFilled={iconFilled}>
        {children}
      </ButtonContent>
    </Link>
  );
}
