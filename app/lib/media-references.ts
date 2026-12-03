import { MongoServerError, type ClientSession, type Db, type Document } from "mongodb";
import { getDatabase } from "./mongodb";
import { cloudinaryConfig } from "./portfolio-image";
import { PortfolioError } from "./portfolio-http";

export const mediaIdPattern = /^[a-f\d]{32}$/i;
export type MediaLocation = { label: string; projectId?: string; draftId?: string };
type Reference = { assetId?: string; publicId?: string; url?: string };
type DraftReference = Reference & { id: string; title: string; type?: "website-content" };
type DraftReferences = { _id: string; references: DraftReference[] };
export type MediaState = { _id: string; status: "deleting" | "deleted"; publicId: string; startedAt: Date };
const durability = { writeConcern: { w: "majority" as const }, readConcern: { level: "majority" as const } };
const guardId = "media-references";
const draftsName = "media_draft_references";
const stateName = "media_deletions";
const guardName = "media_reference_guard";
// These models store credentials, scheduling information, and notification records only.
const noMedia = new Set([
  "admin_credentials", "admin_sessions", "admin_biometric_keys", "admin_rate_limits", "admin_auth_audit",
  "appointments", "appointment_settings", "admin_notification_preferences", "admin_notification_devices",
  "notification_jobs", "notification_delivery_logs", "notification_worker_leases", draftsName, stateName, guardName,
  "website_content_state", "website_content_requests",
  "website_analytics_visits",
]);

export async function mediaDatabase() {
  if (!process.env.MONGODB_URI?.trim()) throw new PortfolioError(503, "Image usage could not be checked. Try again shortly.");
  return getDatabase();
}

export async function mediaWriteTransaction<T>(db: Db, operation: (session: ClientSession) => Promise<T>) {
  const guard = db.collection<{ _id: string; revision: number }>(guardName, durability);
  if (!await guard.findOne({ _id: guardId }, { projection: { _id: 1 } })) {
    try {
      await guard.updateOne({ _id: guardId }, { $setOnInsert: { revision: 0 } }, { upsert: true });
    } catch (error) {
      if (!(error instanceof MongoServerError) || error.code !== 11000) throw error;
    }
  }
  return db.client.withSession((session) => session.withTransaction(async () => {
    // Taking the write lock first makes concurrent writers retry with a fresh snapshot.
    const updated = await guard.updateOne({ _id: guardId }, { $inc: { revision: 1 } }, { session });
    if (!updated.matchedCount) throw new Error("The media reference guard is unavailable.");
    return operation(session);
  }, { ...durability, readConcern: { level: "snapshot" }, readPreference: "primary", timeoutMS: 12_000 }));
}

export function mediaStates(db: Db) {
  return db.collection<MediaState>(stateName, durability);
}

export function mediaStateId(assetId: string) {
  return `${cloudinaryConfig().cloud}:${assetId.toLowerCase()}`;
}

export async function requireUsableMedia(db: Db, image: Reference, session: ClientSession) {
  const cloud = cloudinaryConfig().cloud;
  const state = image.assetId
    ? await mediaStates(db).findOne({ _id: mediaStateId(image.assetId) }, { session })
    : image.publicId ? await mediaStates(db).findOne({ _id: { $regex: `^${cloud}:` }, publicId: image.publicId }, { session }) : null;
  if (state) throw new PortfolioError(422, "This image is no longer available. Choose a different image from Spaces.");
}

const decode = (value: string) => {
  try { return decodeURIComponent(value); } catch { return value; }
};

export function cloudinaryPublicIds(value: string, cloud: string, includeLayers = true) {
  const ids = new Set<string>();
  for (const part of value.match(/(?:https?:)?\/\/[^\s"'<>()[\]]+/gi) ?? []) {
    let url: URL;
    try { url = new URL(part.startsWith("//") ? `https:${part}` : part); } catch { continue; }
    const path = url.pathname.split("/").slice(1).map(decode);
    if (url.hostname === "res.cloudinary.com") {
      if (path.shift() !== cloud) continue;
    } else if (url.hostname !== `${cloud}-res.cloudinary.com`) {
      continue;
    }
    const kind = path.shift();
    if (kind === "image") {
      if (path.shift() !== "upload") continue;
    } else if (kind !== "images") {
      continue;
    }
    const version = path.findIndex((segment) => /^v\d+$/.test(segment));
    if (includeLayers) {
      for (const transform of path.slice(0, version >= 0 ? version : -1)) {
        for (const layer of transform.matchAll(/(?:^|,)(?:l|u)_(?!text:|fetch:|video:)([A-Za-z0-9_:.%-]+)/g)) {
          ids.add(layer[1].replaceAll(":", "/"));
        }
      }
    }
    const original = version >= 0 ? path.slice(version + 1) : path;
    // An unversioned URL may start with a transformation or a similarly named folder.
    // Keep each plausible ID so an ambiguous legacy URL never permits deletion.
    for (let start = 0; start < original.length; start++) {
      const candidate = original.slice(start, kind === "images" ? -1 : undefined).join("/");
      if (candidate) ids.add(candidate.replace(/\.[a-z\d]{1,10}$/i, ""));
      if (version >= 0 || !/^(?:[a-z]{1,3}_|\$|s--)/i.test(original[start])) break;
    }
  }
  return ids;
}

type ReferenceIndex = { byAsset: Map<string, MediaLocation[]>; byPublic: Map<string, MediaLocation[]> };

function remember(map: Map<string, MediaLocation[]>, value: string, location: MediaLocation) {
  const all = map.get(value) ?? [];
  if (!all.some((item) => item.label === location.label && item.projectId === location.projectId && item.draftId === location.draftId)) all.push(location);
  map.set(value, all);
}

function scanRecord(value: unknown, path: string[], location: (path: string[]) => MediaLocation, cloud: string, index: ReferenceIndex) {
  if (typeof value === "string") {
    const name = path.at(-1)?.replaceAll("_", "").toLowerCase();
    if ((name === "assetid" || name === "cloudinaryassetid") && mediaIdPattern.test(value)) {
      remember(index.byAsset, value.toLowerCase(), location(path.slice(0, -1)));
    }
    if ((name === "publicid" || name === "cloudinarypublicid") && value && !value.includes("://")) {
      remember(index.byPublic, decode(value), location(path.slice(0, -1)));
    }
    for (const publicId of cloudinaryPublicIds(value, cloud)) {
      const field = ["url", "thumbnailurl", "previewurl", "secureurl"].includes(name ?? "") ? path.slice(0, -1) : path;
      remember(index.byPublic, publicId, location(field));
    }
  } else if (Array.isArray(value)) {
    value.forEach((item, position) => scanRecord(item, [...path, `${position + 1}`], location, cloud, index));
  } else if (value && Object.getPrototypeOf(value) === Object.prototype) {
    for (const [field, item] of Object.entries(value)) scanRecord(item, [...path, field], location, cloud, index);
  }
}

export async function mediaContentCollections(db: Db) {
  const existing = await db.listCollections({ type: "collection" }, { nameOnly: true }).toArray();
  // Include the modeled content collections even when they have no records yet.
  return [...new Set(["portfolio_projects", "portfolio_categories", "website_services", "website_integrations", ...existing.map(({ name }) => name)])]
    .filter((name) => !noMedia.has(name) && !name.startsWith("system."));
}

const readable = (name: string) => name.replaceAll("_", " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (first) => first.toUpperCase());

function contentLocation(collection: string, document: Document, path: string[]): MediaLocation {
  if (collection === "portfolio_projects") {
    const project = document.en?.name || document.en?.title || "Project";
    const section = path[0] === "image" ? "Cover image" : path.map(readable).join(" → ");
    return { label: ["Portfolio", project, section].filter(Boolean).join(" → "), projectId: String(document._id) };
  }
  if (collection === "website_services" || collection === "website_integrations") {
    const name = document.value?.en?.title || String(document._id);
    const group = collection === "website_services" ? "Our Services" : "Integrations & Automation";
    const chipPosition = path[1] === "chips" ? Number(path[2]) - 1 : -1;
    const chipName = chipPosition >= 0 ? document.value?.chips?.[chipPosition]?.name : undefined;
    return { label: [group, name, chipName ? `Technology chip · ${chipName}` : "Icon"].join(" → ") };
  }
  const name = collection === "portfolio_categories" && typeof document.en === "string" ? document.en : `Record ${String(document._id)}`;
  return { label: [readable(collection), name, ...path.map(readable)].join(" → ") };
}

export async function readMediaReferences(db: Db, collections: string[], session?: ClientSession) {
  const index: ReferenceIndex = { byAsset: new Map(), byPublic: new Map() };
  const cloud = cloudinaryConfig().cloud;
  for (const collection of collections) {
    const records = db.collection(collection, durability).find({}, { session, timeoutMS: 8_000 });
    for await (const record of records) {
      scanRecord(record, [], (path) => contentLocation(collection, record, path), cloud, index);
    }
  }
  const drafts = db.collection<DraftReferences>(draftsName, durability).find({ _id: { $regex: `^${cloud}:` } }, { session, timeoutMS: 8_000 });
  for await (const { references } of drafts) {
    for (const draft of references) {
      const field = draft.type === "website-content" ? "Image" : "Cover image";
      scanRecord(draft, [], () => ({ label: `Drafts → ${draft.title} → ${field}`, draftId: draft.id }), cloud, index);
    }
  }
  return index;
}

export function mediaLocations(index: ReferenceIndex, asset: { assetId: string; publicId: string }) {
  const locations = new Map<string, MediaLocation>();
  for (const location of [...(index.byAsset.get(asset.assetId.toLowerCase()) ?? []), ...(index.byPublic.get(asset.publicId) ?? [])]) {
    locations.set(JSON.stringify(location), location);
  }
  return [...locations.values()];
}

export async function registerMediaDrafts(db: Db, device: string, references: DraftReference[]) {
  const cloud = cloudinaryConfig().cloud;
  const _id = `${cloud}:${device}`;
  await mediaWriteTransaction(db, async (session) => {
    const states = await mediaStates(db).find({
      _id: { $regex: `^${cloud}:` },
      $or: [
        { _id: { $in: references.flatMap((reference) => reference.assetId ? [mediaStateId(reference.assetId)] : []) } },
        { publicId: { $in: references.flatMap((reference) => [
          ...(reference.publicId ? [reference.publicId] : []),
          ...cloudinaryPublicIds(reference.url ?? "", cloud),
        ]) } },
      ],
    }, { session }).toArray();
    const blockedAssets = new Set(states.map((state) => state._id));
    const blockedPublic = new Set(states.map((state) => state.publicId));
    const usable = references.filter((reference) => reference.assetId
      ? !blockedAssets.has(mediaStateId(reference.assetId))
      : ![reference.publicId, ...cloudinaryPublicIds(reference.url ?? "", cloud)].some((id) => id && blockedPublic.has(id)));
    const drafts = db.collection<DraftReferences>(draftsName, durability);
    if (usable.length) await drafts.updateOne({ _id }, { $set: { references: usable } }, { session, upsert: true });
    else await drafts.deleteOne({ _id }, { session });
  });
}
