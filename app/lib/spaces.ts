import { cloudinaryConfig, destroySpacesImage, uploadCloudinaryImage } from "./portfolio-image";
import { PortfolioError, portfolioRequestBytes } from "./portfolio-http";
import { maxImageBytes, readImage } from "./portfolio-input";
import {
  cloudinaryPublicIds, mediaContentCollections, mediaDatabase, mediaIdPattern, mediaLocations, mediaStateId,
  mediaStates, mediaWriteTransaction, readMediaReferences,
} from "./media-references";

export const portfolioCoverFormats = ["jpg", "jpeg", "png", "webp"];
const pageSize = 32;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const formatPattern = /^[a-z\d]{1,12}$/;
const sorts = {
  newest: [{ uploaded_at: "desc" }, { public_id: "asc" }],
  oldest: [{ uploaded_at: "asc" }, { public_id: "asc" }],
  nameAsc: [{ display_name: "asc" }, { filename: "asc" }, { public_id: "asc" }],
  nameDesc: [{ display_name: "desc" }, { filename: "desc" }, { public_id: "desc" }],
} as const;

type SpacesAsset = {
  assetId: string; publicId: string; name: string; folder: string; uploadedAt: string;
  width: number; height: number; format: string; bytes: number; url: string; thumbnailUrl: string; previewUrl: string;
};
type SearchResult = { items: SpacesAsset[]; nextCursor: string | null; total: number | null };
const searches = new Map<string, { expiry: number; result: Promise<SearchResult> }>();

async function adminRequest(path: string, options?: RequestInit) {
  const { cloud, key, secret } = cloudinaryConfig();
  const headers = new Headers(options?.headers);
  headers.set("Authorization", `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}`);
  let response: Response;
  try {
    response = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/resources/${path}`, {
      ...options, headers, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new PortfolioError(502, "Spaces could not reach Cloudinary. Try again shortly.");
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    if (response.status === 404) throw new PortfolioError(404, "This Spaces image is no longer available.");
    if (response.status === 420 || response.status === 429) throw new PortfolioError(429, "The image service is busy. Try again later.");
    throw new PortfolioError(502, "Cloudinary could not complete this request. Try again shortly.");
  }
  return await response.json() as Record<string, unknown>;
}

function assetFromCloudinary(raw: Record<string, unknown>, nameOverride?: string): SpacesAsset | null {
  const { asset_id: assetId, public_id: publicId, width, height, format, bytes, version } = raw;
  if (typeof assetId !== "string" || !mediaIdPattern.test(assetId) || typeof publicId !== "string" ||
    !publicId || publicId.split("/").some((part) => !part || part === "." || part === "..") ||
    typeof width !== "number" || width < 1 || typeof height !== "number" || height < 1 ||
    typeof format !== "string" || !formatPattern.test(format) || typeof bytes !== "number" || bytes < 0 ||
    raw.resource_type !== "image" || raw.type !== "upload" || raw.access_mode === "authenticated" ||
    (Array.isArray(raw.access_control) && raw.access_control.length > 0)) return null;
  const date = raw.uploaded_at || raw.created_at;
  if (typeof date !== "string" || !Number.isFinite(Date.parse(date))) return null;
  const { cloud } = cloudinaryConfig();
  const base = `https://res.cloudinary.com/${cloud}/image/upload/`;
  const delivery = `${typeof version === "number" && version > 0 ? `v${version}/` : ""}${publicId.split("/").map(encodeURIComponent).join("/")}.${format}`;
  const parts = publicId.split("/");
  const name = nameOverride || (typeof raw.display_name === "string" && raw.display_name.trim()) ||
    (typeof raw.filename === "string" && raw.filename.trim()) || parts.at(-1)!;
  const folder = typeof raw.asset_folder === "string" ? raw.asset_folder : typeof raw.folder === "string" ? raw.folder : parts.slice(0, -1).join("/");
  return { assetId, publicId, name, folder, uploadedAt: new Date(date).toISOString(), width, height, format, bytes,
    url: base + delivery, thumbnailUrl: `${base}c_fill,g_auto,w_360,h_270,q_auto,f_webp/${delivery}`,
    previewUrl: `${base}c_limit,w_1600,h_1600,q_auto,f_webp/${delivery}` };
}

function utcBoundary(value: string, followingDay = false) {
  if (!datePattern.test(value)) throw new PortfolioError(422, "Choose a valid upload date range.");
  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new PortfolioError(422, "Choose a valid upload date range.");
  if (followingDay) date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString();
}

const quote = (value: string) => JSON.stringify(value);

function searchQuery(query: URLSearchParams) {
  const sort = query.get("sort") ?? "newest";
  if (!Object.hasOwn(sorts, sort)) throw new PortfolioError(422, "Choose a valid image sort order.");
  const from = query.get("from");
  const to = query.get("to");
  if (Boolean(from) !== Boolean(to) || (from && to && from > to)) throw new PortfolioError(422, "Choose a valid upload date range.");
  const name = query.get("q")?.trim() ?? "";
  const folder = query.get("folder")?.trim() ?? "";
  const cursor = query.get("cursor");
  const formats = [...new Set(query.getAll("format"))].sort();
  if (name.length > 120 || folder.length > 240 || (cursor?.length ?? 0) > 1024 ||
    /[\u0000-\u001f\u007f]/.test(name + folder) || formats.length > 12 || formats.some((value) => !formatPattern.test(value))) {
    throw new PortfolioError(422, "Choose valid image filters.");
  }
  const clauses = ["resource_type:image", "type:upload", "status:active"];
  if (name) {
    const terms = [`filename:${quote(name)}`, `display_name:${quote(name)}`, `public_id=${quote(name)}`];
    if (/^[\p{L}\p{N}_]+$/u.test(name)) terms.push(`filename:${name}*`);
    clauses.push(`(${terms.join(" OR ")})`);
  }
  if (folder) clauses.push(`(asset_folder=${quote(folder)} OR folder=${quote(folder)})`);
  if (formats.length) clauses.push(`format=(${formats.join(" OR ")})`);
  if (from && to) clauses.push(`uploaded_at>=${quote(utcBoundary(from))}`, `uploaded_at<${quote(utcBoundary(to, true))}`);
  clauses.push("-access_mode:authenticated");
  return { expression: clauses.join(" AND "), sort_by: sorts[sort as keyof typeof sorts], max_results: pageSize,
    ...(cursor ? { next_cursor: cursor } : {}) };
}

export function searchSpaces(query: URLSearchParams): Promise<SearchResult> {
  const body = JSON.stringify(searchQuery(query));
  const key = `${cloudinaryConfig().cloud}:${body}`;
  const existing = searches.get(key);
  if (query.get("refresh") !== "1" && existing && existing.expiry > Date.now()) return existing.result;
  const result = adminRequest("search", { method: "POST", headers: { "Content-Type": "application/json" }, body }).then((data) => {
    if (!Array.isArray(data.resources)) throw new PortfolioError(502, "Cloudinary returned an incomplete image list.");
    const items = data.resources.map((raw) => assetFromCloudinary(raw)).filter((asset) => asset !== null);
    return { items, nextCursor: typeof data.next_cursor === "string" ? data.next_cursor : null,
      total: items.length === data.resources.length && Number.isSafeInteger(data.total_count) ? data.total_count as number : null };
  });
  searches.set(key, { expiry: Date.now() + 15_000, result });
  if (searches.size > 100) searches.delete(searches.keys().next().value!);
  result.catch(() => { if (searches.get(key)?.result === result) searches.delete(key); });
  return result;
}

export async function spacesAsset(id: string) {
  if (!mediaIdPattern.test(id)) throw new PortfolioError(404, "This Spaces image was not found.");
  const asset = assetFromCloudinary(await adminRequest(id));
  if (!asset || asset.assetId !== id) throw new PortfolioError(404, "This Spaces image is no longer available.");
  return asset;
}

export async function spacesPortfolioImage(id: string) {
  const { assetId, publicId, url, width, height, format } = await spacesAsset(id);
  if (!portfolioCoverFormats.includes(format)) throw new PortfolioError(422, "Choose a JPG, PNG, or WebP cover image.");
  return { assetId, publicId, url, width, height };
}

export async function checkExistingPortfolioImage<T extends { assetId?: string; publicId?: string; url: string }>(image: T) {
  try {
    if (image.assetId) {
      return { ...image, assetId: (await spacesPortfolioImage(image.assetId)).assetId };
    }
    const publicId = image.publicId || [...cloudinaryPublicIds(image.url, cloudinaryConfig().cloud, false)].at(-1);
    if (!publicId) return image;
    const asset = assetFromCloudinary(await adminRequest(`image/upload/${encodeURIComponent(publicId)}`));
    if (!asset || asset.publicId !== publicId) throw new PortfolioError(404, "This image is no longer available.");
    return { ...image, publicId, assetId: asset.assetId };
  } catch (error) {
    if (error instanceof PortfolioError && error.status === 404) {
      throw new PortfolioError(422, "The current cover image is unavailable. Choose a different cover image.");
    }
    throw error;
  }
}

async function managedAssets(assets: SpacesAsset[]) {
  if (!assets.length) return [];
  try {
    const db = await mediaDatabase();
    const [references, states] = await Promise.all([
      mediaContentCollections(db).then((collections) => readMediaReferences(db, collections)),
      mediaStates(db).find({ _id: { $in: assets.map((asset) => mediaStateId(asset.assetId)) } }).toArray(),
    ]);
    const stateById = new Map(states.map((state) => [state._id, state.status]));
    return assets.filter((asset) => stateById.get(mediaStateId(asset.assetId)) !== "deleted").map((asset) => {
      const usages = mediaLocations(references, asset);
      const usage = stateById.has(mediaStateId(asset.assetId)) ? "pending" : usages.length ? "inUse" : "unused";
      return { ...asset, usage, usages };
    });
  } catch {
    return assets.map((asset) => ({ ...asset, usage: "unknown", usages: [] }));
  }
}

export async function searchManagedSpaces(query: URLSearchParams) {
  const filter = query.get("usage") || "all";
  if (!["all", "inUse", "unused"].includes(filter)) throw new PortfolioError(422, "Choose a valid image usage filter.");
  let page = await searchSpaces(query);
  let assets = await managedAssets(page.items);
  if (filter === "all") return { ...page, items: assets, total: assets.length === page.items.length ? page.total : null };
  const limit = 4;
  query = new URLSearchParams(query);
  for (let attempt = 1; attempt <= limit; attempt++) {
    if (assets.some((asset) => asset.usage === "unknown")) {
      throw new PortfolioError(503, "Image usage could not be checked. Try again shortly.");
    }
    const items = assets.filter((asset) => asset.usage === filter);
    if (items.length || !page.nextCursor || attempt === limit) {
      return { items, nextCursor: page.nextCursor, total: query.has("cursor") || page.nextCursor ? null : items.length };
    }
    query.set("cursor", page.nextCursor);
    page = await searchSpaces(query);
    assets = await managedAssets(page.items);
  }
  throw new Error("Spaces usage query did not complete.");
}

export async function managedSpacesAsset(id: string) {
  if (!mediaIdPattern.test(id)) throw new PortfolioError(404, "This Spaces image was not found.");
  const raw = await adminRequest(id).catch(async (error: unknown) => {
    if (error instanceof PortfolioError && error.status === 404) {
      // A provider response may have been lost after the asset was removed.
      // A later verified 404 can safely finalize the existing deletion claim.
      try {
        const states = mediaStates(await mediaDatabase());
        const result = await states.updateOne({ _id: mediaStateId(id), status: "deleting" }, { $set: { status: "deleted" } });
        if (result.modifiedCount) searches.clear();
      } catch {
        // Preserve the existing claim so the operation can be retried.
      }
    }
    throw error;
  });
  const asset = assetFromCloudinary(raw);
  if (!asset || asset.assetId !== id) throw new PortfolioError(404, "This Spaces image is no longer available.");
  const [result] = await managedAssets([asset]);
  if (!result) throw new PortfolioError(404, "This Spaces image is no longer available.");
  return result;
}

export async function deleteSpacesAsset(id: string) {
  if (!mediaIdPattern.test(id)) throw new PortfolioError(404, "This Spaces image was not found.");
  const db = await mediaDatabase();
  const _id = mediaStateId(id);
  const states = mediaStates(db);
  const prior = await states.findOne({ _id });
  if (prior?.status === "deleted") return;

  // A prior transaction already verified this immutable ID and claimed deletion.
  // It remains blocked for new references if a provider request later needs retrying.
  const asset = prior ?? await spacesAsset(id);
  const collections = await mediaContentCollections(db);
  const claimed = await mediaWriteTransaction(db, async (session) => {
    const existing = await states.findOne({ _id }, { session });
    if (existing?.status === "deleted") return false;
    const references = await readMediaReferences(db, collections, session);
    if (mediaLocations(references, { assetId: id, publicId: asset.publicId }).length) {
      throw new PortfolioError(409, "This image is in use. Replace or remove it from linked content before deleting it.");
    }
    await states.updateOne({ _id }, { $setOnInsert: { status: "deleting", publicId: asset.publicId, startedAt: new Date() } }, { session, upsert: true });
    return true;
  });
  if (!claimed) return;
  try {
    await destroySpacesImage(id);
  } catch (error) {
    // Resolve a lost response only when the immutable asset is verified absent.
    const exists = await adminRequest(id).then(() => true, (failure: unknown) => {
      if (failure instanceof PortfolioError && failure.status === 404) return false;
      throw error;
    });
    if (exists) throw error;
  }
  await states.updateOne({ _id }, { $set: { status: "deleted" } });
  searches.clear();
}

export async function uploadSpacesImage(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  if (!/^multipart\/form-data(?:;|$)/i.test(contentType)) throw new PortfolioError(415, "Send an image as multipart form data.");
  const bytes = await portfolioRequestBytes(request, maxImageBytes + 32 * 1024);
  let form: FormData;
  try { form = await new Response(bytes, { headers: { "content-type": contentType } }).formData(); }
  catch { throw new PortfolioError(400, "The image upload could not be read."); }
  const incoming = form.get("image");
  if (form.getAll("image").length !== 1 || !(incoming instanceof File)) throw new PortfolioError(422, "Choose one JPG, PNG, or WebP image.");
  const file = await readImage(incoming, true);
  const name = incoming.name.split(/[\\/]/).at(-1)?.replace(/\.[^.]+$/, "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 90);
  const { result } = await uploadCloudinaryImage(file!, name);
  const asset = assetFromCloudinary({ ...result, type: result.type ?? "upload" }, name);
  if (!asset) throw new PortfolioError(502, "Cloudinary returned incomplete details for this image.");
  searches.clear();
  return asset;
}
