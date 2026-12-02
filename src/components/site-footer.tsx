import { db } from "@/lib/db";
import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { getPageSettings } from "@/lib/page-data";
import { publishedContent } from "@/features/site-content/service";
import {
  APPEARANCE,
  FOOTER_LINKS,
  linkFields,
  navigationLinks,
} from "@/features/site-content/schemas";
import { POLICY_KINDS } from "@/lib/policies";
import { FooterShell } from "./client/footer-shell";
export async function SiteFooter() {
  const [s, a, nav, policies] = await Promise.all([
    getPageSettings(),
    publishedContent("appearance", APPEARANCE),
    publishedContent("footer", linkFields(FOOTER_LINKS)),
    db.siteDocument.count({where:{key:{in:POLICY_KINDS.map(k=>`policy.${k}`)},publishedJson:{path:"$.approved",equals:true}}}),
  ]);
  const reviewed = policies === POLICY_KINDS.length;
  return (
    <FooterShell>
      <div className="container-page grid gap-8 py-10 text-sm md:grid-cols-3">
        <div>
          <BrandLogo size="footer" src={a.logoUrl || undefined} />
          <p className="mt-3 text-muted">{s.tagline}</p>
          <a href={`mailto:${s.supportEmail}`} className="mt-3 block underline">
            {s.supportEmail}
          </a>
        </div>
        <nav aria-label="Footer links">
          <ul className="grid gap-2">
            {navigationLinks(nav).map((l) => (
              <li key={l.href}>
                <Link href={l.href}>{l.label}</Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Marketplace policies">
          <ul className="grid gap-2">
            {POLICY_KINDS.map((k) => (
              <li key={k}>
                <Link href={`/policies/${k}`} className="capitalize">
                  {k.replaceAll("-", " ")}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/vendor">Vendor dashboard</Link>
            </li>
          </ul>
        </nav>
      </div>
      <div className="border-t border-line">
        <div className="container-page flex flex-col gap-2 py-4 text-xs text-muted">
          <span>
            © {new Date().getFullYear()} {s.marketplaceName}. Payments are
            processed by our payment provider; card details never touch this
            site.
          </span>
          {!reviewed && (
            <span>Policy pages are draft templates pending owner review.</span>
          )}
        </div>
      </div>
    </FooterShell>
  );
}
