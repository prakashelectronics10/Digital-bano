"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { inquiryServiceForCategory, inquiryServices, type InquiryService } from "../lib/inquiry";
import type { ManagedPortfolio } from "../lib/managed-portfolio";
import { portfolioCategories, projects } from "../lib/portfolio";
import type { Locale } from "../lib/site";
import { Icon } from "./ui-icon";
import "./inquiry-choice.css";

export type InquiryChoice = { service: InquiryService; label: string; projectId?: string; categoryId?: string };
type ChoiceOption = InquiryChoice & { key: string; detail?: string; searchable: string };
type Filter = "all" | "projects" | "services";

const copy = {
  en: {
    title: "Choose what you need",
    hint: "Select a service or a portfolio project for your consultation.",
    search: "Search services and projects",
    all: "All options", projects: "Portfolio projects", services: "Services",
    loading: "Loading published projects…", failure: "Published projects couldn’t load.",
    retry: "Try again", empty: "No matching options. Try another search.", close: "Close service and project picker",
  },
  hi: {
    title: "अपनी ज़रूरत चुनें",
    hint: "परामर्श के लिए कोई सेवा या पोर्टफ़ोलियो प्रोजेक्ट चुनें।",
    search: "सेवाएँ और प्रोजेक्ट खोजें",
    all: "सभी विकल्प", projects: "पोर्टफ़ोलियो प्रोजेक्ट", services: "सेवाएँ",
    loading: "प्रकाशित प्रोजेक्ट लोड हो रहे हैं…", failure: "प्रकाशित प्रोजेक्ट लोड नहीं हो सके।",
    retry: "फिर से कोशिश करें", empty: "कोई विकल्प नहीं मिला। कुछ और खोजें।", close: "सेवा और प्रोजेक्ट विकल्प बंद करें",
  },
} as const;

const filters: Filter[] = ["all", "projects", "services"];

function normalized(value: string, locale: Locale) {
  return value.normalize("NFKC").toLocaleLowerCase(locale);
}

function choiceOptions(locale: Locale, portfolio?: ManagedPortfolio) {
  const categories = new Map(Object.entries(portfolioCategories).map(([id, category]) => [id, category[locale]]));
  for (const category of portfolio?.categories ?? []) {
    categories.set(category.id, (locale === "hi" && category.hi) || category.en);
  }

  function projectOption(projectId: string, categoryId: string, title: string, name: string, alternate: string): ChoiceOption {
    const category = categories.get(categoryId);
    const detail = [name !== title ? name : "", category].filter(Boolean).join(" · ");
    return { key: `project-${projectId}`, projectId, service: inquiryServiceForCategory(categoryId), label: title, detail,
      searchable: normalized([title, name, category, alternate].join(" "), locale) };
  }

  return {
    projects: [
      ...(portfolio?.projects ?? []).map((project) => {
        const title = (locale === "hi" && project.hi?.title) || project.en.title;
        const name = (locale === "hi" && project.hi?.name) || project.en.name;
        return projectOption(project.id, project.categoryId, title, name, `${project.en.title} ${project.hi?.title ?? ""}`);
      }),
      ...projects.filter(({ id }) => !portfolio?.hiddenConceptIds?.includes(id)).map((project) => projectOption(project.id, project.category, project.title[locale], project.name, `${project.title.en} ${project.title.hi}`)),
    ],
    services: [...(Object.keys(inquiryServices) as InquiryService[]).map((service): ChoiceOption => {
      const names = inquiryServices[service];
      return { key: `service-${service}`, service, label: names[locale === "hi" ? 1 : 0], searchable: normalized(names.join(" "), locale) };
    }), ...(portfolio?.categories ?? []).flatMap((category): ChoiceOption[] => {
      if (!category.id.startsWith("custom-")) return [];
      const label = (locale === "hi" && category.hi) || category.en;
      return [{
        key: "category-" + category.id, categoryId: category.id, service: "other", label,
        searchable: normalized([category.en, category.hi].join(" "), locale),
      }];
    })],
  };
}

function ChoicePanel({ locale, value, onSelect, onClose }: {
  locale: Locale;
  value: InquiryChoice | null;
  onSelect: (value: InquiryChoice) => void;
  onClose: () => void;
}) {
  const t = copy[locale];
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<{ attempt: number; portfolio?: ManagedPortfolio }>();
  const loading = load?.attempt !== attempt;
  const failed = !loading && !load?.portfolio;
  const source = choiceOptions(locale, load?.portfolio);
  const terms = normalized(query, locale).trim().split(/\s+/).filter(Boolean);
  const groupKeys = filter === "all" ? (["projects", "services"] as const) : [filter];
  const groups = groupKeys.map((kind) => ({ kind, options: source[kind].filter(({ searchable }) => terms.every((term) => searchable.includes(term))) }));
  const first = groups.find(({ options }) => options.length > 0)?.options[0];

  useEffect(() => {
    const element = dialog.current;
    if (!element?.open) element?.showModal();
    if (window.matchMedia("(pointer: fine)").matches) search.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/portfolio", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load the portfolio");
        const portfolio = await response.json() as ManagedPortfolio;
        if (!Array.isArray(portfolio.projects) || !Array.isArray(portfolio.categories)) throw new Error("Invalid portfolio response");
        if (!controller.signal.aborted) setLoad({ attempt, portfolio });
      })
      .catch(() => { if (!controller.signal.aborted) setLoad({ attempt }); });
    return () => controller.abort();
  }, [attempt]);

  function select(option: ChoiceOption) {
    const { service, label, projectId, categoryId } = option;
    onSelect({ service, label, ...(projectId && { projectId }), ...(categoryId && { categoryId }) });
    dialog.current?.close();
  }

  function handleKeys(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.nativeEvent.isComposing || !(event.target instanceof HTMLElement)) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.currentTarget.close();
      return;
    }
    const isSearch = event.target === search.current;
    if (isSearch && event.key === "Enter") {
      event.preventDefault();
      if (first) select(first);
      return;
    }
    if (!isSearch && !event.target.matches("[data-inquiry-option]")) return;
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp" && (isSearch || !["Home", "End"].includes(event.key))) return;

    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("[data-inquiry-option]"));
    const current = buttons.indexOf(event.target as HTMLButtonElement);
    const index = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1
      : event.key === "ArrowDown" ? Math.min(current + 1, buttons.length - 1) : current <= 0 ? buttons.length - 1 : current - 1;
    if (buttons[index]) {
      event.preventDefault();
      buttons[index].focus();
    }
  }

  return (
    <dialog ref={dialog} id="inquiry-service-picker" className="inquiry-choice-dialog" aria-labelledby="inquiry-service-picker-title" aria-describedby="inquiry-service-picker-hint"
      onClose={onClose} onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }} onKeyDown={handleKeys}>
      <div className="inquiry-choice-panel">
        <header className="inquiry-choice-header">
          <span className="inquiry-choice-mark"><Icon name="layers" width={23} height={23} /></span>
          <div><h2 id="inquiry-service-picker-title">{t.title}</h2><p id="inquiry-service-picker-hint">{t.hint}</p></div>
          <button type="button" className="inquiry-choice-close" aria-label={t.close} onClick={() => dialog.current?.close()}><Icon name="x" width={19} height={19} /></button>
        </header>
        <div className="inquiry-choice-tools">
          <div className="inquiry-choice-search">
            <Icon name="search" width={19} height={19} />
            <input ref={search} type="search" aria-label={t.search} placeholder={t.search} autoComplete="off" value={query} onChange={(event) => setQuery(event.target.value)} />
          </div>
          <div className="inquiry-choice-filters">
            {filters.map((kind) => <button key={kind} type="button" aria-pressed={filter === kind} onClick={() => setFilter(kind)}>{t[kind]}</button>)}
          </div>
        </div>
        <div className="inquiry-choice-results">
          {filter !== "services" && (loading || failed) && <div className="inquiry-choice-load" role="status">
            <span>{loading ? t.loading : t.failure}</span>
            {failed && <button type="button" onClick={() => setAttempt((current) => current + 1)}>{t.retry}</button>}
          </div>}
          {!first && (!loading || filter === "services") && <p className="inquiry-choice-empty" role="status">{t.empty}</p>}
          {groups.map(({ kind, options }) => options.length > 0 && (
            <section key={kind} aria-labelledby={`inquiry-choice-heading-${kind}`}>
              <h3 id={`inquiry-choice-heading-${kind}`}>{t[kind]}</h3>
              <ul>
                {options.map((option) => {
                  const selected = option.projectId ? value?.projectId === option.projectId : !value?.projectId && value?.categoryId === option.categoryId && value?.service === option.service;
                  return <li key={option.key}>
                    <button type="button" data-inquiry-option aria-pressed={selected} onClick={() => select(option)}>
                      <span className="inquiry-choice-option-icon"><Icon name={option.projectId ? "panels-top-left" : "layers"} width={18} height={18} /></span>
                      <span className="inquiry-choice-option-copy"><strong>{option.label}</strong>{option.detail && <small>{option.detail}</small>}</span>
                      <Icon name={selected ? "check" : "chevron-right"} width={17} height={17} />
                    </button>
                  </li>;
                })}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </dialog>
  );
}

export function InquiryChoiceField({ locale, label, placeholder, value, error, onChange }: {
  locale: Locale;
  label: string;
  placeholder: string;
  value: InquiryChoice | null;
  error?: string;
  onChange: (value: InquiryChoice) => void;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <div className="inquiry-field">
      <label id="inquiry-service-label" htmlFor="inquiry-service">{label}</label>
      <input type="hidden" name="service" value={value?.service ?? ""} />
      {value?.categoryId && <input type="hidden" name="categoryId" value={value.categoryId} />}
      {value?.projectId && <input type="hidden" name="projectId" value={value.projectId} />}
      <button ref={trigger} id="inquiry-service" type="button" className="inquiry-choice-trigger" aria-haspopup="dialog"
        aria-expanded={open} aria-controls={open ? "inquiry-service-picker" : undefined} aria-labelledby="inquiry-service-label inquiry-service-value"
        data-invalid={Boolean(error)} aria-describedby={error ? "inquiry-service-error" : undefined}
        data-selected={Boolean(value)} onClick={() => setOpen(true)}>
        <Icon name={value?.projectId ? "panels-top-left" : "layers"} width={17} height={17} />
        <span id="inquiry-service-value">{value?.label ?? placeholder}</span>
        <Icon name="chevron-down" width={16} height={16} />
      </button>
      {error && <p className="inquiry-field-error" id="inquiry-service-error">{error}</p>}
      {open && <ChoicePanel {...{ locale, value }} onSelect={onChange} onClose={() => {
        setOpen(false);
        trigger.current?.focus({ preventScroll: true });
      }} />}
    </div>
  );
}
