import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getActor } from "@/lib/auth/server";
import { first } from "@/lib/page-data";
import { getFirebaseWebConfig } from "@/lib/firebase-config";
import { FirebaseGoogleButton } from "@/components/client/firebase-google-button";
import { RegisterForm } from "@/components/client/auth-forms";

export const metadata: Metadata = { title: "Create account" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (await getActor()) redirect("/account");
  const next = first((await searchParams).next);
  const firebaseConfig = getFirebaseWebConfig();
  return (
    <div className="container-page flex justify-center py-12">
      <div className="card w-full max-w-md p-6 sm:p-8">
        <h1 className="text-2xl font-semibold">Create your account</h1>
        <p className="mb-6 mt-1 text-sm text-muted">Want to sell instead? <Link href="/sell" className="font-medium text-brand-700 hover:underline">Apply as a vendor</Link>.</p>
        {firebaseConfig && <FirebaseGoogleButton config={firebaseConfig} next={next} />}
        <RegisterForm next={next} />
      </div>
    </div>
  );
}

