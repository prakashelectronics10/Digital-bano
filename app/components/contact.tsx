"use client";

import { useRef, useState, type FormEvent } from "react";
import type { ContactConfig } from "../lib/contact-config";
import {
  defaultInquiryCountryCode,
  inquiryCountryCodes,
  inquiryFieldLimits,
  inquiryFields,
  inquiryPhoneDigits,
  splitInternationalInquiryPhone,
  validateInquiry,
  type InquiryErrors,
  type InquiryField,
  type InquiryResponse,
} from "../lib/inquiry";
import { analyticsVisitId } from "../lib/visit-analytics-client";
import { Icon } from "./ui-icon";
import { RevealItem } from "./reveal";
import { AppointmentPicker, AppointmentSummary, type AppointmentSelection } from "./appointment-picker";
import { InquiryChoiceField, type InquiryChoice } from "./inquiry-choice";
import "./contact.css";

const copy = {
  en: {
    eyebrow: "Let’s talk",
    title: "Have an Idea? Let's Build Something Amazing.",
    description: "Tell us about your project. We'll help you find the right digital solution for your business.",
    consult: "Select an Available Slot",
    consultNote: "Choose a date and time for your free consultation.",
    slotRequired: "Required for booking.",
    selectSlotError: "Please select an available appointment date and time before submitting your request.",
    whatsapp: "Chat on WhatsApp",
    email: "Send us an email",
    optional: "optional",
    formLabel: "Appointment request",
    fields: {
      name: ["Full Name", "Your full name"],
      email: ["Email Address", "you@company.com"],
      phone: ["Phone / WhatsApp Number", "10 digits"],
      business: ["Business Name", "Your company name"],
      service: ["What Do You Need?", "Choose a service or project"],
      budget: ["Project Budget", "Your estimated range"],
      description: ["Project Description", "Share your goals, requirements, or what you have in mind."],
    },
    errors: { required: "Please fill out this field.", invalid: "Please enter a valid value.", tooLong: "Please shorten your answer." },
    invalidEmail: "Please enter a valid email address.",
    invalidChoice: "Choose a service or an available project.",
    phoneCountryCode: "Country calling code",
    invalidPhone: "Enter exactly 10 digits after the country code.",
    submit: "Request Consultation",
    sending: "Submitting request…",
    submitted: "Appointment Request Submitted",
    submittedNote: "Your appointment request has been received. Our team will review it, and you will receive a confirmation email once your appointment is accepted.",
    bookingFailed: "We couldn’t submit your appointment request. Please try again.",
    slotTaken: "This time slot has just been booked by another customer. Please select another available slot.",
    slotUnavailable: "This time slot is no longer available. Please select another available slot.",
    invalid: "Please correct the highlighted fields and try again.",
    privacy: "We use your details to respond to your appointment request.",
  },
  hi: {
    eyebrow: "आइए बात करें",
    title: "कोई आइडिया है? आइए कुछ शानदार बनाएँ।",
    description: "अपने प्रोजेक्ट के बारे में बताएँ। हम आपके व्यवसाय के लिए सही डिजिटल समाधान खोजने में मदद करेंगे।",
    consult: "उपलब्ध समय चुनें",
    consultNote: "मुफ़्त परामर्श के लिए तारीख़ और समय चुनें।",
    slotRequired: "बुकिंग के लिए ज़रूरी।",
    selectSlotError: "अनुरोध भेजने से पहले कोई उपलब्ध तारीख़ और समय चुनें।",
    whatsapp: "WhatsApp पर बात करें",
    email: "हमें ईमेल करें",
    optional: "वैकल्पिक",
    formLabel: "परामर्श का अनुरोध",
    fields: {
      name: ["पूरा नाम", "अपना पूरा नाम लिखें"],
      email: ["ईमेल पता", "you@company.com"],
      phone: ["फ़ोन / WhatsApp नंबर", "10 अंक"],
      business: ["व्यवसाय का नाम", "अपनी कंपनी का नाम लिखें"],
      service: ["आपको किस सेवा की ज़रूरत है?", "कोई सेवा या प्रोजेक्ट चुनें"],
      budget: ["प्रोजेक्ट का बजट", "अनुमानित बजट लिखें"],
      description: ["प्रोजेक्ट का विवरण", "अपने लक्ष्य, ज़रूरतें या प्रोजेक्ट का आइडिया बताएँ।"],
    },
    errors: { required: "यह जानकारी भरें।", invalid: "सही जानकारी दर्ज करें।", tooLong: "अपना जवाब छोटा करें।" },
    invalidEmail: "कृपया सही ईमेल पता दर्ज करें।",
    invalidChoice: "कोई सेवा या उपलब्ध प्रोजेक्ट चुनें।",
    phoneCountryCode: "देश का कॉलिंग कोड",
    invalidPhone: "देश का कोड चुनें और उसके बाद ठीक 10 अंक दर्ज करें।",
    submit: "परामर्श का अनुरोध भेजें",
    sending: "अनुरोध भेज रहे हैं…",
    submitted: "परामर्श का अनुरोध भेज दिया गया",
    submittedNote: "हमारी टीम आपके अनुरोध की समीक्षा करेगी। स्वीकार होने पर आपको ईमेल से पुष्टि मिलेगी।",
    bookingFailed: "परामर्श का अनुरोध भेजा नहीं जा सका। कृपया दोबारा कोशिश करें।",
    slotTaken: "यह समय अभी किसी और ने बुक कर लिया है। कृपया दूसरा उपलब्ध समय चुनें।",
    slotUnavailable: "यह समय अब उपलब्ध नहीं है। कृपया दूसरा उपलब्ध समय चुनें।",
    invalid: "चिह्नित जानकारी ठीक करें और दोबारा कोशिश करें।",
    privacy: "हम इस जानकारी का उपयोग आपके परामर्श अनुरोध का जवाब देने के लिए करते हैं।",
  },
} as const;

type Locale = keyof typeof copy;
type Copy = (typeof copy)[Locale];
type Feedback = "idle" | "sending" | "invalid" | "submitted" | "bookingFailed";
type SlotProblem = "selectSlotError" | "slotTaken" | "slotUnavailable";
type VisibleField = Exclude<InquiryField, "consultationDate">;
type TextField = Exclude<VisibleField, "service" | "description" | "phone">;

const textFields: Record<TextField, { type: "text" | "email"; autoComplete?: string }> = {
  name: { type: "text", autoComplete: "name" },
  email: { type: "email", autoComplete: "email" },
  business: { type: "text", autoComplete: "organization" },
  budget: { type: "text" },
};

function Field({ field, locale, errors, clearError }: {
  field: Exclude<VisibleField, "phone" | "service">;
  locale: Locale;
  errors: InquiryErrors;
  clearError: (field: InquiryField) => void;
}) {
  const t: Copy = copy[locale];
  const [label, placeholder] = t.fields[field];
  const optional = field === "business" || field === "budget";
  const id = `inquiry-${field}`;
  const error = errors[field];
  let errorMessage: string | null = error ? t.errors[error] : null;

  if (error === "invalid" && field === "email") errorMessage = t.invalidEmail;

  const attributes = {
    id,
    name: field,
    required: !optional,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : undefined,
    onChange: () => clearError(field),
  };

  return (
    <div className={`inquiry-field${field === "description" ? " inquiry-field--wide" : ""}`}>
      <label htmlFor={id}>{label} {optional && <span>({t.optional})</span>}</label>
      {field === "description" ? (
        <textarea {...attributes} placeholder={placeholder} maxLength={inquiryFieldLimits[field]} rows={4} />
      ) : (
        <input {...attributes} {...textFields[field]} maxLength={inquiryFieldLimits[field]} placeholder={placeholder} />
      )}
      {errorMessage && <p className="inquiry-field-error" id={`${id}-error`}>{errorMessage}</p>}
    </div>
  );
}

function PhoneField({ locale, error, countryCode, setCountryCode, clearError }: {
  locale: Locale;
  error: InquiryErrors["phone"];
  countryCode: string;
  setCountryCode: (code: string) => void;
  clearError: () => void;
}) {
  const t = copy[locale];
  const [label, placeholder] = t.fields.phone;

  return (
    <div className="inquiry-field">
      <label htmlFor="inquiry-phone">{label}</label>
      <div className="inquiry-phone-control">
        <div className="inquiry-country-control">
          <span aria-hidden="true">{countryCode}<Icon name="chevron-down" width={13} height={13} /></span>
          <select
            name="phoneCountryCode"
            aria-label={t.phoneCountryCode}
            autoComplete="tel-country-code"
            value={countryCode}
            onChange={(event) => {
              setCountryCode(event.currentTarget.value);
              clearError();
            }}
          >
            {inquiryCountryCodes.map((country) => (
              <option key={country.code} value={country.code}>{country[locale]} ({country.code})</option>
            ))}
          </select>
        </div>
        <input
          id="inquiry-phone"
          name="phone"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          maxLength={inquiryPhoneDigits}
          pattern={`[0-9]{${inquiryPhoneDigits}}`}
          placeholder={placeholder}
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "inquiry-phone-error" : undefined}
          onChange={(event) => {
            const input = event.currentTarget;
            const digits = input.value.replace(/[^0-9]/g, "").slice(0, inquiryPhoneDigits);
            if (input.value !== digits) input.value = digits;
            clearError();
          }}
          onPaste={(event) => {
            event.preventDefault();
            const input = event.currentTarget;
            const pasted = event.clipboardData.getData("text").trim();

            if (pasted.startsWith("+")) {
              const phone = splitInternationalInquiryPhone(pasted);
              if (!phone) return;
              setCountryCode(phone.countryCode);
              input.value = phone.localNumber;
            } else {
              const start = input.selectionStart ?? input.value.length;
              const end = input.selectionEnd ?? start;
              const available = inquiryPhoneDigits - (input.value.length - (end - start));
              const digits = pasted.replace(/[^0-9]/g, "").slice(0, available);
              if (!digits) return;
              input.setRangeText(digits, start, end, "end");
            }
            clearError();
          }}
        />
      </div>
      {error && <p className="inquiry-field-error" id="inquiry-phone-error">{error === "required" ? t.errors.required : t.invalidPhone}</p>}
    </div>
  );
}

function emailHref(email: string) {
  return `mailto:${encodeURIComponent(email).replace("%40", "@")}`;
}

export function Contact({ locale, config }: { locale: Locale; config: ContactConfig }) {
  const t = copy[locale];
  const [errors, setErrors] = useState<InquiryErrors>({});
  const [feedback, setFeedback] = useState<Feedback>("idle");
  const [countryCode, setCountryCode] = useState<string>(defaultInquiryCountryCode);
  const [choice, setChoice] = useState<InquiryChoice | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [appointment, setAppointment] = useState<AppointmentSelection | null>(null);
  const [conflictedAppointment, setConflictedAppointment] = useState<AppointmentSelection | null>(null);
  const [slotProblem, setSlotProblem] = useState<SlotProblem | null>(null);
  const slotTrigger = useRef<HTMLButtonElement>(null);
  const pending = useRef(false);
  const bookingRequest = useRef<{ body: string; key: string } | null>(null);

  function focusSlotSelector() {
    window.requestAnimationFrame(() => {
      const trigger = slotTrigger.current;
      if (!trigger) return;
      trigger.focus({ preventScroll: true });
      trigger.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
        block: "nearest",
      });
    });
  }

  function clearError(field: InquiryField) {
    setErrors((current) => {
      if (!current[field]) return current;
      const remaining = { ...current };
      delete remaining[field];
      return remaining;
    });
  }

  function showValidation(form: HTMLFormElement, problems: InquiryErrors) {
    setErrors(problems);
    setFeedback("invalid");
    const first = inquiryFields.find((field) => problems[field]);
    const input = first === "service" ? form.querySelector("#inquiry-service") : first ? form.elements.namedItem(first) : null;
    if (input instanceof HTMLElement) window.requestAnimationFrame(() => input.focus());
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    if (!appointment) {
      setSlotProblem("selectSlotError");
      setFeedback("idle");
      focusSlotSelector();
      return;
    }

    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const { inquiry, errors: problems } = validateInquiry(data);

    if (!inquiry) {
      showValidation(form, problems);
      return;
    }

    setErrors({});
    pending.current = true;
    setFeedback("sending");

    try {
      const body = JSON.stringify({ ...inquiry, phone: data.phone, phoneCountryCode: data.phoneCountryCode, faxNumber: data.faxNumber,
        appointment: { startAt: appointment.startAt, endAt: appointment.endAt },
      });
      if (bookingRequest.current?.body !== body) bookingRequest.current = { body, key: crypto.randomUUID() };
      const visitId = analyticsVisitId();
      const response = await fetch("/api/appointments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": bookingRequest.current.key,
          ...(visitId ? { "Analytics-Visit-Id": visitId } : {}),
        },
        body,
      });
      const result: InquiryResponse | { ok: false; code: "slot_unavailable" | "idempotency_conflict"; reason?: "already_booked" } = await response.json();

      if (response.ok && result.ok === true) {
        form.reset();
        setCountryCode(defaultInquiryCountryCode);
        setChoice(null);
        bookingRequest.current = null;
        setAppointment(null);
        setSlotProblem(null);
        setFeedback("submitted");
      } else if (result.ok === false && result.code === "invalid" && result.errors) {
        showValidation(form, result.errors);
      } else if (result.ok === false && result.code === "slot_unavailable") {
        bookingRequest.current = null;
        setConflictedAppointment(appointment);
        setAppointment(null);
        setFeedback("idle");
        setSlotProblem(result.reason === "already_booked" ? "slotTaken" : "slotUnavailable");
        setPickerOpen(true);
      } else {
        setFeedback("bookingFailed");
      }
    } catch {
      setFeedback("bookingFailed");
    } finally {
      pending.current = false;
    }
  }

  const isError = feedback === "invalid" || feedback === "bookingFailed";
  const isSuccess = feedback === "submitted";

  return (
    <section id="contact" className="inquiry-section" aria-labelledby="contact-title">
      <RevealItem as="div" className="container">
        <div className="inquiry-layout">
          <div className="inquiry-intro">
            <div className="inquiry-orbit" aria-hidden="true" />
            <p className="eyebrow"><span />{t.eyebrow}</p>
            <h2 id="contact-title">{t.title}</h2>
            <p className="inquiry-intro-copy">{t.description}</p>
            <div className="inquiry-links">
              {config.whatsapp && (
                <a href={config.whatsapp} className="inquiry-link" target="_blank" rel="noreferrer">
                  <span className="inquiry-link-icon"><Icon name="message-circle" width={18} height={18} /></span>
                  <span>{t.whatsapp}</span><Icon name="arrow-up-right" width={17} height={17} />
                </a>
              )}
              {config.email && (
                <a href={emailHref(config.email)} className="inquiry-link">
                  <span className="inquiry-link-icon"><Icon name="mail" width={18} height={18} /></span>
                  <span>{t.email}<small>{config.email}</small></span><Icon name="arrow-up-right" width={17} height={17} />
                </a>
              )}
            </div>
          </div>

          <form className="inquiry-form" aria-label={t.formLabel} method="post" noValidate onSubmit={submit}>
            <div id="consultation" className="inquiry-slot">
              {appointment ? (
                <AppointmentSummary selection={appointment} locale={locale} disabled={feedback === "sending"}
                  onChange={() => setPickerOpen(true)} onRemove={() => {
                    setAppointment(null);
                    setSlotProblem(null);
                    setFeedback("idle");
                    focusSlotSelector();
                  }} />
              ) : (
                <>
                  <button ref={slotTrigger} type="button" className="inquiry-slot-trigger" aria-haspopup="dialog"
                    data-invalid={slotProblem ? true : undefined}
                    aria-describedby={slotProblem ? "consultation-note consultation-error" : "consultation-note"}
                    onClick={() => setPickerOpen(true)}>
                    <span className="inquiry-slot-icon"><Icon name="calendar-days" width={23} height={23} /></span>
                    <span className="inquiry-slot-copy">
                      <strong>{t.consult}</strong>
                      <small id="consultation-note">{t.consultNote} {t.slotRequired}</small>
                    </span>
                    <Icon name="arrow-right" width={21} height={21} />
                  </button>
                  {slotProblem && (
                    <p id="consultation-error" className="inquiry-slot-error" role="alert">
                      <Icon name="circle-alert" width={17} height={17} />{t[slotProblem]}
                    </p>
                  )}
                </>
              )}
            </div>
            <fieldset className="inquiry-fields" disabled={feedback === "sending"}>
              {inquiryFields.filter((field) => field !== "consultationDate").map((field) => field === "phone" ? (
                <PhoneField key={field} {...{ locale, countryCode, setCountryCode }} error={errors.phone} clearError={() => clearError(field)} />
              ) : field === "service" ? (
                <InquiryChoiceField key={field} locale={locale} label={t.fields.service[0]} placeholder={t.fields.service[1]} value={choice}
                  error={errors.service ? t.invalidChoice : undefined} onChange={(selection) => { setChoice(selection); clearError(field); }} />
              ) : (
                <Field key={field} {...{ field, locale, errors, clearError }} />
              ))}
            </fieldset>
            <div className="inquiry-honeypot" aria-hidden="true">
              <label htmlFor="inquiry-fax-number">Fax number</label>
              <input id="inquiry-fax-number" name="faxNumber" tabIndex={-1} autoComplete="off" />
            </div>
            <div className="inquiry-actions">
              <button type="submit" className="button button-primary" disabled={feedback === "sending"}>
                {feedback === "sending" ? t.sending : t.submit}
                {feedback === "sending" ? <span className="inquiry-spinner" aria-hidden="true" /> : <Icon name="arrow-right" width={18} height={18} />}
              </button>
            </div>
            <div className={`inquiry-feedback${isError ? " inquiry-feedback--error" : isSuccess ? " inquiry-feedback--success" : ""}`} role="status" aria-live="polite" aria-atomic="true">
              {isSuccess ? (
                <>
                  <p><Icon name="circle-check" width={19} height={19} /><strong>{t.submitted}</strong></p>
                  <p>{t.submittedNote}</p>
                </>
              ) : feedback !== "idle" && <p>{t[feedback]}</p>}
            </div>
            <p className="inquiry-privacy"><Icon name="shield-check" width={16} height={16} />{t.privacy}</p>
          </form>
        </div>
      </RevealItem>
      {pickerOpen && <AppointmentPicker locale={locale} initial={appointment ?? conflictedAppointment}
        notice={conflictedAppointment && slotProblem ? t[slotProblem] : undefined}
        onClose={(initialUnavailable) => {
          setPickerOpen(false);
          setConflictedAppointment(null);
          if (appointment && initialUnavailable) {
            setAppointment(null);
            setSlotProblem("slotUnavailable");
          }
          if (initialUnavailable || conflictedAppointment) focusSlotSelector();
        }} onConfirm={(selection) => {
          setAppointment(selection);
          setConflictedAppointment(null);
          setPickerOpen(false);
          setSlotProblem(null);
          setFeedback("idle");
          window.requestAnimationFrame(() => document.getElementById("appointment-summary")?.focus());
        }} />}
    </section>
  );
}
