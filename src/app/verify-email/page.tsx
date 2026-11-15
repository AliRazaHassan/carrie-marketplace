import type { Metadata } from "next";
import { VerifyEmailForm } from "@/components/client/verify-email-form";

export const metadata: Metadata = { title: "Verify email", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function VerifyEmailPage() {
  return (
    <div className="container-page flex justify-center py-12">
      <div className="card w-full max-w-lg space-y-4 p-6 sm:p-8">
        <h1 className="text-2xl font-semibold">Verify your email address</h1>
        <VerifyEmailForm />
      </div>
    </div>
  );
}
