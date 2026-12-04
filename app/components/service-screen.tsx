import Link from "next/link";
import { notFound } from "next/navigation";
import { isServiceSlug, publicPages } from "../lib/public-pages";
import { servicePageCopy } from "../lib/service-page-copy";
import { localePath, localizedMetadata, type Locale } from "../lib/site";
import { publishedWebsiteContent } from "../lib/website-content-public";
import { BreadcrumbData } from "./breadcrumb-data";
import { ConsultationLink, PageIntro, PublicFrame } from "./public-screen";
import { PageLinkGrid } from "./site-page-links";
import { Icon } from "./ui-icon";

async function serviceDetails(locale: Locale, slug: string) {
  if (!isServiceSlug(slug)) notFound();
  const { services } = await publishedWebsiteContent();
  const service = services.find((item) => item.id === slug);
  if (service?.kind !== "services") notFound();

  return {
    page: `services/${slug}` as const,
    guide: servicePageCopy[slug][locale],
    offering: service[locale] ?? service.en,
  };
}

export async function serviceMetadata(locale: Locale, slug: string) {
  const { page, guide } = await serviceDetails(locale, slug);
  return localizedMetadata(locale, page, guide);
}

export async function ServiceScreen({ locale, slug }: { locale: Locale; slug: string }) {
  const { page, guide, offering } = await serviceDetails(locale, slug);
  const hi = locale === "hi";
  const parent = { page: "services" as const, label: publicPages.services[locale].label };
  return (
    <PublicFrame locale={locale} page={page}>
      <PageIntro locale={locale} title={guide.title} description={guide.description} parent={parent} />
      <article className="container route-prose">
        <section>
          <h2>{hi ? "इस सेवा में क्या शामिल हो सकता है" : "What this service can include"}</h2>
          <p>{offering.description}</p>
          {offering.features.length > 0 && <ul className="route-feature-list">
            {offering.features.map((feature, index) => <li key={index}>{feature}</li>)}
          </ul>}
        </section>
        {guide.sections.map(({ heading, text }) => (
          <section key={heading}>
            <h2>{heading}</h2>
            <p>{text}</p>
          </section>
        ))}
        <div className="route-actions">
          <ConsultationLink locale={locale} />
          <Link className="button button-secondary" href={localePath(locale, "services")}>
            {hi ? "सभी सेवाएँ देखें" : "View all services"}<Icon name="arrow-right" />
          </Link>
        </div>
      </article>
      <PageLinkGrid locale={locale} pages={["portfolio", "process", "faq"]}
        heading={hi ? "अपनी अगली योजना बनाएँ" : "Plan your next step"} />
      <BreadcrumbData locale={locale} page={page} title={guide.title} parent={parent} />
    </PublicFrame>
  );
}
