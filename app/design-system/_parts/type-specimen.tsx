const samples = [
  { label: "H1 Headline", spec: "48 / Bold", className: "whitespace-nowrap font-display text-h1 font-bold uppercase" },
  { label: "H2 Subhead", spec: "24 / Semibold", className: "font-display text-h2 font-semibold uppercase" },
  { label: "Body Text", spec: "16 / Regular", className: "text-body" },
];

export function TypeSpecimen() {
  return (
    <div className="flex flex-col gap-6 md:flex-row md:items-center md:gap-6">
      <p aria-hidden className="font-display text-specimen font-bold md:pl-1">
        Aa
      </p>

      <div className="flex flex-col justify-center gap-6 border-line-faint max-md:border-t max-md:pt-6 md:self-stretch md:border-l md:pl-6">
        <div className="flex flex-col gap-1">
          <p className="text-body">
            <span className="font-semibold">Chakra Petch</span> (Display)
          </p>
          <p className="text-xs text-ink-muted">Bold for headlines and key sections</p>
        </div>
        <div className="flex flex-col gap-1">
          <p className="text-body">Inter (Body)</p>
          <p className="text-xs text-ink-muted">Clean, readable, and versatile for UI and content</p>
        </div>
      </div>

      <div className="flex flex-col gap-1.5 border-line-faint max-md:border-t max-md:pt-6 md:self-stretch md:border-l md:pl-6">
        {samples.map((sample) => (
          <div key={sample.label} className="flex flex-col">
            <p className={sample.className}>{sample.label}</p>
            <p className="text-xs text-ink-muted">{sample.spec}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
