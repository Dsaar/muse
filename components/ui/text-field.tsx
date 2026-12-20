import type { LucideIcon } from "lucide-react";
import { useId, type ComponentProps } from "react";
import { cn } from "./cn";

export type TextFieldProps = Omit<ComponentProps<"input">, "children"> & {
  /** Read by screen readers. The design shows no visible label. */
  label: string;
  icon?: LucideIcon;
  /** Shown below the field. With invalid, it is the error. */
  message?: string;
  invalid?: boolean;
  /** Something after the input, like the password eye toggle. */
  trailing?: React.ReactNode;
};

export function TextField({ label, icon: Icon, message, invalid, trailing, className, disabled, id, ...props }: TextFieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const messageId = `${inputId}-message`;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div
        className={cn(
          "flex h-9.5 items-center gap-3 rounded-lg border px-4 transition-colors",
          "focus-within:border-ink focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-teal/70",
          invalid ? "border-ink" : "border-line-faint hover:border-line-soft",
          disabled && "pointer-events-none opacity-50",
        )}
      >
        {Icon ? <Icon aria-hidden className="size-4.5 shrink-0 text-ink" strokeWidth={1.75} /> : null}
        <label htmlFor={inputId} className="sr-only">
          {label}
        </label>
        <input
          id={inputId}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          aria-describedby={message ? messageId : undefined}
          className="h-full min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-ink-subtle [&[type=password]]:text-body [&[type=password]]:tracking-widest"
          {...props}
        />
        {trailing}
      </div>
      {message ? (
        <p id={messageId} className={cn("px-4 text-xs", invalid ? "text-ink" : "text-ink-subtle")}>
          {message}
        </p>
      ) : null}
    </div>
  );
}
