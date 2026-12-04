"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { localePath, sectionIds, siteCopy, type Locale, type SitePage } from "../lib/site";
import { Brand } from "./brand";
import { Icon } from "./ui-icon";

export function SiteHeader({ locale, page }: { locale: Locale; page?: SitePage }) {
  const [active, setActive] = useState<(typeof sectionIds)[number]>("home");
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLElement>(null);
  const copy = siteCopy[locale];
  const alternate = locale === "en" ? "hi" : "en";
  const consultationHref = page && page !== "contact" ? `${localePath(locale, "contact")}#consultation` : "#consultation";

  useEffect(() => {
    const sections = page ? [] : sectionIds.flatMap((id) => {
      const node = document.getElementById(id);
      return node ? [{ id, node }] : [];
    });

    let frame = 0;
    function syncScroll() {
      frame = 0;
      setScrolled(window.scrollY > 14);
      const focusLine = Math.max(125, window.innerHeight * .3);
      const current = sections.findLast(({ node }) => node.getBoundingClientRect().top <= focusLine);
      if (current) setActive(current.id);
    }
    function onScroll() {
      if (!frame) frame = window.requestAnimationFrame(syncScroll);
    }

    syncScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [page]);

  useEffect(() => {
    if (!open) return;
    function dismiss(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        menuButton.current?.focus();
      }
    }
    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !header.current?.contains(event.target)) setOpen(false);
    }
    const desktop = window.matchMedia("(min-width: 1051px)");
    const onDesktop = () => { if (desktop.matches) setOpen(false); };
    document.addEventListener("keydown", dismiss);
    document.addEventListener("pointerdown", dismissOutside);
    desktop.addEventListener("change", onDesktop);
    return () => {
      document.removeEventListener("keydown", dismiss);
      document.removeEventListener("pointerdown", dismissOutside);
      desktop.removeEventListener("change", onDesktop);
    };
  }, [open]);

  const renderLinks = () => sectionIds.map((id, index) => {
    const href = localePath(locale, id === "home" ? undefined : id);
    const current = page === id || (!page && active === "home" && id === "home") ? "page"
      : (id === "services" && page?.startsWith("services/")) || (!page && active === id) ? "location"
      : undefined;
    return <Link key={id} href={href} aria-current={current} onClick={() => setOpen(false)}>{copy.navigation[index]}</Link>;
  });

  return (
    <header ref={header} className={`site-header${scrolled ? " site-header-scrolled" : ""}${open ? " site-header-open" : ""}`}>
      <div className="container header-inner">
        <Brand locale={locale} home={!page} />
        <nav className="desktop-nav" aria-label={copy.primaryNav}>{renderLinks()}</nav>
        <div className="header-actions">
          <a className="language-link" href={localePath(alternate, page)} hrefLang={alternate} aria-label={copy.language} title={copy.language}>
            <Icon name="globe" /> <span lang={alternate}>{alternate === "en" ? "EN" : "हिंदी"}</span>
          </a>
          <a className="button button-primary nav-cta" href={consultationHref}>{copy.consult}<Icon name="arrow-up-right" /></a>
          <button ref={menuButton} className="menu-toggle" type="button" aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? copy.menuClose : copy.menuOpen} onClick={() => setOpen(!open)}>
            <span /><span /><span />
          </button>
        </div>
      </div>
      <div className="mobile-drawer" id="mobile-nav" inert={!open}>
        <nav className="container mobile-nav" aria-label={copy.primaryNav}>
          {renderLinks()}
          <a className="button button-primary" href={consultationHref} onClick={() => setOpen(false)}>{copy.consult}<Icon name="arrow-up-right" /></a>
        </nav>
      </div>
    </header>
  );
}
