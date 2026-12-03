"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "./ui-icon";
import "./appointment-picker.css";

type Locale = "en" | "hi";
type Slot = { startAt: string; endAt: string };
export type AppointmentSelection = Slot & { date: string; timezone: string; durationMinutes: number };
type Availability = {
  enabled: boolean;
  timezone: string;
  durationMinutes: number;
  today: string;
  lastDate: string;
  month: string;
  availableDates: string[];
  slots: Slot[];
};

const copy = {
  en: {
    title: "Schedule Your Free Consultation", description: "Choose an available date and time that works best for you.",
    close: "Close", previous: "Previous month", next: "Next month", times: "Available times",
    choose: "Choose a date to see available times.", loading: "Checking availability…",
    empty: "No dates are available this month.", noSlots: "No available slots for this date. Please choose another date.",
    disabled: "Online consultation booking is currently closed.", failure: "Couldn’t load availability. Please try again.",
    retry: "Retry", confirm: "Confirm Selection", duration: "minutes", change: "Change Slot", remove: "Remove Slot",
    selected: "Slot selected",
  },
  hi: {
    title: "अपना मुफ़्त परामर्श शेड्यूल करें", description: "अपने लिए सुविधाजनक उपलब्ध तारीख़ और समय चुनें।",
    close: "बंद करें", previous: "पिछला महीना", next: "अगला महीना", times: "उपलब्ध समय",
    choose: "उपलब्ध समय देखने के लिए तारीख़ चुनें।", loading: "उपलब्धता देख रहे हैं…",
    empty: "इस महीने कोई तारीख़ उपलब्ध नहीं है।", noSlots: "इस तारीख़ पर कोई समय उपलब्ध नहीं है। दूसरी तारीख़ चुनें।",
    disabled: "ऑनलाइन परामर्श बुकिंग अभी बंद है।", failure: "उपलब्धता लोड नहीं हुई। फिर से कोशिश करें।",
    retry: "फिर से कोशिश करें", confirm: "चयन की पुष्टि करें", duration: "मिनट", change: "समय बदलें", remove: "समय हटाएँ",
    selected: "समय चुना गया",
  },
} as const;

const calendarDate = (date: string) => new Date(`${date}T12:00:00Z`);

function calendarDays(month: string) {
  const first = calendarDate(`${month}-01`);
  const next = new Date(first);
  next.setUTCMonth(first.getUTCMonth() + 1, 0);
  return [...Array<null>(first.getUTCDay()).fill(null), ...Array.from({ length: next.getUTCDate() }, (_, index) => `${month}-${String(index + 1).padStart(2, "0")}`)];
}

function adjacentMonth(month: string, offset: number) {
  const date = calendarDate(`${month}-01`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}

function useAvailability(query: string | null, attempt: number) {
  const [result, setResult] = useState<{ query: string; attempt: number; availability?: Availability }>();
  useEffect(() => {
    if (query === null) return;
    const controller = new AbortController();
    (async () => {
      try {
        const response = await fetch(`/api/appointments/availability${query ? `?${query}` : ""}`, { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error("Availability request failed");
        const availability: Availability = await response.json();
        if (!controller.signal.aborted) setResult({ query, attempt, availability });
      } catch {
        if (!controller.signal.aborted) setResult({ query, attempt });
      }
    })();
    return () => controller.abort();
  }, [query, attempt]);
  return query !== null && result?.query === query && result.attempt === attempt ? result : undefined;
}

function timeRange(slot: Slot, locale: Locale, timeZone: string) {
  const formatter = new Intl.DateTimeFormat(locale, { timeStyle: "short", timeZone });
  return formatter.formatRange(new Date(slot.startAt), new Date(slot.endAt));
}

function selectionDetails(selection: AppointmentSelection, locale: Locale) {
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "full", timeZone: "UTC" }).format(calendarDate(selection.date));
  const time = timeRange(selection, locale, selection.timezone);
  return { date, time, note: `${selection.durationMinutes} ${copy[locale].duration} · ${selection.timezone}` };
}

export function AppointmentSummary({ selection, locale, onChange, onRemove, disabled }: {
  selection: AppointmentSelection;
  locale: Locale;
  onChange: () => void;
  onRemove: () => void;
  disabled: boolean;
}) {
  const t = copy[locale];
  const details = selectionDetails(selection, locale);
  return <div id="appointment-summary" className="appointment-summary" tabIndex={-1} role="group" aria-label={t.selected}>
    <span className="appointment-summary-icon"><Icon name="calendar-days" width={21} height={21} /></span>
    <div className="appointment-summary-details">
      <p className="appointment-summary-selected"><Icon name="circle-check" width={16} height={16} />{t.selected}</p>
      <strong>{details.date}</strong>
      <span>{details.time}</span>
      <small>{details.note}</small>
    </div>
    <div className="appointment-summary-actions">
      <button type="button" onClick={onChange} disabled={disabled}><Icon name="calendar-pen" width={16} height={16} />{t.change}</button>
      <button type="button" className="appointment-remove" onClick={onRemove} disabled={disabled}><Icon name="x" width={16} height={16} />{t.remove}</button>
    </div>
  </div>;
}

export function AppointmentPicker({ locale, initial, notice, onClose, onConfirm }: {
  locale: Locale;
  initial: AppointmentSelection | null;
  notice?: string;
  onClose: (initialUnavailable: boolean) => void;
  onConfirm: (selection: AppointmentSelection) => void;
}) {
  const t = copy[locale];
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const initialUnavailable = useRef(false);
  const monthHeading = useRef<HTMLElement>(null);
  const timesHeading = useRef<HTMLHeadingElement>(null);
  const [requestedMonth, setRequestedMonth] = useState(initial?.date.slice(0, 7) ?? "");
  const [date, setDate] = useState(initial?.date ?? null);
  const [slot, setSlot] = useState<Slot | null>(initial);
  const [monthAttempt, setMonthAttempt] = useState(0);
  const [dayAttempt, setDayAttempt] = useState(0);
  const monthly = useAvailability(requestedMonth ? `month=${requestedMonth}` : "", monthAttempt);
  const daily = useAvailability(date ? `date=${date}` : null, dayAttempt);
  const meta = monthly?.availability;
  const month = meta?.month ?? requestedMonth;
  const dayMeta = daily?.availability;
  const timesMeta = dayMeta ?? meta;
  const canGoBack = Boolean(meta?.enabled && month > meta.today.slice(0, 7));
  const canGoForward = Boolean(meta?.enabled && month < meta.lastDate.slice(0, 7));
  const confirmed = date && slot && dayMeta?.slots.some((item) => item.startAt === slot.startAt && item.endAt === slot.endAt)
    ? { ...slot, date, timezone: dayMeta.timezone, durationMinutes: dayMeta.durationMinutes } : null;

  useEffect(() => {
    if (initial && date === initial.date && dayMeta) {
      initialUnavailable.current = !dayMeta.slots.some(
        (item) => item.startAt === initial.startAt && item.endAt === initial.endAt,
      );
    }
  }, [initial, date, dayMeta]);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const active = document.activeElement;
    element.showModal();
    closeButton.current?.focus();
    return () => {
      element.close();
      if (active instanceof HTMLElement && active.isConnected) active.focus({ preventScroll: true });
    };
  }, []);

  function moveMonth(offset: number) {
    setMonthAttempt((attempt) => attempt + 1);
    setRequestedMonth(adjacentMonth(month, offset));
    setDate(null);
    setSlot(null);
  }

  function close() {
    onClose(initialUnavailable.current);
  }

  const details = confirmed ? selectionDetails(confirmed, locale) : null;
  const monthFormatter = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" });
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
  const dayLabel = new Intl.DateTimeFormat(locale, { dateStyle: "full", timeZone: "UTC" });
  const dayNumber = new Intl.NumberFormat(locale);
  return (
    <dialog ref={dialog} className="appointment-dialog" aria-labelledby="appointment-title" aria-describedby="appointment-description"
      onCancel={(event) => { event.preventDefault(); close(); }} onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
      <div className="appointment-dialog-inner">
        <header className="appointment-heading">
          <div><h2 id="appointment-title">{t.title}</h2><p id="appointment-description">{t.description}</p></div>
          <button ref={closeButton} type="button" className="appointment-icon-button" onClick={close} aria-label={t.close}>×</button>
        </header>
        {notice && <p className="appointment-notice" role="alert">{notice}</p>}
        <div className="appointment-content">
          <section aria-label={month ? monthFormatter.format(calendarDate(`${month}-01`)) : t.title}>
            <div className="appointment-month">
              <button type="button" className="appointment-icon-button" aria-disabled={!canGoBack} onClick={() => { if (canGoBack) moveMonth(-1); }} aria-label={t.previous}>‹</button>
              <strong ref={monthHeading} tabIndex={-1} aria-live="polite">{month && monthFormatter.format(calendarDate(`${month}-01`))}</strong>
              <button type="button" className="appointment-icon-button" aria-disabled={!canGoForward} onClick={() => { if (canGoForward) moveMonth(1); }} aria-label={t.next}>›</button>
            </div>
            <div className="appointment-calendar" aria-busy={!monthly}>
              {Array.from({ length: 7 }, (_, index) => <span key={index} className="appointment-weekday">{weekday.format(new Date(Date.UTC(2024, 0, 7 + index)))}</span>)}
              {month && calendarDays(month).map((day, index) => day ? <button key={day} type="button" aria-label={dayLabel.format(calendarDate(day))} aria-pressed={day === date}
                disabled={!meta?.availableDates.includes(day)} onClick={() => { if (date !== day) { setDate(day); setSlot(null); setDayAttempt((attempt) => attempt + 1); } }}>{dayNumber.format(Number(day.slice(-2)))}</button> : <span key={`blank-${index}`} />)}
            </div>
            <div className="appointment-status" role="status">
              {!monthly ? t.loading : !meta ? <>{t.failure} <button type="button" onClick={() => { monthHeading.current?.focus(); setMonthAttempt(monthAttempt + 1); }}>{t.retry}</button></> : !meta.enabled ? t.disabled : !meta.availableDates.length ? t.empty : null}
            </div>
          </section>
          <section className="appointment-times" aria-labelledby="appointment-times-title">
            <h3 ref={timesHeading} id="appointment-times-title" tabIndex={-1}>{t.times}</h3>
            {timesMeta && <p className="appointment-timezone">{timesMeta.durationMinutes} {t.duration} · {timesMeta.timezone}</p>}
            <div className="appointment-status" role="status">
              {!date ? t.choose : !daily ? t.loading : !dayMeta ? <>{t.failure} <button type="button" onClick={() => { timesHeading.current?.focus(); setDayAttempt(dayAttempt + 1); }}>{t.retry}</button></> : !dayMeta.slots.length ? t.noSlots : null}
            </div>
            <div className="appointment-slots">
              {dayMeta?.slots.map((item) => <button key={item.startAt} type="button" aria-pressed={slot?.startAt === item.startAt && slot?.endAt === item.endAt}
                onClick={() => setSlot(item)}>{timeRange(item, locale, dayMeta.timezone)}</button>)}
            </div>
          </section>
        </div>
        <footer className="appointment-actions">
          <div aria-live="polite">{details && <><strong>{details.date}</strong><span>{details.time} · {details.note}</span></>}</div>
          <button type="button" className="button button-primary" disabled={!confirmed} onClick={() => { if (confirmed) onConfirm(confirmed); }}>{t.confirm}</button>
        </footer>
      </div>
    </dialog>
  );
}
