export const inquiryServices = {
  website: ["Website Development", "वेबसाइट डेवलपमेंट"],
  ecommerce: ["E-commerce Development", "ई-कॉमर्स डेवलपमेंट"],
  android: ["Android App Development", "Android ऐप डेवलपमेंट"],
  webapp: ["Custom Web Application", "कस्टम वेब एप्लिकेशन"],
  ai: ["AI Automation", "AI ऑटोमेशन"],
  whatsapp: ["WhatsApp Automation", "WhatsApp ऑटोमेशन"],
  api: ["API Integration", "API इंटीग्रेशन"],
  other: ["Other", "अन्य"],
} as const;

export const inquiryPhoneDigits = 10;
export const defaultInquiryCountryCode = "+91";
export const inquiryCountryCodes = [
  { code: defaultInquiryCountryCode, en: "India", hi: "भारत" },
  { code: "+880", en: "Bangladesh", hi: "बांग्लादेश" },
  { code: "+20", en: "Egypt", hi: "मिस्र" },
  { code: "+52", en: "Mexico", hi: "मेक्सिको" },
  { code: "+977", en: "Nepal", hi: "नेपाल" },
  { code: "+234", en: "Nigeria", hi: "नाइजीरिया" },
  { code: "+92", en: "Pakistan", hi: "पाकिस्तान" },
  { code: "+63", en: "Philippines", hi: "फ़िलीपींस" },
  { code: "+44", en: "United Kingdom", hi: "यूनाइटेड किंगडम" },
  { code: "+1", en: "United States / Canada", hi: "अमेरिका / कनाडा" },
] as const;

export const inquiryFieldLimits = {
  name: 100,
  email: 254,
  phone: 40,
  business: 120,
  service: 24,
  budget: 100,
  description: 2000,
  consultationDate: 10,
} as const;

export const inquiryFields = Object.keys(inquiryFieldLimits) as InquiryField[];

export type InquiryField = keyof typeof inquiryFieldLimits;
export type InquiryService = keyof typeof inquiryServices;
export type Inquiry = Record<InquiryField, string> & {
  service: InquiryService;
  projectId?: string;
  projectTitle?: string;
  categoryId?: string;
  categoryLabel?: string;
};
export type InquiryErrors = Partial<Record<InquiryField, "required" | "invalid" | "tooLong">>;

export type InquiryResponse =
  | { ok: true }
  | { ok: false; code: "invalid" | "unavailable" | "delivery_failed"; errors?: InquiryErrors };

const requiredFields: InquiryField[] = ["name", "email", "phone", "service", "description"];

const categoryServices = new Map<string, InquiryService>([
  ["business", "website"], ["ecommerce", "ecommerce"], ["web", "webapp"],
  ["mobile", "android"], ["automation", "ai"],
]);

export function inquiryServiceForCategory(category: string): InquiryService {
  return categoryServices.get(category) ?? "other";
}

export function isEmailAddress(value: string) {
  const [local, domain, extra] = value.split("@");
  return value.length <= inquiryFieldLimits.email && local.length <= 64 &&
    extra === undefined && !!domain && /^[a-z\d!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z\d!#$%&'*+/=?^_`{|}~-]+)*$/i.test(local) &&
    /^(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z]{2,63}$/i.test(domain);
}

function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isInquiryCountryCode(value: unknown) {
  return inquiryCountryCodes.some(({ code }) => code === value);
}

function isInquiryPhoneNumber(value: string) {
  return value.length === inquiryPhoneDigits && /^[0-9]+$/.test(value);
}

export function splitInternationalInquiryPhone(value: string) {
  if (!/^\+[0-9 ().-]+$/.test(value)) return null;

  const digits = value.replace(/[^0-9]/g, "");
  const countryCode = `+${digits.slice(0, -inquiryPhoneDigits)}`;
  if (!isInquiryCountryCode(countryCode)) return null;

  return { countryCode, localNumber: digits.slice(-inquiryPhoneDigits) };
}

export function validateInquiry(raw: Record<string, unknown>) {
  const errors: InquiryErrors = {};
  const fields = {} as Record<InquiryField, string>;

  for (const field of inquiryFields) {
    const rawValue = raw[field];
    const value = typeof rawValue === "string" ? rawValue.trim() : "";
    fields[field] = value;

    if (rawValue != null && typeof rawValue !== "string") {
      errors[field] = "invalid";
    } else if (!value && requiredFields.includes(field)) {
      errors[field] = "required";
    } else if (value.length > inquiryFieldLimits[field]) {
      errors[field] = "tooLong";
    }
  }

  if (!errors.phone) {
    const countryCode = raw.phoneCountryCode;
    const phone = countryCode === undefined
      ? splitInternationalInquiryPhone(fields.phone)
      : typeof countryCode === "string" && isInquiryCountryCode(countryCode) && isInquiryPhoneNumber(fields.phone)
        ? { countryCode, localNumber: fields.phone }
        : null;

    if (phone) {
      fields.phone = `${phone.countryCode}${phone.localNumber}`;
    } else {
      errors.phone = "invalid";
    }
  }
  if (!errors.email && !isEmailAddress(fields.email)) errors.email = "invalid";
  if (!errors.service && !Object.hasOwn(inquiryServices, fields.service)) errors.service = "invalid";
  if (!errors.consultationDate && fields.consultationDate && !isCalendarDate(fields.consultationDate)) errors.consultationDate = "invalid";

  const rawProjectId = raw.projectId;
  const projectId = typeof rawProjectId === "string" ? rawProjectId.trim() : "";
  if (rawProjectId !== undefined && (typeof rawProjectId !== "string" ||
      (projectId && (projectId.length > 64 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(projectId))))) {
    errors.service = "invalid";
  }

  const categoryId = raw.categoryId;
  if (categoryId !== undefined && (projectId || typeof categoryId !== "string" || !/^custom-[a-f0-9]{24}$/.test(categoryId))) {
    errors.service = "invalid";
  }
  return Object.keys(errors).length
    ? { inquiry: null, errors }
    : { inquiry: { ...fields, ...(projectId ? { projectId } : {}), ...(categoryId ? { categoryId } : {}) } as Inquiry, errors };
}

export function formatInquiry(inquiry: Inquiry) {
  return [
    `Name: ${inquiry.name}`,
    `Email: ${inquiry.email}`,
    `Phone / WhatsApp: ${inquiry.phone}`,
    ...(inquiry.business ? [`Business: ${inquiry.business}`] : []),
    `Service: ${inquiryServices[inquiry.service][0]}`,
    ...(inquiry.projectTitle ? [`Requested project: ${inquiry.projectTitle}`] : []),
    ...(inquiry.budget ? [`Budget: ${inquiry.budget}`] : []),
    ...(inquiry.consultationDate ? [`Preferred consultation date: ${inquiry.consultationDate}`] : []),
    "",
    "Project description:",
    inquiry.description,
  ].join("\n");
}
