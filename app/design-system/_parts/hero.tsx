import Image from "next/image";
import { Barcode } from "@/components/ui/barcode";
import { CornerFrame } from "@/components/ui/corner-frame";
import { GlowStreak } from "@/components/ui/glow-streak";
import { TealRule } from "@/components/ui/teal-rule";
// placeholder: cropped from design board
import portrait from "@/public/design-system/hero-portrait.jpg";

const sections = ["Components", "Tokens", "Patterns", "Guidelines"];

/** The board's hairline circle and diagonals behind the title. */
function Hairlines() {
  return (
    <svg aria-hidden viewBox="0 0 600 260" fill="none" className="pointer-events-none absolute inset-y-0 left-0 h-full w-150 text-line-faint max-md:hidden">
      <circle cx="172" cy="130" r="145" stroke="currentColor" strokeWidth="1" opacity="0.6" />
      <path d="M60 270 L360 -20" stroke="currentColor" strokeWidth="1" opacity="0.5" />
      <path d="M210 270 L470 -20" stroke="currentColor" strokeWidth="1" opacity="0.35" />
    </svg>
  );
}

export function Hero() {
  return (
    <CornerFrame className="overflow-hidden px-5 py-6 md:overflow-visible md:py-1.5 md:pl-28 md:pr-20">
      <Hairlines />
      <GlowStreak className="-left-6 top-30 w-48 max-md:hidden" angle={-58} />
      <GlowStreak className="left-128 top-24 w-40 max-md:hidden" angle={-55} />

      <div className="relative grid items-center gap-6 md:grid-cols-[minmax(0,1fr)_447px_auto] md:gap-x-16">
        <div className="flex flex-col gap-4 md:gap-5">
          <h1 className="font-display text-hero-sm font-bold uppercase md:text-hero">
            Design
            <br />
            System
          </h1>
          <p className="font-mono text-tagline-sm uppercase md:text-tagline">The visual language of AdMuse</p>
        </div>

        <Image
          src={portrait}
          alt="Placeholder: a portrait with a clear visor and red eye makeup"
          priority
          sizes="(max-width: 768px) 100vw, 447px"
          className="aspect-video h-auto w-full rounded-2xl object-cover md:aspect-auto md:h-62"
        />

        <div className="flex flex-col gap-5">
          <ul className="grid grid-cols-2 gap-x-6 gap-y-3 font-mono text-nav uppercase tracking-widest md:grid-cols-1 md:gap-y-3.5">
            {sections.map((section) => (
              <li key={section}>{section}</li>
            ))}
          </ul>
          <TealRule />
        </div>
      </div>

      <Barcode vertical seed="admuse-hero" bars={46} digits="1 4 0 9 8 6 0 5 0 1 0 1 4 7" className="absolute right-2.5 top-10 h-44 w-6 max-md:hidden" />
    </CornerFrame>
  );
}
