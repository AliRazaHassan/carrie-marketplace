import { Suspense } from "react";
import type { Metadata } from "next";
import { LoginForm } from "@/components/client/login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <div className="container-page flex min-h-screen items-center justify-center py-12">
      <div className="card w-full max-w-md p-8">
        <h1 className="text-2xl font-semibold">Vendor Acquisition</h1>
        <p className="mt-2 text-sm text-muted">Admin sign-in for the Carrie vendor recruitment engine.</p>
        <div className="mt-6">
          <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
            <LoginForm />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
