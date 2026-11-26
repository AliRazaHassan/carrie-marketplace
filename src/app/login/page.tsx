import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getActor } from "@/lib/auth/server";
import { first } from "@/lib/page-data";
import { getIntegration } from "@/features/integrations/service";
import { getFirebaseWebConfig } from "@/lib/firebase-config";
import { FirebaseGoogleButton } from "@/components/client/firebase-google-button";
import { LoginForm } from "@/components/client/auth-forms";

export const metadata: Metadata = { title: "Sign in" };

/**
 * Demo account panel is local-only and never includes administrator credentials.
 * Production / staging login must not expose seed passwords (audit F01).
 */
function localDemoAccounts(): { role: string; email: string; password: string; note?: string }[] | undefined {
  if (process.env.NODE_ENV === "production" || process.env.SHOW_DEMO_LOGINS !== "1") return undefined;
  const password = "DemoPass-2026!";
  return [
    { role: "Vendor", email: "jordan@peak-form.example.com", password, note: "Peak Form Co → /vendor" },
    { role: "Vendor", email: "priya@vital-roots.example.com", password, note: "Vital Roots → /vendor" },
    { role: "Customer", email: "ava@example.com", password, note: "Account → /account" },
  ];
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const next = first((await searchParams).next);
  if (await getActor()) redirect(next && next.startsWith("/") && !next.startsWith("//") ? next : "/account");

  const firebaseConfig = getFirebaseWebConfig();
  const google = await getIntegration("google_oauth");
  const googleEnabled = Boolean(google?.enabled && google.status === "CONNECTED");

  return (
    <div className="container-page flex justify-center py-12">
      <div className="card w-full max-w-lg p-6 sm:p-8">
        <h1 className="text-2xl font-semibold">Sign in</h1>
        <p className="mb-6 mt-1 text-sm text-muted">Customers, shop owners and administrators all sign in here.</p>
        {firebaseConfig && <FirebaseGoogleButton config={firebaseConfig} next={next} />}
        <LoginForm next={next} demoAccounts={localDemoAccounts()} googleEnabled={!firebaseConfig && googleEnabled} />
      </div>
    </div>
  );
}

