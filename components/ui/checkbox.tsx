import { Check } from "lucide-react";
import { useId, type ComponentProps } from "react";
import { cn } from "./cn";

type CheckboxProps = Omit<ComponentProps<"input">, "type" | "children"> & {
  children: React.ReactNode;
};

/** A native checkbox styled as a teal box with a cream check. */
export function Checkbox({ children, className, id, disabled, ...props }: CheckboxProps) {
  const autoId = useId();
  const inputId = id ?? autoId;

  return (
    <label
      htmlFor={inputId}
      className={cn(
        "inline-flex cursor-pointer items-center gap-4 text-sm font-medium text-ink",
        disabled && "pointer-events-none opacity-50",
        className,
      )}
    >
      <span className="relative inline-flex size-5.5 shrink-0">
        <input
          id={inputId}
          type="checkbox"
          disabled={disabled}
          className={cn(
            "peer size-full cursor-pointer appearance-none rounded-sm border border-line-soft bg-cream transition",
            "hover:border-ink checked:border-teal checked:bg-teal checked:hover:border-teal-deep checked:hover:bg-teal-deep",
            "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-teal/70",
          )}
          {...props}
        />
        <Check
          aria-hidden
          className="pointer-events-none absolute inset-0 m-auto size-4 text-cream opacity-0 peer-checked:opacity-100"
          strokeWidth={2.5}
        />
      </span>
      {children}
    </label>
  );
}
