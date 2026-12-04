import { hiddenWebsiteItems, setWebsiteItemHidden } from "./content-visibility";
import { createHash } from "node:crypto";
import type { Db, ClientSession } from "mongodb";
import { PortfolioError } from "./http-response";
import { mediaWriteTransaction, requireUsableMedia } from "./media-references";
import { getDatabase } from "./mongodb";
import { spacesPortfolioImage } from "./spaces";
import type { ContentInput } from "./website-content-input";
import {
  contentBucketLimit, contentDefaults, contentPermissions, isOriginalContent, publicContent,
  type ContentImage, type ContentKind, type ContentValue, type StoredContent,
} from "./website-content-model";

const metadataCollection = "website_content_state";
const creationCollection = "website_content_requests";
const faqId = "faqs";

type State = { _id: string; revision: number };
type CreateRequest = { _id: string; hash: string };

const records = (db: Db, kind: ContentKind) => db.collection<StoredContent>(`website_${kind}`);
const states = (db: Db) => db.collection<State>(metadataCollection);

function conflict() {
  return new PortfolioError(409, "Website content changed on another device. Reload the list before saving.");
}

function missing() {
  return new PortfolioError(404, "This content item was not found.");
}

function defaultsFor(kind: ContentKind): StoredContent[] {
  return contentDefaults[kind];
}

async function initializeOriginals(db: Db, kind: Exclude<ContentKind, "integrations">, session: ClientSession) {
  if (await states(db).findOne({ _id: kind }, { session })) return;
  if (kind === "services") {
    // Keep edits from the virtual originals even if they predate the materialized seed.
    await records(db, kind).bulkWrite(contentDefaults.services.map(({ _id, ...entry }) => ({
      updateOne: { filter: { _id }, update: { $setOnInsert: entry }, upsert: true },
    })), { session });
  } else {
    await records(db, kind).insertMany(contentDefaults.faqs, { session });
  }
  await states(db).insertOne({ _id: kind, revision: 0 }, { session });
}

function sortContent(entries: StoredContent[]) {
  return entries.sort((a, b) => a.position - b.position || a._id.localeCompare(b._id));
}

async function listRecords(db: Db, kind: ContentKind, session?: ClientSession) {
  if (kind === "faqs" && !await states(db).findOne({ _id: faqId }, { session, projection: { _id: 1 } })) {
    return defaultsFor(kind);
  }
  const saved = await records(db, kind).find({}, { session, timeoutMS: 5_000 }).toArray();
  if (kind === "faqs") return sortContent(saved);
  const custom = saved.filter((entry) => !isOriginalContent(kind, entry._id));
  if (kind === "integrations") {
    return [...defaultsFor(kind), ...sortContent(custom)];
  }
  const savedById = new Map(saved.map((entry) => [entry._id, entry]));
  return [
    ...defaultsFor(kind).map((entry) => savedById.get(entry._id) ?? entry),
    ...sortContent(custom),
  ];
}

export async function readAdminWebsiteContent(db: Db, kind: ContentKind) {
  if (kind !== "integrations" && !await states(db).findOne({ _id: kind })) {
    await mediaWriteTransaction(db, (session) => initializeOriginals(db, kind, session));
  }
  if (kind !== "faqs") {
    const [items, hidden] = await Promise.all([listRecords(db, kind), hiddenWebsiteItems(db, kind)]);
    return { items: items.map((item) => ({ ...item, hidden: hidden.includes(item._id) })), revision: 0 };
  }
  return db.client.withSession((session) => session.withTransaction(async () => {
    const { revision } = (await states(db).findOne({ _id: faqId }, { session }))!;
    const items = await listRecords(db, kind, session);
    return { items, revision };
  }, { readConcern: { level: "snapshot" }, timeoutMS: 8_000 }));
}

export async function readPublicWebsiteContent(db?: Db) {
  const kinds = ["services", "integrations", "faqs"] as const;
  const database = db ?? (process.env.MONGODB_URI?.trim() ? await getDatabase() : null);
  if (!database) return defaultWebsiteContent();
  const [services, integrations, faqs] = await Promise.all(kinds.map(async (kind) => {
    const [items, hidden] = await Promise.all([
      listRecords(database, kind), kind === "faqs" ? ([] as string[]) : hiddenWebsiteItems(database, kind),
    ]);
    return items.filter((item) => !hidden.includes(item._id)).map(publicContent);
  }));
  return { services, integrations, faqs };
}

export function defaultWebsiteContent() {
  return {
    services: contentDefaults.services.map(publicContent),
    integrations: contentDefaults.integrations.map(publicContent),
    faqs: contentDefaults.faqs.map(publicContent),
  };
}

function currentValue(kind: ContentKind, id: string, record: StoredContent | null) {
  return record ?? (kind === "services" ? contentDefaults.services.find((entry) => entry._id === id) ?? null : null);
}

function selectTranslation<T>(incoming: T | null | undefined, previous?: T) {
  const hi = incoming === undefined ? previous : incoming;
  return hi == null ? {} : { hi };
}

async function availableImages(input: ContentInput, current?: ContentValue) {
  const images = new Map<string, ContentImage>();
  if (current?.kind === "services" || current?.kind === "integrations") {
    if (current.image?.assetId) images.set(current.image.assetId, current.image);
    if (current.kind === "integrations") {
      for (const chip of current.chips) {
        if (chip.image?.assetId) images.set(chip.image.assetId, chip.image);
      }
    }
  }
  if (input.kind === "faqs") return images;
  const ids = new Set(
    [input.imageAssetId, ...(input.kind === "integrations" ? input.chips.map((chip) => chip.imageAssetId) : [])]
      .filter((id): id is string => typeof id === "string" && !images.has(id)),
  );
  const requested = [...ids];
  for (let index = 0; index < requested.length; index += 4) {
    await Promise.all(requested.slice(index, index + 4).map(async (id) => {
      try {
        images.set(id, await spacesPortfolioImage(id));
      } catch (error) {
        if (error instanceof PortfolioError && error.status === 404) {
          throw new PortfolioError(422, "An image is no longer available in Spaces. Choose a different image.");
        }
        throw error;
      }
    }));
  }
  return images;
}

async function prepareValue(input: ContentInput, current?: ContentValue): Promise<ContentValue> {
  if (input.kind === "faqs") {
    return { kind: "faqs", en: input.en, ...selectTranslation(input.hi, current?.kind === "faqs" ? current.hi : undefined) };
  }
  const images = await availableImages(input, current);
  const mainImage = input.imageAssetId === undefined
    ? (current?.kind === "services" || current?.kind === "integrations" ? current.image : undefined)
    : input.imageAssetId ? images.get(input.imageAssetId) : undefined;
  const iconProps = mainImage ? { image: mainImage } : {};
  if (input.kind === "services") {
    const previous = current?.kind === "services" ? current : undefined;
    return {
      kind: "services", icon: previous?.icon ?? "globe", tone: previous?.tone ?? "blue",
      en: input.en, ...selectTranslation(input.hi, previous?.hi), ...iconProps,
    };
  }
  const previous = current?.kind === "integrations" ? current : undefined;
  return {
    kind: "integrations", icon: "plug", tone: "violet", en: input.en,
    ...selectTranslation(input.hi, previous?.hi), ...iconProps,
    chips: input.chips.map(({ name, imageAssetId }) => ({
      name, ...(imageAssetId ? { image: images.get(imageAssetId)! } : {}),
    })),
  };
}

async function verifyReferences(db: Db, value: ContentValue, session: ClientSession) {
  if (value.kind === "faqs") return;
  const refs = [value.image, ...(value.kind === "integrations" ? value.chips.map((chip) => chip.image) : [])];
  const checked = new Set<string>();
  for (const image of refs) {
    if (!image) continue;
    const id = image.assetId ?? image.url;
    if (checked.has(id)) continue;
    await requireUsableMedia(db, image, session);
    checked.add(id);
  }
}

async function replayCreation(db: Db, kind: ContentKind, id: string, hash: string, session?: ClientSession) {
  const existing = await db.collection<CreateRequest>(creationCollection).findOne({ _id: `${kind}:${id}` }, { session });
  if (!existing) return null;
  if (existing.hash !== hash) throw new PortfolioError(409, "This publishing request was already used. Reload the latest content.");
  const current = await records(db, kind).findOne({ _id: id }, { session });
  if (!current) throw new PortfolioError(409, "This item was already published and then removed.");
  return current;
}

async function stepFaqRevision(db: Db, session: ClientSession) {
  await states(db).updateOne({ _id: faqId }, { $inc: { revision: 1 } }, { session });
}

export async function createWebsiteContent(db: Db, input: ContentInput, requestId: string) {
  const { kind } = input;
  const id = `custom-${requestId}`;
  const hash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
  const replay = await replayCreation(db, kind, id, hash);
  if (replay) return { item: replay, created: false };
  const value = await prepareValue(input);
  return mediaWriteTransaction(db, async (session) => {
    if (kind !== "integrations") await initializeOriginals(db, kind, session);
    const replay = await replayCreation(db, kind, id, hash, session);
    if (replay) return { item: replay, created: false };
    const collection = records(db, kind);
    const customFilter = kind === "faqs" ? {} : { _id: { $regex: /^custom-/ } };
    const count = await collection.countDocuments(customFilter, { session });
    const seeded = kind === "faqs" ? 0 : defaultsFor(kind).length;
    if (count + seeded >= contentBucketLimit) {
      throw new PortfolioError(409, "This section has reached its content limit.");
    }
    const latest = await collection.findOne({}, { sort: { position: -1 }, session, projection: { position: 1 } });
    const position = Math.max(seeded, (latest?.position ?? -1) + 1);
    const item = { _id: id, version: 1, position, value };
    await verifyReferences(db, value, session);
    await collection.insertOne(item, { session });
    await db.collection<CreateRequest>(creationCollection).insertOne({ _id: `${kind}:${id}`, hash }, { session });
    if (kind === "faqs") await stepFaqRevision(db, session);
    return { item, created: true };
  });
}

export async function updateWebsiteContent(db: Db, id: string, version: number, input: ContentInput) {
  const { kind } = input;
  if (!contentPermissions(kind, id).isEditable) throw new PortfolioError(403, "Original website integrations are read-only.");
  const collection = records(db, kind);
  const stored = await collection.findOne({ _id: id });
  const initial = currentValue(kind, id, stored)
    ?? (kind === "faqs" && !await states(db).findOne({ _id: faqId })
      ? contentDefaults.faqs.find((entry) => entry._id === id) : null);
  if (!initial) throw missing();
  if (initial.version !== version) throw conflict();
  const value = await prepareValue(input, initial.value);
  return mediaWriteTransaction(db, async (session) => {
    if (kind !== "integrations") await initializeOriginals(db, kind, session);
    const stored = await collection.findOne({ _id: id }, { session });
    const current = currentValue(kind, id, stored);
    if (!current) throw missing();
    if (current.version !== version) throw conflict();
    await verifyReferences(db, value, session);
    const next = { ...current, version: current.version + 1, value };
    if (stored) await collection.replaceOne({ _id: id }, next, { session });
    else await collection.insertOne(next, { session });
    return next;
  });
}

export async function deleteWebsiteContent(db: Db, kind: ContentKind, id: string, version: number) {
  if (!contentPermissions(kind, id).isDeletable) throw new PortfolioError(403, "Original website content cannot be deleted.");
  await mediaWriteTransaction(db, async (session) => {
    if (kind !== "integrations") await initializeOriginals(db, kind, session);
    const collection = records(db, kind);
    const current = await collection.findOne({ _id: id }, { session, projection: { version: 1 } });
    if (!current) throw missing();
    if (current.version !== version) throw conflict();
    await collection.deleteOne({ _id: id }, { session });
    if (kind === "faqs") await stepFaqRevision(db, session);
  });
}

export async function reorderWebsiteFaqs(db: Db, ids: string[], revision: number) {
  return mediaWriteTransaction(db, async (session) => {
    await initializeOriginals(db, "faqs", session);
    const current = await states(db).findOne({ _id: faqId }, { session });
    if (current?.revision !== revision) throw conflict();
    const collection = records(db, "faqs");
    const items = await listRecords(db, "faqs", session);
    const byId = new Map(items.map((item) => [item._id, item]));
    if (ids.length !== items.length || new Set(ids).size !== items.length || ids.some((id) => !byId.has(id))) throw conflict();
    const sorted = ids.map((id, position) => ({ ...byId.get(id)!, position }));
    const changed = sorted.filter((item) => byId.get(item._id)?.position !== item.position);
    if (!changed.length) return { items: sorted, revision };
    await collection.bulkWrite(changed.map(({ _id, position }) => ({
      updateOne: { filter: { _id }, update: { $set: { position } } },
    })), { session });
    await stepFaqRevision(db, session);
    return { items: sorted, revision: revision + 1 };
  });
}

export async function setWebsiteContentHidden(db: Db, kind: ContentKind, id: string, hidden: boolean) {
  if (kind === "faqs") throw new PortfolioError(422, "Choose a service or integration.");
  if (!isOriginalContent(kind, id) && !await records(db, kind).findOne({ _id: id })) throw missing();
  await setWebsiteItemHidden(db, kind, id, hidden);
}
