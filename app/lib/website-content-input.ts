import { PortfolioError } from "./http-response";
import { mediaIdPattern } from "./media-references";
import { contentBucketLimit, contentKinds, type ContentKind, type FaqCopy, type IntegrationCopy, type ServiceCopy } from "./website-content-model";

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const contentId = /^[a-z][a-z0-9-]{1,79}$/;
const singleLineControl = /[\u0000-\u001f\u007f]/;
const paragraphControl = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
type ObjectFields = Record<string, unknown>;
type ImageInput = { imageAssetId?: string | null };
type LocalizedInput<T> = { en: T; hi?: T | null };
type ChipInput = ImageInput & { name: string };

export type ContentInput =
  | (LocalizedInput<ServiceCopy> & ImageInput & { kind: "services" })
  | (LocalizedInput<IntegrationCopy> & ImageInput & { kind: "integrations"; chips: ChipInput[] })
  | (LocalizedInput<FaqCopy> & { kind: "faqs" });

function fail(message: string): never {
  throw new PortfolioError(422, message);
}

export function parseContentKind(kind: string): ContentKind {
  const matched = contentKinds.find((value) => value === kind);
  if (!matched) throw new PortfolioError(404, "This content section was not found.");
  return matched;
}

export function parseContentId(id: string): string {
  if (!contentId.test(id)) throw new PortfolioError(404, "This content item was not found.");
  return id;
}

function object(value: unknown, fields: string[], label: string): ObjectFields {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail(`Provide ${label}.`);
  const result = value as ObjectFields;
  if (Object.keys(result).some((name) => !fields.includes(name))) fail(`Some fields in ${label} cannot be changed.`);
  return result;
}

function text(value: unknown, label: string, limit: number, paragraphs = false) {
  if (typeof value !== "string") fail(`Enter ${label}.`);
  const normalized = value.replace(/\r\n?/g, "\n").trim();
  if (!normalized || normalized.length > limit || (paragraphs ? paragraphControl : singleLineControl).test(normalized)) {
    fail(`Enter ${label} using up to ${limit} characters.`);
  }
  return normalized;
}

function features(raw: unknown) {
  if (!Array.isArray(raw) || raw.length > 30) fail("Provide up to 30 features.");
  return raw.map((value) => text(value, "each feature", 180));
}

function localize<T>(input: ObjectFields, parser: (value: unknown) => T): LocalizedInput<T> {
  const en = parser(input.en);
  if (input.hi === null) return { en, hi: null };
  if (input.hi === undefined) return { en };
  return { en, hi: parser(input.hi) };
}

function image(value: unknown): ImageInput {
  if (value === undefined) return {};
  if (value === null) return { imageAssetId: null };
  if (typeof value !== "string" || !mediaIdPattern.test(value)) fail("Choose a valid image from Spaces.");
  return { imageAssetId: value.toLowerCase() };
}

export function parseContentInput(kind: ContentKind, raw: unknown): ContentInput {
  const allowed = kind === "faqs" ? ["en", "hi"] :
    kind === "services" ? ["en", "hi", "imageAssetId"] : ["en", "hi", "imageAssetId", "chips"];
  const content = object(raw, allowed, "the content");
  if (kind === "faqs") {
    return { kind, ...localize(content, (value) => {
      const entry = object(value, ["question", "answer"], "the FAQ");
      return { question: text(entry.question, "the question", 180), answer: text(entry.answer, "the answer", 3000, true) };
    }) };
  }
  if (kind === "services") {
    return { kind, ...image(content.imageAssetId), ...localize(content, (value) => {
      const entry = object(value, ["title", "description", "features"], "the service");
      return { title: text(entry.title, "the title", 120), description: text(entry.description, "the description", 800), features: features(entry.features) };
    }) };
  }
  if (!Array.isArray(content.chips) || content.chips.length > 24) fail("Provide up to 24 technology chips.");
  const chips = content.chips.map((value) => {
    const chip = object(value, ["name", "imageAssetId"], "the technology chip");
    return { name: text(chip.name, "the chip name", 64), ...image(chip.imageAssetId) };
  });
  return { kind, chips, ...image(content.imageAssetId), ...localize(content, (value) => {
    const entry = object(value, ["title", "description", "features"], "the integration");
    const description = typeof entry.description === "string" && !entry.description.trim() || entry.description == null
      ? undefined : text(entry.description, "the description", 800);
    return { title: text(entry.title, "the title", 120), ...(description ? { description } : {}), features: features(entry.features) };
  }) };
}

export function parseContentRequestId(value: unknown) {
  if (typeof value !== "string" || !uuid.test(value)) fail("The publishing request identifier is invalid.");
  return value.toLowerCase();
}

export function parseContentVersion(value: unknown) {
  if (!Number.isSafeInteger(value) || (value as number) < 0) fail("Reload the latest content before saving.");
  return value as number;
}

export function parseFaqOrder(raw: unknown) {
  const { ids, revision } = object(raw, ["ids", "revision"], "the FAQ order");
  if (!Array.isArray(ids) || ids.length > contentBucketLimit || ids.some((id) => typeof id !== "string" || !contentId.test(id))) {
    fail("Provide the current FAQ order.");
  }
  if (new Set(ids).size !== ids.length) fail("Each FAQ may appear only once in the order.");
  return { ids: ids as string[], revision: parseContentVersion(revision) };
}
