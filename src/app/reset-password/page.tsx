import type { Metadata } from "next";
import Link from "next/link";
import { first } from "@/lib/page-data";
import { ResetPasswordForm } from "@/components/client/auth-forms";

export const metadata: Metadata = { title: "Reset password" };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const token = first((await searchParams).token) ?? "";

  return (
    <div className="container-page flex justify-center py-12">
      <div className="card w-full max-w-lg p-6 sm:p-8">
        <h1 className="text-2xl font-semibold">Choose a new password</h1>
        <p className="mb-6 mt-1 text-sm text-muted">Use at least 10 characters with letters and numbers.</p>
        {token ? (
          <ResetPasswordForm token={token} />
        ) : (
          <p className="text-sm text-danger-600" role="alert">
            This reset link is missing or incomplete.{" "}
            <Link href="/forgot-password" className="font-medium underline">
              Request a new one
            </Link>
            .
          </p>
        )}
        <p className="mt-6 text-center text-sm text-muted">
          <Link href="/login" className="font-medium text-brand-700 hover:underline">
            Back to sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
