import { redirect } from "next/navigation";
import { Suspense } from "react";
import { currentUser } from "@/lib/auth-guards";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense>
      <Gate>{children}</Gate>
    </Suspense>
  );
}

async function Gate({ children }: { children: React.ReactNode }) {
  if (await currentUser()) redirect("/dashboard");
  return children;
}