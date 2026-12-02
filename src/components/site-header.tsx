import { publishedContent } from "@/features/site-content/service";
import {
  APPEARANCE,
  HEADER_LINKS,
  linkFields,
  navigationLinks,
} from "@/features/site-content/schemas";
import { getActor } from "@/lib/auth/server";
import { getPageCart, getPageSettings } from "@/lib/page-data";
import { db } from "@/lib/db";
import { HeaderChrome } from "./client/header-chrome";

export async function SiteHeader() {
  const [actor, settings, cart] = await Promise.all([
    getActor(),
    getPageSettings(),
    getPageCart(),
  ]);
  const categories = await db.category.findMany({
    where: { isActive: true, parentId: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { name: true, slug: true },
    take: 8,
  });
  const [appearance, nav] = await Promise.all([
    publishedContent("appearance", APPEARANCE),
    publishedContent("navigation", linkFields(HEADER_LINKS)),
  ]);
  const storeLinks = navigationLinks(nav);
  return (
    <HeaderChrome
      brand={settings.marketplaceName}
      logoUrl={appearance.logoUrl || undefined}
      storeLinks={storeLinks}
      categories={categories}
      cartCount={cart.itemCount}
      actor={
        actor
          ? {
              name: actor.name,
              role: actor.role,
              vendorStatus: actor.vendorStatus,
            }
          : null
      }
    />
  );
}
