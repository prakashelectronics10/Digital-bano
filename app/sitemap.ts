import type { MetadataRoute } from "next";
import { defaultSiteOrigin, localePath, siteLocales, siteOrigin, type LegalPage } from "./lib/site";
import { websitePortfolioConcepts } from "./lib/portfolio";
import { publishedPortfolio } from "./lib/portfolio-public";

function canonicalUrl(base: string, locale: "en" | "hi", page?: LegalPage) {
  const path = localePath(locale, page);
  return path === "/" ? base : new URL(path, base).href;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteOrigin() ?? defaultSiteOrigin;
  const pages: (LegalPage | undefined)[] = [undefined, "privacy", "terms"];
  const portfolio = await publishedPortfolio();
  const portfolioImages = portfolio
    ? websitePortfolioConcepts().filter(({ id }) => !portfolio.hiddenConceptIds?.includes(id))
      .map(({ image }) => new URL(image.url, base).href)
    : [];
  return pages.flatMap((page) => siteLocales.map((locale) => {
    const home = page === undefined;
    return {
      url: canonicalUrl(base, locale, page),
      changeFrequency: home ? "weekly" as const : "yearly" as const,
      priority: home ? 1 : 0.3,
      ...(home ? { images: portfolioImages } : {}),
      alternates: { languages: {
        en: canonicalUrl(base, "en", page),
        hi: canonicalUrl(base, "hi", page),
        "x-default": canonicalUrl(base, "en", page),
      } },
    };
  }));
}
