import Link from "next/link";
import { getPageSettings } from "@/lib/page-data";

export async function SiteFooter() {
  const s = await getPageSettings();
  return (
    <footer className="mt-16 border-t border-line bg-sand/50">
      <div className="container-page grid gap-8 py-10 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <div className="text-base font-semibold text-brand-800" style={{ fontFamily: "var(--font-display)" }}>{s.marketplaceName}</div>
          <p className="mt-2 text-muted">{s.tagline}</p>
        </div>
        <div>
          <div className="font-semibold">Shop</div>
          <ul className="mt-2 space-y-1.5 text-muted">
            <li><Link href="/products" className="hover:text-ink">All products</Link></li>
            <li><Link href="/vendors" className="hover:text-ink">Shops</Link></li>
            <li><Link href="/cart" className="hover:text-ink">Cart</Link></li>
          </ul>
        </div>
        <div>
          <div className="font-semibold">Sell</div>
          <ul className="mt-2 space-y-1.5 text-muted">
            <li><Link href="/sell" className="hover:text-ink">Apply to sell</Link></li>
            <li><Link href="/vendor" className="hover:text-ink">Vendor dashboard</Link></li>
          </ul>
        </div>
        <div>
          <div className="font-semibold">Help</div>
          <ul className="mt-2 space-y-1.5 text-muted">
            <li><Link href="/support" className="hover:text-ink">Contact support</Link></li>
            <li><Link href="/policies/shipping" className="hover:text-ink">Shipping policy</Link></li>
            <li><Link href="/policies/returns" className="hover:text-ink">Returns policy</Link></li>
            <li><Link href="/policies/terms" className="hover:text-ink">Terms & privacy</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-line">
        <div className="container-page py-4 text-xs text-muted">© {new Date().getFullYear()} {s.marketplaceName}. Payments are processed by our payment provider; card details never touch this site.</div>
      </div>
    </footer>
  );
}
