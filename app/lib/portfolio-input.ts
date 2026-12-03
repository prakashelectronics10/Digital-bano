import type { ManagedProjectCopy } from "./managed-portfolio";
import { PortfolioError, portfolioRequestBytes } from "./portfolio-http";

export const maxImageBytes = 4 * 1024 * 1024;
const maxProjectMultipartBytes = maxImageBytes + 96 * 1024;

const copyFields = {
  name: { label: "Project name", limit: 80, required: true },
  title: { label: "Project title", limit: 100, required: true },
  summary: { label: "Card summary", limit: 240, required: true },
  details: { label: "Project details", limit: 4000, required: true },
  badge: { label: "Project badge", limit: 35, required: false },
  imageAlt: { label: "Image description", limit: 160, required: false },
} as const;

export type ProjectInput = {
  categoryId: string;
  en: ManagedProjectCopy;
  hi?: Partial<ManagedProjectCopy>;
  expectedUpdatedAt?: string;
  spacesAssetId?: string;
};

type InputRecord = Record<string, unknown>;

function record(value: unknown, label: string): InputRecord {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new PortfolioError(422, `${label} must be an object.`);
  }
  return value as InputRecord;
}

function readText(value: unknown, label: string, limit: number, required: boolean) {
  if (value != null && typeof value !== "string") {
    throw new PortfolioError(422, `${label} must be text.`);
  }
  const normalized = value?.trim() ?? "";
  if (!normalized && required) throw new PortfolioError(422, `${label} is required.`);
  if (normalized.length > limit) throw new PortfolioError(422, `${label} must be ${limit} characters or fewer.`);
  return normalized || undefined;
}

function parseJson(text: string) {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new PortfolioError(400, "The request contains invalid JSON.");
  }
}

function readFeatures(value: unknown, label: string) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > 12) {
    throw new PortfolioError(422, `${label} can contain up to 12 items.`);
  }
  return value.flatMap((item) => {
    const feature = readText(item, `${label} item`, 160, false);
    return feature ? [feature] : [];
  });
}

function readCopy(value: unknown, language: string, required: true): ManagedProjectCopy;
function readCopy(value: unknown, language: string, required: false): Partial<ManagedProjectCopy>;
function readCopy(value: unknown, language: string, required: boolean) {
  const raw = record(value, language);
  const copy: Partial<ManagedProjectCopy> = {};
  for (const key of Object.keys(copyFields) as (keyof typeof copyFields)[]) {
    const rule = copyFields[key];
    const field = readText(raw[key], `${language} ${rule.label.toLowerCase()}`, rule.limit, required && rule.required);
    if (field) copy[key] = field;
  }
  const features = readFeatures(raw.features, `${language} features`);
  if (required || features.length > 0) copy.features = features;
  return copy;
}

function readProject(value: unknown): ProjectInput {
  const raw = record(value, "Project details");
  const categoryId = readText(raw.categoryId, "Category", 100, true)!;
  const expectedUpdatedAt = readText(raw.expectedUpdatedAt, "Project revision", 32, false);
  if (expectedUpdatedAt && (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(expectedUpdatedAt) || Number.isNaN(Date.parse(expectedUpdatedAt)))) {
    throw new PortfolioError(422, "The project revision is invalid. Reload the project and try again.");
  }

  const en = readCopy(raw.en, "English", true);
  const hi = raw.hi == null || raw.hi === "" ? {} : readCopy(raw.hi, "Hindi", false);
  const spacesAssetId = readText(raw.spacesAssetId, "Spaces image", 32, false);
  if (spacesAssetId && !/^[a-f0-9]{32}$/i.test(spacesAssetId)) throw new PortfolioError(422, "Select a valid Spaces image.");
  return { categoryId, en, hi: Object.keys(hi).length ? hi : undefined, expectedUpdatedAt, spacesAssetId };
}

export async function readCategoryRequest(request: Request) {
  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") throw new PortfolioError(415, "Send the category as JSON.");
  const bytes = await portfolioRequestBytes(request, 4096);
  const raw = record(parseJson(new TextDecoder().decode(bytes)), "Category details");
  return {
    en: readText(raw.en, "English category name", 50, true)!,
    hi: readText(raw.hi, "Hindi category name", 50, false),
  };
}

export async function readImage(value: FormDataEntryValue | null, required: boolean) {
  if (value === null || (value instanceof File && value.size === 0 && value.name === "")) {
    if (required) throw new PortfolioError(422, "Choose a cover image to publish this project.");
    return undefined;
  }
  if (!(value instanceof File)) throw new PortfolioError(422, "Choose a JPG, PNG, or WebP cover image.");
  if (value.size > maxImageBytes) throw new PortfolioError(413, "The cover image must be 4 MB or smaller.");

  const bytes = Buffer.from(await value.slice(0, 24).arrayBuffer());
  const jpg = bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = bytes.length >= 24 && bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")) && bytes.toString("ascii", 12, 16) === "IHDR";
  const webp = bytes.length >= 20 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP" && ["VP8 ", "VP8L", "VP8X"].includes(bytes.toString("ascii", 12, 16));
  const mime = jpg ? "image/jpeg" : png ? "image/png" : webp ? "image/webp" : null;
  if (!mime || (value.type !== mime && value.type !== "application/octet-stream" && value.type !== "")) {
    throw new PortfolioError(422, "The cover image must be a valid JPG, PNG, or WebP file.");
  }

  return new File([value], `cover.${mime === "image/jpeg" ? "jpg" : mime.slice(6)}`, { type: mime });
}

export async function readProjectRequest(request: Request, requireImage: boolean) {
  const contentType = request.headers.get("content-type") ?? "";
  if (!/^multipart\/form-data(?:;|$)/i.test(contentType)) {
    throw new PortfolioError(415, "Send the project as multipart form data.");
  }

  const bytes = await portfolioRequestBytes(request, maxProjectMultipartBytes);
  let form: FormData;
  try {
    form = await new Response(bytes, { headers: { "content-type": contentType } }).formData();
  } catch {
    throw new PortfolioError(400, "The project upload could not be read.");
  }

  const raw = form.get("project");
  if (typeof raw !== "string" || form.getAll("project").length !== 1 || form.getAll("image").length > 1) {
    throw new PortfolioError(422, "Send one project and at most one cover image.");
  }
  const project = readProject(parseJson(raw));
  if (project.spacesAssetId && form.has("image")) throw new PortfolioError(422, "Choose a single cover image source.");
  return { project, image: await readImage(form.get("image"), requireImage && !project.spacesAssetId) };
}
