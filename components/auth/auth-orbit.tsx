/** The faint circle and hairline behind the auth heading, like the design system hero. Decorative. */
export function AuthOrbit() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 max-xl:hidden">
      <span className="absolute -left-6 top-16 size-142.5 rounded-full border border-line-faint/70" />
      <span className="absolute left-95 top-30 h-px w-34 origin-left -rotate-42 bg-line-faint" />
    </div>
  );
}
