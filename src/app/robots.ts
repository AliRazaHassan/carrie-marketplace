import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/env";

// Read APP_URL at request time so a prebuilt archive does not keep the build host's URL.
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const base = appUrl().replace(/\/$/, "");
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin/", "/account/", "/vendor/", "/api/", "/cart", "/checkout", "/login", "/register", "/forgot-password", "/reset-password"],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
