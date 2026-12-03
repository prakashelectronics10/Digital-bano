import type { MetadataRoute } from "next";
import { defaultSiteOrigin, siteOrigin } from "./lib/site";

export default function robots(): MetadataRoute.Robots {
  const origin = siteOrigin() ?? defaultSiteOrigin;
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/admin/"] },
    sitemap: `${origin}/sitemap.xml`,
  };
}
