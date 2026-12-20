/** Each step of the 8 pt scale, drawn at the board's display size. */
const steps = [
  { value: 8, block: "size-4.5" },
  { value: 16, block: "size-7" },
  { value: 24, block: "size-10" },
  { value: 32, block: "size-13" },
  { value: 48, block: "size-19" },
];

export function SpacingScale() {
  return (
    <ul className="flex flex-1 items-end justify-between gap-3 px-2 pb-1">
      {steps.map((step) => (
        <li key={step.value} className="flex flex-col items-center gap-3">
          <span aria-hidden className={`${step.block} rounded-sm bg-mint`} />
          <span className="text-sm">{step.value}</span>
        </li>
      ))}
    </ul>
  );
}
