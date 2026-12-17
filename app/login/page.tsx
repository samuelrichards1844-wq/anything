import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginFlow } from "@/components/auth/LoginFlow";

export const metadata: Metadata = { title: "Log in · Celeray" };

export default function LoginPage() {
  return (
    <Suspense>
      <LoginFlow />
    </Suspense>
  );
}
