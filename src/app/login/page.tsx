import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getActor } from "@/lib/auth/server";
import { first } from "@/lib/page-data";
import { LoginForm } from "@/components/client/auth-forms";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const next = first((await searchParams).next);
  if (await getActor()) redirect(next && next.startsWith("/") && !next.startsWith("//") ? next : "/account");
  return (
    <div className="container-page flex justify-center py-12">
      <div className="card w-full max-w-md p-6 sm:p-8">
        <h1 className="text-2xl font-semibold">Sign in</h1>
        <p className="mb-6 mt-1 text-sm text-muted">Customers, shop owners and administrators all sign in here.</p>
        <LoginForm next={next} />
      </div>
    </div>
  );
}
