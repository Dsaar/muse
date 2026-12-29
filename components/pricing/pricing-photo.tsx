import Image from "next/image";
import { cn } from "@/components/ui/cn";
import { CornerFrame } from "@/components/ui/corner-frame";
import { GlowStreak } from "@/components/ui/glow-streak";
// placeholder: cropped from design
import perfume from "@/public/pricing/perfume.png";

/**
 * The cut-out bottle in a small corner frame, spilling past it as on the design.
 * The crop is 460 × 424 and the frame 379 × 308, at (48, 70) inside it, so the image
 * is placed in percentages of the frame and scales with it. The crop's cream edge
 * disappears into the page through multiply. The image comes before the frame so the
 * marks paint over it.
 */
export function PricingPhoto({ className }: { className?: string }) {
  return (
    <div className={cn("relative ml-3 aspect-379/308 w-[86%] max-w-95", className)}>
      <Image
        src={perfume}
        alt="A perfume bottle among white lilies"
        sizes="460px"
        loading="eager"
        className="absolute -left-[12.7%] -top-[22.7%] h-auto w-[121.4%] max-w-none mix-blend-multiply"
      />
      <GlowStreak angle={-50} className="-top-24 left-[60%] w-40" />
      <CornerFrame arm="sm" className="size-full" />
    </div>
  );
}
