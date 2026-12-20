"use client";

import { Eye, EyeOff, Lock } from "lucide-react";
import { useState } from "react";
import { TextField, type TextFieldProps } from "./text-field";

type PasswordFieldProps = Omit<TextFieldProps, "type" | "trailing" | "icon">;

export function PasswordField({ disabled, ...props }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;

  return (
    <TextField
      {...props}
      disabled={disabled}
      icon={Lock}
      type={visible ? "text" : "password"}
      trailing={
        <button
          type="button"
          disabled={disabled}
          aria-label="Show password"
          aria-pressed={visible}
          onClick={() => setVisible((v) => !v)}
          className="focus-ring -mr-1 inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink hover:bg-sand"
        >
          <Icon aria-hidden className="size-5" strokeWidth={1.75} />
        </button>
      }
    />
  );
}
