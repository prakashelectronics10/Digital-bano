import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { getContactConfig } from "../lib/contact-config";
import { publicPageIds, publicPages, type PublicPage } from "../lib/public-pages";
import { localePath, siteCopy, type Locale, type SitePage } from "../lib/site";
import { publishedWebsiteContent } from "../lib/website-content-public";
import { PublishedFaq, PublishedPortfolio } from "./agency-home";
import { BreadcrumbData } from "./breadcrumb-data";
import { About, Integrations, Process, Services, WebsiteTypes, WhatsAppShowcase, WhyChoose } from "./content-sections";
import { Contact } from "./contact";
import { PageBreadcrumb, PageLinkGrid } from "./site-page-links";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";
import { Icon } from "./ui-icon";

export function PublicFrame({ locale, page, children }: { locale: Locale; page: SitePage; children: ReactNode }) {
  return (
    <>
      <SiteHeader locale={locale} page={page} />
      <main id="main-content" tabIndex={-1}>{children}</main>
      <SiteFooter locale={locale} config={getContactConfig()} />
    </>
  );
}

export function PageIntro({ locale, title, description, parent }: {
  locale: Locale;
  title: string;
  description: string;
  parent?: { page: SitePage; label: string };
}) {
  return (
    <div className="route-intro">
      <div className="container">
        <PageBreadcrumb locale={locale} title={title} parent={parent} />
        <h1 className="section-title">{title}</h1>
        <p className="section-copy">{description}</p>
      </div>
    </div>
  );
}

export function ConsultationLink({ locale }: { locale: Locale }) {
  return (
    <Link className="button button-primary" href={`${localePath(locale, "contact")}#consultation`}>
      {siteCopy[locale].consult}<Icon name="arrow-up-right" />
    </Link>
  );
}

const relatedPages: Record<PublicPage, PublicPage[]> = {
  "learn-more": [],
  services: ["portfolio", "process", "contact"],
  portfolio: ["services", "process", "contact"],
  integrations: ["services", "portfolio", "contact"],
  about: ["portfolio", "process", "contact"],
  process: ["services", "faq", "contact"],
  faq: ["services", "process", "contact"],
  contact: ["faq", "process"],
};

function LearnMore({ locale }: { locale: Locale }) {
  const hi = locale === "hi";
  return (
    <>
      <div className="container route-prose">
        <section>
          <h2>{hi ? "पहली बातचीत के लिए क्या तैयार रखें?" : "What to bring to a first conversation"}</h2>
          <p>{hi
            ? "बताएँ कि प्रोजेक्ट किसके लिए है, आज सबसे बड़ी समस्या क्या है और आप उसे कैसे हल होते देखना चाहते हैं। अगर आपके पास मौजूदा वेबसाइट, ऐप या काम का कोई नमूना है, उसका लिंक साझा करें।"
            : "Tell us who the project serves, what is getting in their way today, and what a successful result would look like. If you have an existing website, app or example workflow, share a link so we can discuss it together."}</p>
        </section>
        <div className="route-actions"><ConsultationLink locale={locale} /></div>
      </div>
      <PageLinkGrid locale={locale} pages={publicPageIds.filter((page) => page !== "learn-more")}
        heading={hi ? "अपनी ज़रूरत के लिए सही पेज चुनें" : "Find the right page for your project"} />
    </>
  );
}

function BookingQuestions({ locale }: { locale: Locale }) {
  const hi = locale === "hi";
  return (
    <div className="container route-prose">
      <section>
        <h2>{hi ? "अपॉइंटमेंट की पुष्टि कब होती है?" : "When is my appointment confirmed?"}</h2>
        <p>{hi
          ? "उपलब्ध समय चुनकर फ़ॉर्म भेजने से परामर्श का अनुरोध बनता है। टीम के अनुरोध स्वीकार करने पर आपके दिए हुए ईमेल पते पर पुष्टि भेजी जाती है।"
          : "Choose an available time and submit the consultation form. The team reviews your request and sends confirmation to the address you provided after accepting it."}</p>
      </section>
      <section>
        <h2>{hi ? "अगर चुने हुए समय पर बात नहीं कर पाऊँ तो?" : "What if I cannot make the requested time?"}</h2>
        <p>{hi
          ? "हमसे संपर्क करते समय अपना अपॉइंटमेंट रेफ़रेंस बताएँ, अगर वह उपलब्ध है। अगली बातचीत के लिए आप संपर्क पेज से नया समय भी अनुरोध कर सकते हैं।"
          : "Contact us with the appointment reference if you have it. You can use the contact page to request another time for the consultation."}</p>
      </section>
    </div>
  );
}

function PublicPageBody({ locale, page }: { locale: Locale; page: PublicPage }) {
  const contactHref = localePath(locale, "contact");
  switch (page) {
    case "learn-more":
      return <LearnMore locale={locale} />;
    case "services":
      return <>
        <Services locale={locale} content={publishedWebsiteContent()} guideLinks />
        <WebsiteTypes locale={locale} />
      </>;
    case "portfolio":
      return <Suspense fallback={null}><PublishedPortfolio locale={locale} standalone /></Suspense>;
    case "integrations":
      return <>
        <Integrations locale={locale} content={publishedWebsiteContent()} />
        <WhatsAppShowcase locale={locale} contactHref={contactHref} />
      </>;
    case "about":
      return <>
        <About locale={locale} contactHref={contactHref} />
        <WhyChoose locale={locale} />
      </>;
    case "process":
      return <Process locale={locale} />;
    case "faq":
      return <>
        <BookingQuestions locale={locale} />
        <Suspense fallback={null}>
          <PublishedFaq locale={locale} content={publishedWebsiteContent()} contactHref={contactHref} />
        </Suspense>
      </>;
    case "contact":
      return <Contact locale={locale} config={getContactConfig()} />;
  }
}

export function PublicScreen({ locale, page }: { locale: Locale; page: PublicPage }) {
  const { label, title, description } = publicPages[page][locale];
  const related = relatedPages[page];
  return (
    <PublicFrame locale={locale} page={page}>
      {page !== "portfolio" && <PageIntro locale={locale} title={title} description={description} />}
      <PublicPageBody locale={locale} page={page} />
      {related.length > 0 && <PageLinkGrid locale={locale} pages={related}
        heading={locale === "hi" ? "अन्य पेज देखें" : "Explore related pages"} />}
      <BreadcrumbData locale={locale} page={page} title={label} />
    </PublicFrame>
  );
}
