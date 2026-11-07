import type { Metadata } from "next";
import Link from "next/link";
import { ForgotPasswordForm } from "@/components/client/auth-forms";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  return (
    <div className="container-page flex justify-center py-12">
      <div className="card w-full max-w-lg p-6 sm:p-8">
        <h1 className="text-2xl font-semibold">Forgot password</h1>
        <p className="mb-6 mt-1 text-sm text-muted">Enter your account email and we will send a reset link if it matches an account.</p>
        <ForgotPasswordForm />
        <p className="mt-6 text-center text-sm text-muted">
          <Link href="/login" className="font-medium text-brand-700 hover:underline">
            Back to sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
