import Link from "next/link";
import { Suspense } from "react";
import { localePath, sectionIds, serviceSlugs, siteCopy, type Locale } from "../lib/site";
import type { ContactConfig } from "../lib/contact-config";
import { publishedWebsiteContent } from "../lib/website-content-public";
import { Brand } from "./brand";
import { Icon } from "./ui-icon";

async function FooterServiceLinks({ locale }: { locale: Locale }) {
  const { services } = await publishedWebsiteContent();
  return serviceSlugs.map((slug) => {
    const service = services.find((entry) => entry.kind === "services" && entry.id === slug);
    if (!service || service.kind !== "services") return null;
    return <Link key={slug} href={localePath(locale, `services/${slug}`)}>{(service[locale] ?? service.en).title}</Link>;
  });
}

export function SiteFooter({ locale, config, home = false }: { locale: Locale; config: ContactConfig; home?: boolean }) {
  const copy = siteCopy[locale];
  const consultationHref = home ? "#consultation" : `${localePath(locale, "contact")}#consultation`;
  const links = [
    { label: "WhatsApp", url: config.whatsapp, icon: "whatsapp" },
    { label: copy.footer.email, url: config.email ? `mailto:${encodeURIComponent(config.email).replace("%40", "@")}` : null, icon: "mail" },
    { label: "Instagram", url: config.instagram, icon: "instagram" },
    { label: "LinkedIn", url: config.linkedin, icon: "linkedin" },
  ];

  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-brand"><Brand locale={locale} home={home} /><p>{copy.tagline}</p></div>
          <div className="footer-column">
            <h2>{copy.footer.quick}</h2>
            {[0, 4, 1, 2, 3, 5].map((index) => {
              const id = sectionIds[index];
              return <Link key={id} href={localePath(locale, id === "home" ? undefined : id)}>{copy.navigation[index]}</Link>;
            })}
            <Link href={localePath(locale, "learn-more")}>{locale === "hi" ? "और जानें" : "Learn More"}</Link>
            <Link href={localePath(locale, "faq")}>{locale === "hi" ? "अक्सर पूछे जाने वाले सवाल" : "FAQs"}</Link>
          </div>
          <div className="footer-column">
            <h2>{copy.footer.services}</h2>
            <Suspense fallback={null}><FooterServiceLinks locale={locale} /></Suspense>
          </div>
          <div className="footer-column footer-connect">
            <h2>{copy.footer.connect}</h2>
            {links.map(({ label, url, icon }) => url && <a key={icon} href={url} rel={icon === "mail" ? undefined : "me"}><Icon name={icon} />{label}</a>)}
            <a href={consultationHref}><Icon name="calendar" />{copy.consult}</a>
          </div>
        </div>
        <div className="footer-base">
          <p>{copy.footer.rights}</p>
          <div><Link href={localePath(locale, "privacy")}>{copy.footer.privacy}</Link><Link href={localePath(locale, "terms")}>{copy.footer.terms}</Link></div>
        </div>
      </div>
    </footer>
  );
}
