import Link from "next/link";
import { publicPages, type PublicPage } from "../lib/public-pages";
import { localePath, type Locale, type SitePage } from "../lib/site";
import { Icon } from "./ui-icon";
import "./site-pages.css";

export function PageLinkGrid({ locale, pages, heading }: {
  locale: Locale;
  pages: readonly PublicPage[];
  heading: string;
}) {
  return (
    <section className="container route-links" aria-label={heading}>
      <h2>{heading}</h2>
      <ul className="route-card-grid">
        {pages.map((page) => {
          const { label, description } = publicPages[page][locale];
          return (
            <li key={page}>
              <Link className="route-card" href={localePath(locale, page)}>
                <span className="route-card-top">
                  <span className="route-card-icon"><Icon name={publicPages[page].icon} /></span>
                  <Icon name="arrow-up-right" className="route-card-arrow" />
                </span>
                <span className="route-card-title">{label}</span>
                <span className="route-card-copy">{description}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function PageBreadcrumb({ locale, title, parent }: {
  locale: Locale;
  title: string;
  parent?: { page: SitePage; label: string };
}) {
  const hi = locale === "hi";
  return (
    <nav className="route-breadcrumb" aria-label={hi ? "पेज का रास्ता" : "Breadcrumb"}>
      <ol>
        <li><Link href={localePath(locale)}>{hi ? "होम" : "Home"}</Link></li>
        {parent && <li><Icon name="chevron-right" /><Link href={localePath(locale, parent.page)}>{parent.label}</Link></li>}
        <li><Icon name="chevron-right" /><span aria-current="page">{title}</span></li>
      </ol>
    </nav>
  );
}
