import { getContactConfig } from "../lib/contact-config";
import { siteCopy, type LegalPage, type Locale } from "../lib/site";
import { BreadcrumbData } from "./breadcrumb-data";
import { LegalContent } from "./legal-content";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

export function LegalScreen({ locale, page }: { locale: Locale; page: LegalPage }) {
  return (
    <>
      <SiteHeader locale={locale} page={page} />
      <LegalContent locale={locale} page={page} />
      <BreadcrumbData locale={locale} page={page} title={siteCopy[locale].footer[page]} />
      <SiteFooter locale={locale} config={getContactConfig()} />
    </>
  );
}
