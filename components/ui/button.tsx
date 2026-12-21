import Link from "next/link";
import { LoaderCircle, type LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "./cn";

export type ButtonVariant = "primary" | "action" | "secondary" | "ghost";
export type ButtonSize = "sm" | "md" | "lg";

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
  /** Tall, for the full-width New chat button. */
  lg: "h-12 gap-3 px-6 text-label",
};

export function buttonClasses(variant: ButtonVariant = "secondary", className?: string, size: ButtonSize = "md") {
  return cn(
    "focus-ring inline-flex cursor-pointer select-none items-center justify-center rounded-full",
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
  Omit<ContentProps, "children"> & { variant?: ButtonVariant; size?: ButtonSize };

export function Button({
  variant = "secondary",
  size = "md",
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
      className={buttonClasses(variant, className, size)}
      {...props}
    >
      <ButtonContent icon={icon} iconFilled={iconFilled} loading={loading}>
        {children}
      </ButtonContent>
    </button>
  );
}

type ButtonLinkProps = ComponentProps<typeof Link> &
  Omit<ContentProps, "loading" | "children"> & { variant?: ButtonVariant; size?: ButtonSize; children: React.ReactNode };

export function ButtonLink({ variant = "secondary", size = "md", icon, iconFilled, className, children, ...props }: ButtonLinkProps) {
  return (
    <Link className={buttonClasses(variant, className, size)} {...props}>
      <ButtonContent icon={icon} iconFilled={iconFilled}>
        {children}
      </ButtonContent>
    </Link>
  );
}
