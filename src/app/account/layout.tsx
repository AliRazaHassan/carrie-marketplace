import { requirePageActor } from "@/lib/auth/server";
import { SectionShell } from "@/components/client/section-nav";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  await requirePageActor("/account");
  return (
    <SectionShell
      title="My account"
      root="/account"
      nav={[
        { href: "/account", label: "Profile" },
        { href: "/account/orders", label: "Orders" },
        { href: "/account/addresses", label: "Addresses" },
        { href: "/account/support", label: "Support" },
      ]}
    >
      {children}
    </SectionShell>
  );
}
