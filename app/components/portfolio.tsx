"use client";

import Image, { type ImageLoaderProps } from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ManagedPortfolio, ManagedProject, ManagedProjectCopy } from "../lib/managed-portfolio";
import { portfolioCategories, projects, type PortfolioCategory, type Project } from "../lib/portfolio";
import { localePath, type Locale } from "../lib/site";
import { Icon } from "./ui-icon";
import { RevealItem } from "./reveal";
import "./portfolio.css";

const copy = {
  en: {
    eyebrow: "SELECTED WORK",
    heading: "Digital Experiences We've Designed to Inspire.",
    intro: "Explore design concepts for online stores, business websites, apps, and automated workflows.",
    all: "All Projects",
    filters: "Filter projects by category",
    concept: "Concept project",
    view: "View Project",
    close: "Close project details",
    features: "Concept features",
    projectFeatures: "Project features",
    contact: "Discuss a similar project",
    results: (count: number) => `${count} ${count === 1 ? "project" : "projects"} shown`,
  },
  hi: {
    eyebrow: "चुनिंदा प्रोजेक्ट",
    heading: "डिजिटल अनुभव जो नए विचारों को प्रेरित करें।",
    intro: "ऑनलाइन स्टोर, बिज़नेस वेबसाइट, ऐप और ऑटोमेटेड वर्कफ़्लो की डिज़ाइन अवधारणाएँ देखें।",
    all: "सभी प्रोजेक्ट",
    filters: "श्रेणी के अनुसार प्रोजेक्ट फ़िल्टर करें",
    concept: "अवधारणा प्रोजेक्ट",
    view: "प्रोजेक्ट देखें",
    close: "प्रोजेक्ट का विवरण बंद करें",
    features: "अवधारणा की विशेषताएँ",
    projectFeatures: "प्रोजेक्ट की विशेषताएँ",
    contact: "ऐसे ही प्रोजेक्ट पर बात करें",
    results: (count: number) => `${count} प्रोजेक्ट दिखाए जा रहे हैं`,
  },
};

const categories = Object.keys(portfolioCategories) as PortfolioCategory[];
const emptyPortfolio: ManagedPortfolio = { projects: [], categories: [] };
const bars = [31, 46, 39, 61, 48, 68, 77, 58, 86, 72, 96, 84];

type PortfolioItem = ManagedProjectCopy & {
  id: string;
  categoryId: string;
  concept: boolean;
  preview: ReactNode;
  dialogPreview?: ReactNode;
};

function PreviewScreen({ project, locale }: { project: Project; locale: Locale }) {
  const hindi = locale === "hi";

  switch (project.preview) {
    case "store":
      return (
        <div className="pf-browser pf-store">
          <div className="pf-mock-nav">
            <strong>Form &amp; Field</strong>
            <span>{hindi ? "संग्रह" : "Collections"}</span>
            <Icon name="shopping-bag" />
          </div>
          <div className="pf-store-display">
            <div className="pf-store-intro">
              <span>{hindi ? "नया संग्रह" : "THE CERAMICS EDIT"}</span>
              <strong>{hindi ? "घर की छोटी खुशियाँ" : "Objects for slower days."}</strong>
              <small>{hindi ? "संग्रह देखें ↗" : "Explore the collection ↗"}</small>
            </div>
            <div className="pf-store-art">
              <i className="pf-vessel pf-vessel-tall" />
              <i className="pf-vessel pf-vessel-short" />
            </div>
          </div>
        </div>
      );
    case "dashboard":
      return (
        <div className="pf-browser pf-dashboard">
          <div className="pf-dashboard-nav"><Icon name="layout-dashboard" /><i /><i /><i /><i /></div>
          <div className="pf-dashboard-view">
            <div className="pf-dashboard-top"><strong>{hindi ? "संचालन" : "Operations"}</strong><span /></div>
            <div className="pf-dashboard-tiles"><i /><i /><i /></div>
            <div className="pf-dashboard-chart">
              <small>{hindi ? "साप्ताहिक गतिविधि" : "Weekly activity"}</small>
              <div>{bars.map((height) => <i key={height} style={{ height: `${height}%` }} />)}</div>
            </div>
          </div>
        </div>
      );
    case "corporate":
      return (
        <div className="pf-browser pf-corporate">
          <div className="pf-mock-nav">
            <strong>Northline.</strong>
            <span>{hindi ? "विशेषज्ञता" : "Expertise"}</span>
            <Icon name="arrow-up-right" />
          </div>
          <div className="pf-corporate-banner">
            <strong>{hindi ? "अगले कदम की योजना" : "Make the next move count."}</strong>
            <span>{hindi ? "सेवाएँ देखें ↗" : "Explore our services ↗"}</span>
          </div>
        </div>
      );
    case "restaurant":
      return (
        <div className="pf-browser pf-restaurant">
          <div className="pf-mock-nav">
            <strong>Saffron Table</strong>
            <span>{hindi ? "मेनू" : "Menu"}</span>
            <Icon name="arrow-up-right" />
          </div>
          <div className="pf-restaurant-banner">
            <strong>{hindi ? "मौसमी स्वाद" : "A table for every season."}</strong>
            <div className="pf-plate" />
            <span>{hindi ? "टेबल बुक करें" : "Book a table"}</span>
          </div>
        </div>
      );
    case "property":
      return (
        <div className="pf-browser pf-property">
          <div className="pf-mock-nav">
            <strong>Habitat.</strong>
            <span>{hindi ? "घर खोजें" : "Explore homes"}</span>
            <Icon name="arrow-up-right" />
          </div>
          <div className="pf-property-banner">
            <strong>{hindi ? "अपना अगला घर खोजें" : "Find your next home."}</strong>
            <div className="pf-property-search">
              <Icon name="search" />
              <span>{hindi ? "इलाक़ा खोजें" : "Search by neighborhood"}</span>
            </div>
          </div>
          <div className="pf-property-list"><i /><i /><i /></div>
        </div>
      );
    case "booking":
      return (
        <div className="pf-browser pf-booking">
          <div className="pf-mock-nav">
            <strong>Slotwise</strong>
            <span>{hindi ? "बुकिंग" : "Booking"}</span>
            <Icon name="calendar" />
          </div>
          <div className="pf-booking-view">
            <strong>{hindi ? "समय चुनें" : "Pick a time"}</strong>
            <div className="pf-booking-calendar">
              <div>{Array.from({ length: 21 }, (_, index) => <i key={index}>{index + 1}</i>)}</div>
              <aside><span>09:30</span><span>10:15</span><span>14:00</span></aside>
            </div>
          </div>
        </div>
      );
    case "mobile":
      return (
        <div className="pf-phone">
          <div className="pf-phone-top"><strong>Stride</strong><Icon name="menu" /></div>
          <div className="pf-phone-map"><span><Icon name="map-pin" /></span></div>
          <div className="pf-phone-list">
            <strong>{hindi ? "आज की विज़िट" : "Today’s visits"}</strong>
            <span><Icon name="briefcase" /> {hindi ? "साइट निरीक्षण" : "Site inspection"}</span>
            <span><Icon name="circle-check" /> {hindi ? "सर्विस विज़िट" : "Service visit"}</span>
          </div>
        </div>
      );
    case "automation":
      return (
        <div className="pf-browser pf-automation">
          <div className="pf-mock-nav">
            <strong>Relay.</strong>
            <span>{hindi ? "वर्कफ़्लो" : "Workflow"}</span>
            <Icon name="workflow" />
          </div>
          <div className="pf-workflow">
            <div><span><Icon name="message-square" /></span><small>{hindi ? "पूछताछ" : "Inquiry"}</small></div>
            <div><span><Icon name="zap" /></span><small>{hindi ? "लीड दर्ज करें" : "Log lead"}</small></div>
            <div><span><Icon name="mail" /></span><small>{hindi ? "सूचना भेजें" : "Notify"}</small></div>
          </div>
        </div>
      );
  }
}

function ProjectPreview({ project, locale }: { project: Project; locale: Locale }) {
  return (
    <div className={`portfolio-preview portfolio-preview-${project.preview}`} aria-hidden="true">
      <PreviewScreen project={project} locale={locale} />
    </div>
  );
}

function cloudinaryImage({ src, width }: ImageLoaderProps) {
  return src.replace("/image/upload/", `/image/upload/f_auto,q_auto,c_limit,w_${width}/`);
}

function ManagedPreview({ image, alt, dialog = false }: { image: ManagedProject["image"]; alt: string; dialog?: boolean }) {
  return (
    <div className={`portfolio-upload${dialog ? " portfolio-upload-dialog" : ""}`}>
      <Image
        loader={cloudinaryImage}
        src={image.url}
        alt={alt}
        fill
        sizes={dialog ? "(max-width: 750px) 92vw, 700px" : "(max-width: 760px) 92vw, (max-width: 1100px) 48vw, 420px"}
      />
    </div>
  );
}

function ProjectCard({ project, category, locale, onOpen }: { project: PortfolioItem; category?: string; locale: Locale; onOpen: () => void }) {
  return (
    <article className="portfolio-card" data-managed={!project.concept || undefined}>
      <div className="portfolio-card-visual">
        {project.preview}
        {project.badge && <span className="portfolio-concept">{project.badge}</span>}
      </div>
      <div className="portfolio-card-copy">
        {category && <p className="portfolio-category">{category}</p>}
        <h3>{project.title}</h3>
        <p className="portfolio-summary">{project.summary}</p>
        <button className="portfolio-project-link" type="button" onClick={onOpen} aria-haspopup="dialog" aria-label={`${copy[locale].view} — ${project.title}`}>
          {copy[locale].view} <Icon name="arrow-up-right" />
        </button>
      </div>
    </article>
  );
}

export function Portfolio({ locale, initial, standalone = false }: {
  locale: Locale;
  initial?: ManagedPortfolio;
  standalone?: boolean;
}) {
  const Heading = standalone ? "h1" : "h2";
  const [filter, setFilter] = useState("all");
  const [managed, setManaged] = useState<ManagedPortfolio>(initial ?? emptyPortfolio);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const modal = useRef<HTMLDialogElement>(null);
  const strings = copy[locale];
  const categoryLabels = new Map<string, string>(categories.map((id) => [id, portfolioCategories[id][locale]]));
  const publishedCategoryIds = new Set(managed.projects.map((project) => project.categoryId));
  for (const category of managed.categories) {
    if (!categoryLabels.has(category.id) && publishedCategoryIds.has(category.id)) {
      categoryLabels.set(category.id, (locale === "hi" && category.hi) || category.en);
    }
  }

  const allItems: PortfolioItem[] = [
    ...projects.filter(({ id }) => !managed.hiddenConceptIds?.includes(id)).map((project) => ({
      id: project.id,
      categoryId: project.category,
      name: project.name,
      title: project.title[locale],
      summary: project.summary[locale],
      details: project.details[locale],
      features: project.features.map((feature) => feature[locale]),
      badge: strings.concept,
      concept: true,
      preview: <ProjectPreview project={project} locale={locale} />,
    })),
    ...managed.projects.map((project) => {
      const localized = locale === "hi" ? { ...project.en, ...project.hi } : project.en;
      const alt = localized.imageAlt || localized.title;
      return {
        ...localized,
        id: `published-${project.id}`,
        categoryId: project.categoryId,
        concept: false,
        preview: <ManagedPreview image={project.image} alt={alt} />,
        dialogPreview: <ManagedPreview image={project.image} alt={alt} dialog />,
      };
    }),
  ];
  const activeFilter = categoryLabels.has(filter) ? filter : "all";
  const visible = activeFilter === "all" ? allItems : allItems.filter((project) => project.categoryId === activeFilter);
  const selected = allItems.find((project) => project.id === selectedId);

  useEffect(() => {
    let request: AbortController | undefined;
    function loadPortfolio() {
      request?.abort();
      request = new AbortController();
      const { signal } = request;
      void fetch("/api/portfolio", { signal, cache: "no-store" })
        .then(async (response) => {
          if (!response.ok) return;
          const data = await response.json() as ManagedPortfolio;
          if (!signal.aborted && Array.isArray(data.projects) && Array.isArray(data.categories)) setManaged(data);
        })
        .catch(() => { /* The existing concept portfolio is still available. */ });
    }
    loadPortfolio();
    window.addEventListener("focus", loadPortfolio);
    return () => {
      request?.abort();
      window.removeEventListener("focus", loadPortfolio);
    };
  }, []);

  const hasSelectedProject = Boolean(selected);
  useEffect(() => {
    const dialog = modal.current;
    if (hasSelectedProject && dialog && !dialog.open) dialog.showModal();
    if (!hasSelectedProject && dialog?.open) dialog.close();
  }, [hasSelectedProject]);

  return (
    <RevealItem as="section" id="portfolio" className="portfolio-section" aria-labelledby="portfolio-heading">
      <div className="container">
        <div className="portfolio-heading">
          <p className="eyebrow"><span />{strings.eyebrow}</p>
          <Heading className="section-title" id="portfolio-heading">{strings.heading}</Heading>
          <p className="section-copy">{strings.intro}</p>
        </div>
        <div className="portfolio-filters" role="group" aria-label={strings.filters}>
          <button type="button" aria-pressed={activeFilter === "all"} onClick={() => setFilter("all")}>{strings.all}</button>
          {Array.from(categoryLabels, ([id, label]) => (
            <button key={id} type="button" aria-pressed={activeFilter === id} onClick={() => setFilter(id)}>{label}</button>
          ))}
        </div>
        <p className="portfolio-sr-only" role="status">{strings.results(visible.length)}</p>
        <div className={`portfolio-grid${activeFilter === "all" ? " portfolio-grid-all" : ""}`}>
          {visible.map((project) => <ProjectCard key={project.id} project={project} category={categoryLabels.get(project.categoryId)} locale={locale} onOpen={() => setSelectedId(project.id)} />)}
        </div>
      </div>

      <dialog ref={modal} className="portfolio-dialog" data-managed={selected?.concept === false || undefined} aria-labelledby="portfolio-project-title" onClose={() => setSelectedId(null)}>
        {selected && (
          <>
            <div className="portfolio-dialog-top">
              <span className="portfolio-dialog-label">{selected.badge ? `${selected.badge} · ${selected.name}` : selected.name}</span>
              <button type="button" className="portfolio-close" onClick={() => modal.current?.close()} aria-label={strings.close}><Icon name="x" /></button>
            </div>
            <h2 id="portfolio-project-title">{selected.title}</h2>
            {selected.dialogPreview ?? selected.preview}
            <p className="portfolio-dialog-description">{selected.details}</p>
            {selected.features.length > 0 && <>
              <h3>{selected.concept ? strings.features : strings.projectFeatures}</h3>
              <ul>{selected.features.map((feature, index) => <li key={`${index}-${feature}`}><Icon name="check" />{feature}</li>)}</ul>
            </>}
            <a href={standalone ? localePath(locale, "contact") : "#contact"} className="button button-primary" onClick={() => modal.current?.close()}>{strings.contact} <Icon name="arrow-right" /></a>
          </>
        )}
      </dialog>
    </RevealItem>
  );
}
