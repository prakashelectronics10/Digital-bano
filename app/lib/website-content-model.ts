import { faq, integrations, services } from "../components/content-data";

export const contentKinds = ["services", "integrations", "faqs"] as const;
export type ContentKind = typeof contentKinds[number];
export const contentBucketLimit = 500;
export const websiteContentTag = "website-managed-content";

export type ContentImage = { url: string; width: number; height: number; assetId?: string; publicId?: string };
export type ServiceCopy = { title: string; description: string; features: string[] };
export type IntegrationCopy = { title: string; description?: string; features: string[] };
export type FaqCopy = { question: string; answer: string };
export type IntegrationChip = { name: string; logoUrl?: string; image?: ContentImage };
type Translation<T> = { en: T; hi?: T };

export type ServiceContent = Translation<ServiceCopy> & { kind: "services"; icon: string; tone: string; image?: ContentImage };
export type IntegrationContent = Translation<IntegrationCopy> & {
  kind: "integrations"; icon: string; tone: string; image?: ContentImage; chips: IntegrationChip[];
};
export type FaqContent = Translation<FaqCopy> & { kind: "faqs" };
export type ContentValue = ServiceContent | IntegrationContent | FaqContent;

export type StoredContent = {
  _id: string;
  version: number;
  position: number;
  hidden?: boolean;
  value: ContentValue;
};

const faqIds = [
  "services", "custom-website", "ecommerce", "android", "payments", "whatsapp",
  "ai-chatbots", "business-automation", "redesign", "maintenance", "start-project", "pricing",
];

export const contentDefaults = {
  services: services.map(({ id, tone, icon, copy }, position) => ({
    _id: id,
    version: 0,
    position,
    value: { kind: "services", tone, icon, ...copy },
  } satisfies StoredContent)),
  integrations: integrations.map(({ icon, tone, copy, providers }, position) => ({
    _id: `website-${icon}`,
    version: 0,
    position,
    value: {
      kind: "integrations",
      icon,
      tone,
      ...copy,
      chips: providers.map(({ name, logo }) => ({ name, logoUrl: `/integration-logos/${logo}` })),
    },
  } satisfies StoredContent)),
  faqs: faqIds.map((slug, position) => {
    const [question, answer] = faq.en[position];
    const [questionHi, answerHi] = faq.hi[position];
    return {
      _id: `website-faq-${slug}`,
      version: 0,
      position,
      value: { kind: "faqs", en: { question, answer }, hi: { question: questionHi, answer: answerHi } },
    } satisfies StoredContent;
  }),
} satisfies Record<ContentKind, StoredContent[]>;

export function isOriginalContent(kind: ContentKind, id: string) {
  return contentDefaults[kind].some((entry) => entry._id === id);
}

export function contentPermissions(kind: ContentKind, id: string) {
  const isSystemContent = isOriginalContent(kind, id);
  return {
    isSystemContent,
    isEditable: kind !== "integrations" || !isSystemContent,
    isDeletable: kind === "faqs" || !isSystemContent,
  };
}

export function adminContent(record: StoredContent, origin: string) {
  const { _id: id, value, version, position } = record;
  const contents = value.kind === "integrations" ? {
    ...value,
    chips: value.chips.map((chip) => chip.logoUrl
      ? { ...chip, logoUrl: new URL(chip.logoUrl, origin).href }
      : chip),
  } : value;
  return { ...contents, id, version, position, hidden: record.hidden === true, ...contentPermissions(value.kind, id) };
}

export function publicContent(record: StoredContent): ContentValue & { id: string } {
  const { value, _id: id } = record;
  if (value.kind === "faqs") return { id, kind: "faqs", en: value.en, ...(value.hi ? { hi: value.hi } : {}) };
  const { icon, tone, image } = value;
  const visible = {
    id, icon, tone,
    ...(image ? { image: publicImage(image) } : {}),
  };
  if (value.kind === "integrations") {
    return {
      ...visible,
      kind: "integrations",
      en: value.en,
      ...(value.hi ? { hi: value.hi } : {}),
      chips: value.chips.map(({ name, logoUrl, image }) => ({
        name, ...(logoUrl ? { logoUrl } : {}), ...(image ? { image: publicImage(image) } : {}),
      })),
    };
  }
  return {
    ...visible,
    kind: "services",
    en: value.en,
    ...(value.hi ? { hi: value.hi } : {}),
  };
}

function publicImage({ url, width, height }: ContentImage) {
  return { url, width, height };
}
