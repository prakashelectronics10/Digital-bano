import type { MetadataRoute } from "next";
import { localePath, siteLocales, siteOrigin, type LegalPage } from "./lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteOrigin() ?? "http://localhost:3000";
  const pages: (LegalPage | undefined)[] = [undefined, "privacy", "terms"];
  return pages.flatMap((page) => siteLocales.map((locale) => ({
    url: new URL(localePath(locale, page), base).href,
    alternates: { languages: {
      en: new URL(localePath("en", page), base).href,
      hi: new URL(localePath("hi", page), base).href,
    } },
  })));
}
