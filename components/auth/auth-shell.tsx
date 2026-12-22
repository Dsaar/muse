import { AppHeader } from "@/components/ui/app-header";
import { CornerFrame } from "@/components/ui/corner-frame";
import { Tag } from "@/components/ui/tag";
import { cn } from "@/components/ui/cn";
import { AuthOrbit } from "./auth-orbit";

/*
 * Field, gap and button heights for Clerk's form, read by components/auth/appearance.ts
 * and app/clerk.css. Sign up has more fields, so its design is tighter.
 */
const densities = {
  roomy: {
    vars: "[--auth-button:--spacing(15)] [--auth-field:--spacing(14.5)] [--auth-gap:--spacing(5.5)] [--auth-social:--spacing(13.5)]",
    title: "mt-6",
    subtitle: "mt-5",
    form: "mt-10",
  },
  compact: {
    vars: "[--auth-button:--spacing(14)] [--auth-field:--spacing(12)] [--auth-gap:--spacing(4.25)] [--auth-social:--spacing(14)]",
    title: "mt-4",
    subtitle: "mt-3",
    form: "mt-7",
  },
};

/** On phones and tablets both pages use the same comfortable sizes. */
const phoneVars = "max-lg:[--auth-button:--spacing(14)] max-lg:[--auth-field:--spacing(13)] max-lg:[--auth-gap:--spacing(5)]";

type AuthShellProps = {
  tag: string;
  /** Two lines, as the design breaks them. */
  title: [string, string];
  /** Lines as the design breaks them from 1280 px; narrower, they wrap freely. */
  subtitle: string[];
  /** The photo panel, shown beside the form from 1024 px. */
  photo: React.ReactNode;
  photoSide: "left" | "right";
  density: keyof typeof densities;
  /** Clerk's form. */
  children: React.ReactNode;
};

/**
 * The sign in and sign up page: the signed out header, then the form and the photo
 * side by side in corner frames. The first column has all four marks, the second
 * only its right pair. Below 1024 px the photo goes and the form is centred.
 */
export function AuthShell({ tag, title, subtitle, photo, photoSide, density, children }: AuthShellProps) {
  const d = densities[density];
  const photoFirst = photoSide === "left";

  const photoColumn = (
    <CornerFrame corners={photoFirst ? undefined : ["tr", "br"]} className="min-h-0 max-lg:hidden">
      {photo}
    </CornerFrame>
  );

  return (
    <div className="flex min-h-dvh flex-col gap-4 p-4 md:px-5.5 md:pb-12 md:pt-5">
      <AppHeader className="shrink-0" />
      <main
        className={cn(
          "grid flex-1 gap-5 pt-4 lg:mt-14 lg:px-9.5 lg:pt-0",
          // The design gives the photo column a little more room on sign in, the form on sign up.
          photoFirst ? "lg:grid-cols-[minmax(0,676fr)_minmax(0,654fr)]" : "lg:grid-cols-[minmax(0,632fr)_minmax(0,679fr)]",
        )}
      >
        {photoFirst ? photoColumn : null}
        <CornerFrame
          cornersLg={photoFirst ? ["tr", "br"] : undefined}
          className="isolate mx-auto w-full max-w-130 px-5 py-10 md:px-10 lg:max-w-none lg:px-9 lg:pb-7 lg:pt-12.5 xl:pl-14 xl:pr-12"
        >
          <AuthOrbit />
          <div>
            <Tag tone="mint" size="lg">
              {tag}
            </Tag>
            <h1 className={cn("font-display text-h1 font-bold text-ink xl:text-title", d.title)}>
              <span className="block">{title[0]}</span>
              <span className="block">{title[1]}</span>
            </h1>
            <p className={cn("font-mono text-body text-ink-muted xl:text-lede", d.subtitle)}>
              {subtitle.map((line, i) => (
                <span key={line} className="xl:block">
                  {i > 0 ? " " : null}
                  {line}
                </span>
              ))}
            </p>
            <div className={cn("lg:max-w-132", d.vars, phoneVars, d.form)}>{children}</div>
          </div>
        </CornerFrame>
        {photoFirst ? null : photoColumn}
      </main>
    </div>
  );
}
