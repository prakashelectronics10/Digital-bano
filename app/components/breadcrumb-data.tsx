import { defaultSiteOrigin, localePath, siteOrigin, type Locale, type SitePage } from "../lib/site";

export function BreadcrumbData({ locale, page, title, parent }: {
  locale: Locale;
  page: SitePage;
  title: string;
  parent?: { page: SitePage; label: string };
}) {
  const origin = siteOrigin() ?? defaultSiteOrigin;
  const crumbs = [
    { name: locale === "hi" ? "होम" : "Home", path: localePath(locale) },
    ...(parent ? [{ name: parent.label, path: localePath(locale, parent.page) }] : []),
    { name: title, path: localePath(locale, page) },
  ];
  const data = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map(({ name, path }, index) => ({
      "@type": "ListItem", position: index + 1, name, item: new URL(path, origin).href,
    })),
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
