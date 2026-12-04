import type { MetadataRoute } from "next";
import { publicPageIds, serviceSlugs } from "./lib/public-pages";
import { defaultSiteOrigin, legalPages, localeAlternates, localePath, siteLocales, siteOrigin, type SitePage } from "./lib/site";
import { publishedPortfolio } from "./lib/portfolio-public";
import { publishedWebsiteContent } from "./lib/website-content-public";

function sitemapImageUrl(value: unknown, base: string) {
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const url = new URL(value, base);
    if (url.protocol !== "https:" || url.username || url.password) return [];
    url.hash = "";
    // Next's sitemap serializer puts image URLs directly inside the XML element.
    return [url.href.replace(/&/g, "&amp;")];
  } catch {
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteOrigin() ?? defaultSiteOrigin;
  const absolute = (path: string) => path === "/" ? base : new URL(path, base).href;
  const [portfolio, { services }] = await Promise.all([publishedPortfolio(), publishedWebsiteContent()]);
  const visibleServices = new Set(services.map(({ id }) => id));
  const pages: (SitePage | undefined)[] = [
    undefined, ...publicPageIds, ...legalPages,
    ...serviceSlugs.filter((slug) => visibleServices.has(slug)).map((slug) => `services/${slug}` as const),
  ];
  // Original concept previews are rendered as HTML, so only published image URLs belong here.
  const portfolioImages = [...new Set(portfolio?.projects.flatMap(({ image }) => sitemapImageUrl(image.url, base)))];

  return pages.flatMap((page) => {
    const { en, hi, "x-default": fallback } = localeAlternates(page);
    return siteLocales.map((locale) => ({
      url: absolute(localePath(locale, page)),
      ...((!page || page === "portfolio") && portfolioImages.length ? { images: portfolioImages } : {}),
      alternates: { languages: { en: absolute(en), hi: absolute(hi), "x-default": absolute(fallback) } },
    }));
  });
}
