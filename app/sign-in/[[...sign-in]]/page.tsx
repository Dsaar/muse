import { SignIn } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Suspense } from "react";
import { authAppearance } from "@/components/auth/appearance";
import { AuthPhoto } from "@/components/auth/auth-photo";
import { AuthShell } from "@/components/auth/auth-shell";
// placeholder: cropped from design
import perfume from "@/public/auth/perfume.jpg";

export const metadata: Metadata = { title: "Sign in · AdMuse" };

export default function SignInPage() {
  return (
    <AuthShell
      tag="Sign in"
      title={["Continue", "with AdMuse"]}
      subtitle={["Sign in to create, edit, and generate", "product ads with AI."]}
      photoSide="right"
      photo={<AuthPhoto src={perfume} alt="A perfume bottle among white lilies on still water" caption="Turn your products into stunning ads with AI" />}
      density="roomy"
    >
      {/* Clerk's catch-all route reads the URL, so it needs a Suspense boundary under Cache Components. */}
      <Suspense>
        <SignIn appearance={authAppearance} />
      </Suspense>
    </AuthShell>
  );
}
