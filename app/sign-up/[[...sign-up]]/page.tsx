import { SignUp } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Suspense } from "react";
import { authAppearance } from "@/components/auth/appearance";
import { AuthPhoto } from "@/components/auth/auth-photo";
import { AuthShell } from "@/components/auth/auth-shell";
// placeholder: cropped from design
import headphones from "@/public/auth/headphones.jpg";

export const metadata: Metadata = { title: "Sign up · AdMuse" };

export default function SignUpPage() {
  return (
    <AuthShell
      tag="Sign up"
      title={["Create your", "AdMuse account"]}
      subtitle={["Start creating polished product ads in minutes."]}
      photoSide="left"
      photo={<AuthPhoto src={headphones} alt="Mint and cream headphones among white lilies on still water" caption="Turn products into stunning ads" />}
      density="compact"
    >
      {/* Clerk's catch-all route reads the URL, so it needs a Suspense boundary under Cache Components. */}
      <Suspense>
        <SignUp appearance={authAppearance} />
      </Suspense>
    </AuthShell>
  );
}
