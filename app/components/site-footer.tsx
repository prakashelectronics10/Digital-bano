import Link from "next/link";
import { localePath, sectionIds, serviceIds, siteCopy, type Locale } from "../lib/site";
import type { ContactConfig } from "../lib/contact-config";
import { Brand } from "./brand";
import { Icon } from "./ui-icon";

export function SiteFooter({ locale, config, home = false }: { locale: Locale; config: ContactConfig; home?: boolean }) {
  const copy = siteCopy[locale];
  const homePath = home ? "" : localePath(locale);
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
            {[0, 4, 1, 2, 5].map((index) => <a key={index} href={`${homePath}#${sectionIds[index]}`}>{copy.navigation[index]}</a>)}
          </div>
          <div className="footer-column">
            <h2>{copy.footer.services}</h2>
            {serviceIds.map((id, index) => <a key={id} href={`${homePath}#${id}`}>{copy.footer.serviceLinks[index]}</a>)}
          </div>
          <div className="footer-column footer-connect">
            <h2>{copy.footer.connect}</h2>
            {links.map(({ label, url, icon }) => url && <a key={icon} href={url} rel={icon === "mail" ? undefined : "me"}><Icon name={icon} />{label}</a>)}
            <a href={`${homePath}#consultation`}><Icon name="calendar" />{copy.consult}</a>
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
