import { SignIn } from "@clerk/nextjs";
import { Suspense } from "react";
import { authAppearance } from "@/components/auth/appearance";

export default function SignInPage() {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-130 items-center [--auth-button:--spacing(15)] [--auth-field:--spacing(14.5)] [--auth-gap:--spacing(5.5)] [--auth-social:--spacing(13.5)]">
      <Suspense>
        <SignIn appearance={authAppearance} />
      </Suspense>
    </div>
  );
}
