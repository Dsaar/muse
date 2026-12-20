import { cn } from "./cn";

const arms = {
  sm: "size-5 border-[2.5px]",
  md: "size-6.5 border-2",
};

const corners = [
  "left-0 top-0 rounded-tl-md border-b-0 border-r-0",
  "right-0 top-0 rounded-tr-md border-b-0 border-l-0",
  "bottom-0 left-0 rounded-bl-md border-r-0 border-t-0",
  "bottom-0 right-0 rounded-br-md border-l-0 border-t-0",
];

type CornerFrameProps = {
  arm?: keyof typeof arms;
  className?: string;
  children?: React.ReactNode;
};

/** Four L-shaped corner marks around its children, like a camera viewfinder. */
export function CornerFrame({ arm = "md", className, children }: CornerFrameProps) {
  return (
    <div className={cn("relative", className)}>
      {corners.map((corner) => (
        <span key={corner} aria-hidden className={cn("pointer-events-none absolute border-ink", arms[arm], corner)} />
      ))}
      {children}
    </div>
  );
}
