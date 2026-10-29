import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getActor } from "@/lib/auth/server";
import { first } from "@/lib/page-data";
import { LoginForm } from "@/components/client/auth-forms";

export const metadata: Metadata = { title: "Sign in" };

const DEMO_PASSWORD = "DemoPass-2026!";

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const next = first((await searchParams).next);
  if (await getActor()) redirect(next && next.startsWith("/") && !next.startsWith("//") ? next : "/account");

  const adminPassword = process.env.SEED_ADMIN_PASSWORD || "AdminPass-2026!";
  const demoAccounts = [
    { role: "Admin", email: "admin@example.com", password: adminPassword, note: "Dashboard → /admin" },
    { role: "Vendor", email: "jordan@peak-form.example.com", password: DEMO_PASSWORD, note: "Peak Form Co → /vendor" },
    { role: "Vendor", email: "priya@vital-roots.example.com", password: DEMO_PASSWORD, note: "Vital Roots → /vendor" },
    { role: "Vendor", email: "maya@lotus-breath.example.com", password: DEMO_PASSWORD, note: "Lotus Breath → /vendor" },
    { role: "Vendor", email: "sam@restore-lab.example.com", password: DEMO_PASSWORD, note: "Restore Lab → /vendor" },
    { role: "Customer", email: "ava@example.com", password: DEMO_PASSWORD, note: "Account → /account" },
    { role: "Customer", email: "ben@example.com", password: DEMO_PASSWORD, note: "Account → /account" },
    { role: "Customer", email: "chloe@example.com", password: DEMO_PASSWORD, note: "Account → /account" },
  ];

  return (
    <div className="container-page flex justify-center py-12">
      <div className="card w-full max-w-lg p-6 sm:p-8">
        <h1 className="text-2xl font-semibold">Sign in</h1>
        <p className="mb-6 mt-1 text-sm text-muted">Customers, shop owners and administrators all sign in here.</p>
        <LoginForm next={next} demoAccounts={demoAccounts} />
      </div>
    </div>
  );
}
