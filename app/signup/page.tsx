import type { Metadata } from "next";
import { Suspense } from "react";
import { SignupFlow } from "@/components/auth/SignupFlow";

export const metadata: Metadata = { title: "Create your account · Celeray" };

export default function SignupPage() {
  return (
    <Suspense>
      <SignupFlow />
    </Suspense>
  );
}
