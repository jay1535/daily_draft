
import { Suspense } from "react";

import { AuthStage } from "@/components/login-screen";
import { oauthProviders } from "@/lib/oauth";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Register",
  description: "Create a Lumina reader account.",
  path: "/register",
  noIndex: true,
});

type RegisterPageProps = {
  searchParams: Promise<{
    email?: string;
    next?: string;
  }>;
};

export default function RegisterPage({
  searchParams,
}: RegisterPageProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-svh bg-muted" />
      }
    >
      <RegisterContent searchParams={searchParams} />
    </Suspense>
  );
}

async function RegisterContent({
  searchParams,
}: RegisterPageProps) {
  const { email, next } = await searchParams;

  return (
    <AuthStage
      mode="register"
      email={email ?? ""}
      next={next}
      oauth={oauthProviders()}
    />
  );
}
