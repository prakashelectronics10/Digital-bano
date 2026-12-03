import type { MetadataRoute } from "next";
import { defaultSiteOrigin, localePath, siteLocales, siteOrigin, type LegalPage } from "./lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteOrigin() ?? defaultSiteOrigin;
  const pages: (LegalPage | undefined)[] = [undefined, "privacy", "terms"];
  return pages.flatMap((page) => siteLocales.map((locale) => {
    const home = page === undefined;
    return {
      url: new URL(localePath(locale, page), base).href,
      changeFrequency: home ? "weekly" as const : "yearly" as const,
      priority: home ? 1 : 0.3,
      alternates: { languages: {
        en: new URL(localePath("en", page), base).href,
        hi: new URL(localePath("hi", page), base).href,
        "x-default": new URL(localePath("en", page), base).href,
      } },
    };
  }));
}
