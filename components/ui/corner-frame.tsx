import { cn } from "./cn";

const arms = {
  sm: "size-5 border-[2.5px]",
  md: "size-6.5 border-2",
};

export type Corner = "tl" | "tr" | "bl" | "br";

const cornerClasses: Record<Corner, string> = {
  tl: "left-0 top-0 rounded-tl-md border-b-0 border-r-0",
  tr: "right-0 top-0 rounded-tr-md border-b-0 border-l-0",
  bl: "bottom-0 left-0 rounded-bl-md border-r-0 border-t-0",
  br: "bottom-0 right-0 rounded-br-md border-l-0 border-t-0",
};

const allCorners: Corner[] = ["tl", "tr", "bl", "br"];

type CornerFrameProps = {
  arm?: keyof typeof arms;
  /** Which marks to draw. Leave one out where something else sits in that corner. */
  corners?: Corner[];
  /** Which of those marks stay from 1024 px up, when a neighbour draws the others. Default: all. */
  cornersLg?: Corner[];
  className?: string;
  children?: React.ReactNode;
};

/** L-shaped corner marks around its children, like a camera viewfinder. */
export function CornerFrame({ arm = "md", corners = allCorners, cornersLg, className, children }: CornerFrameProps) {
  return (
    <div className={cn("relative", className)}>
      {corners.map((corner) => (
        <span
          key={corner}
          aria-hidden
          className={cn(
            "pointer-events-none absolute border-ink",
            arms[arm],
            cornerClasses[corner],
            cornersLg && !cornersLg.includes(corner) && "lg:hidden",
          )}
        />
      ))}
      {children}
    </div>
  );
}
