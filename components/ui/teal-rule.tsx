import { cn } from "./cn";

/** A short teal gradient underline. */
export function TealRule({ className }: { className?: string }) {
  return <span aria-hidden className={cn("block h-0.75 w-20 rounded-full bg-linear-to-r from-teal via-teal-deep to-teal", className)} />;
}
