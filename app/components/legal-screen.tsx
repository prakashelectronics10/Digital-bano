import { getContactConfig } from "../lib/contact-config";
import type { LegalPage, Locale } from "../lib/site";
import { LegalContent } from "./legal-content";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

export function LegalScreen({ locale, page }: { locale: Locale; page: LegalPage }) {
  return (
    <>
      <SiteHeader locale={locale} page={page} />
      <LegalContent locale={locale} page={page} />
      <SiteFooter locale={locale} config={getContactConfig()} />
    </>
  );
}
