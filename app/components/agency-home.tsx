import { Suspense } from "react";
import { getContactConfig } from "../lib/contact-config";
import { brandIconPath, siteCopy, siteName, siteOrigin, type Locale } from "../lib/site";
import { publishedWebsiteContent } from "../lib/website-content-public";
import { Contact } from "./contact";
import { About, Faq, Integrations, Process, Services, WebsiteTypes, WhatsAppShowcase, WhyChoose } from "./content-sections";
import { Hero, ProjectCta } from "./hero";
import { Portfolio } from "./portfolio";
import { publishedPortfolio } from "../lib/portfolio-public";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

async function PublishedFaq({ locale, content }: { locale: Locale; content: ReturnType<typeof publishedWebsiteContent> }) {
  const { faqs } = await content;
  if (!faqs.length) return null;
  const faqData = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.flatMap((entry) => {
      if (entry.kind !== "faqs") return [];
      const { question, answer } = entry[locale] ?? entry.en;
      return [{ "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer } }];
    }),
  };
  return <>
    <Faq locale={locale} items={faqs} />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqData).replace(/</g, "\\u003c") }} />
  </>;
}

async function PublishedPortfolio({ locale }: { locale: Locale }) {
  const portfolio = await publishedPortfolio();
  return <Portfolio locale={locale} initial={portfolio ?? undefined} />;
}

export function AgencyHome({ locale }: { locale: Locale }) {
  const content = publishedWebsiteContent();
  const config = getContactConfig();
  const origin = siteOrigin();
  const sameAs = [config.instagram, config.linkedin].filter(Boolean);
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: siteName,
    description: siteCopy[locale].description,
    ...(origin ? { url: origin, logo: `${origin}${brandIconPath}` } : {}),
    ...(config.email ? { email: config.email } : {}),
    ...(sameAs.length ? { sameAs } : {}),
  };
  return (
    <>
      <SiteHeader locale={locale} />
      <main id="main-content" tabIndex={-1}>
        <Hero locale={locale} />
        <Services locale={locale} content={content} />
        <WebsiteTypes locale={locale} />
        <Suspense fallback={null}><PublishedPortfolio locale={locale} /></Suspense>
        <Integrations locale={locale} content={content} />
        <WhatsAppShowcase locale={locale} />
        <WhyChoose locale={locale} />
        <Process locale={locale} />
        <About locale={locale} />
        <Suspense fallback={null}>
          <PublishedFaq locale={locale} content={content} />
        </Suspense>
        <ProjectCta locale={locale} />
        <Contact locale={locale} config={config} />
      </main>
      <SiteFooter locale={locale} config={config} home />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} />
    </>
  );
}
