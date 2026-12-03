import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import { MongoClient } from "mongodb";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/cache") return nextResolve("next/cache.js", context);
    if (specifier.startsWith(".") && !/\.[a-z0-9]+$/i.test(specifier) && context.parentURL) {
      const source = new URL(`${specifier}.ts`, context.parentURL);
      if (existsSync(source)) return nextResolve(source.href, context);
    }
    return nextResolve(specifier, context);
  },
});

const { faq, integrations, services } = await import("../app/components/content-data.ts");
const { adminContent, contentDefaults, publicContent } = await import("../app/lib/website-content-model.ts");
const { parseContentInput, parseContentKind, parseContentRequestId, parseFaqOrder } = await import("../app/lib/website-content-input.ts");
const {
  createWebsiteContent, deleteWebsiteContent, readAdminWebsiteContent, readPublicWebsiteContent, reorderWebsiteFaqs, updateWebsiteContent,
} = await import("../app/lib/website-content.ts");
const { mediaContentCollections, mediaLocations, readMediaReferences, registerMediaDrafts } = await import("../app/lib/media-references.ts");
const { deleteSpacesAsset } = await import("../app/lib/spaces.ts");
const listRoute = await import("../app/api/admin/website-content/[kind]/route.ts");
const itemRoute = await import("../app/api/admin/website-content/[kind]/[id]/route.ts");

const origin = "http://localhost:3000";
const serviceInput = (title, imageAssetId) => parseContentInput("services", {
  en: { title, description: "A synthetic service description.", features: ["Design", "Development"] },
  ...(imageAssetId !== undefined ? { imageAssetId } : {}),
});
const integrationInput = (title, assetId) => parseContentInput("integrations", {
  en: { title, features: ["Synchronization", "Monitoring"] },
  chips: [{ name: "Test platform", ...(assetId ? { imageAssetId: assetId } : {}) }],
});
const faqInput = (question) => parseContentInput("faqs", { en: { question, answer: "First paragraph\n\nSecond paragraph." } });

test("original cards and questions retain source order, localized values, and permissions", async () => {
  const originals = contentDefaults;
  assert.deepEqual(originals.services.map((record) => record._id), services.map(({ id }) => id));
  for (const [index, record] of originals.services.entries()) {
    const item = adminContent(record, origin);
    assert.equal(item.icon, services[index].icon);
    assert.deepEqual(item.en, services[index].copy.en);
    assert.deepEqual(item.hi, services[index].copy.hi);
    assert.equal(item.isEditable, true);
    assert.equal(item.isDeletable, false);
    await assert.rejects(deleteWebsiteContent(undefined, "services", item.id, item.version), { status: 403 });
  }
  for (const [index, item] of originals.integrations.entries()) {
    const card = adminContent(item, origin);
    assert.deepEqual(card.en, integrations[index].copy.en);
    assert.deepEqual(card.hi, integrations[index].copy.hi);
    assert.deepEqual(card.chips.map((chip) => chip.logoUrl), integrations[index].providers.map((chip) => `${origin}/integration-logos/${chip.logo}`));
    assert.equal(card.isEditable, false);
    assert.equal(card.isDeletable, false);
    await assert.rejects(updateWebsiteContent(undefined, card.id, 0, integrationInput("Protected")), { status: 403 });
    await assert.rejects(deleteWebsiteContent(undefined, "integrations", card.id, 0), { status: 403 });
  }
  assert.deepEqual(originals.faqs.map(({ value }) => [value.en.question, value.en.answer]), faq.en);
  assert.deepEqual(originals.faqs.map(({ value }) => [value.hi.question, value.hi.answer]), faq.hi);
  for (const record of originals.faqs) {
    assert.equal(adminContent(record, origin).isDeletable, true);
  }
});

test("validates managers' content input and never serializes media identity or write metadata publicly", () => {
  assert.throws(() => parseContentKind("system"), { status: 404 });
  assert.throws(() => parseContentRequestId("invalid-request"), { status: 422 });
  assert.throws(() => parseContentInput("services", {
    en: { title: "Service", description: "A valid description.", features: [] }, isDeletable: true,
  }), { status: 422 });
  assert.throws(() => serviceInput("Service", "https://example.test/icon.png"), { status: 422 });
  assert.throws(() => parseFaqOrder({ ids: ["website-faq-test", "website-faq-test"], revision: 0 }), { status: 422 });
  assert.throws(() => parseContentInput("integrations", {
    en: { title: "Tool", features: Array.from({ length: 31 }, () => "Test") }, chips: [],
  }), { status: 422 });
  assert.equal(serviceInput("a".repeat(120)).en.title.length, 120);
  assert.throws(() => serviceInput("a".repeat(121)), { status: 422 });
  assert.throws(() => serviceInput("Two\nlines"), { status: 422 });
  assert.equal(faqInput("Custom question?").en.answer, "First paragraph\n\nSecond paragraph.");
  assert.deepEqual(parseContentInput("faqs", {
    en: { question: "Safe formatting?", answer: "Paragraph one\r\n\r\n<example>\r\nParagraph two" },
  }).en, { question: "Safe formatting?", answer: "Paragraph one\n\n<example>\nParagraph two" });
  const image = { assetId: "a1".repeat(16), publicId: "private-path", url: "https://example.test/file.png", width: 40, height: 40 };
  const publicItem = publicContent({
    _id: "custom-test",
    version: 7,
    position: 3,
    value: { ...contentDefaults.integrations[0].value, image, chips: [{ name: "Chip", image }] },
  });
  assert.deepEqual(publicItem.image, { url: image.url, width: 40, height: 40 });
  assert.deepEqual(publicItem.chips[0].image, publicItem.image);
  assert.equal("version" in publicItem, false);
  assert.equal("isEditable" in publicItem, false);
});

test("admin content routes require a revocable session before accepting any actions", async (t) => {
  const legacyToken = randomUUID();
  const previous = process.env.PORTFOLIO_ADMIN_TOKEN;
  process.env.PORTFOLIO_ADMIN_TOKEN = legacyToken;
  t.after(() => {
    if (previous === undefined) delete process.env.PORTFOLIO_ADMIN_TOKEN;
    else process.env.PORTFOLIO_ADMIN_TOKEN = previous;
  });
  const headers = { Authorization: `Bearer ${legacyToken}` };
  const params = Promise.resolve({ kind: "services", id: "website-development" });
  const list = `${origin}/api/admin/website-content/services`;
  const item = `${list}/website-development?version=0`;
  for (const method of ["GET", "POST", "PUT"]) {
    assert.equal((await listRoute[method](new Request(list, { method, headers }), { params })).status, 401);
  }
  for (const method of ["PATCH", "DELETE"]) {
    assert.equal((await itemRoute[method](new Request(item, { method, headers }), { params })).status, 401);
  }
});

const testUri = process.env.DIGITAL_BANO_TEST_MONGODB_URI;
const localReplica = testUri && /^mongodb:\/\/(?:127\.0\.0\.1|localhost):[0-9]+\//.test(testUri);

async function localDatabase(t, name) {
  const client = new MongoClient(testUri, { serverSelectionTimeoutMS: 4_500 });
  const database = `digital_bano_content_${name}_${randomUUID().replaceAll("-", "").slice(0, 16)}`;
  const db = client.db(database);
  t.after(async () => {
    assert.equal(db.databaseName, database);
    try { await db.dropDatabase(); }
    finally { await client.close(); }
  });
  return db;
}

test("a local replica preserves originals, applies edits once, and never resurrects deleted FAQs", {
  skip: !localReplica && "Set DIGITAL_BANO_TEST_MONGODB_URI to a disposable localhost MongoDB replica set.",
  timeout: 45_000,
}, async (t) => {
  const db = await localDatabase(t, "order");
  const initial = await readPublicWebsiteContent(db);
  assert.equal(initial.services.length, services.length);
  assert.equal(initial.integrations.length, integrations.length);
  assert.equal(initial.faqs.length, faq.en.length);
  const [baseline, concurrent] = await Promise.all([readAdminWebsiteContent(db, "faqs"), readAdminWebsiteContent(db, "faqs")]);
  assert.deepEqual(baseline, concurrent);
  assert.equal(await db.collection("website_faqs").countDocuments(), faq.en.length);
  const originalService = (await readAdminWebsiteContent(db, "services")).items[0];
  assert.equal(await db.collection("website_services").countDocuments(), services.length);
  const edited = await updateWebsiteContent(db, originalService._id, originalService.version, serviceInput("Updated website service"));
  assert.equal(edited.value.hi.title, originalService.value.hi.title);
  assert.equal(edited.value.icon, originalService.value.icon);
  assert.equal((await readPublicWebsiteContent(db)).services[0].en.title, edited.value.en.title);
  await assert.rejects(updateWebsiteContent(db, edited._id, 0, serviceInput("An outdated edit")), { status: 409 });
  const requestId = randomUUID();
  const customData = faqInput("Can I update a published question?");
  const [left, right] = await Promise.all([
    createWebsiteContent(db, customData, requestId),
    createWebsiteContent(db, customData, requestId),
  ]);
  assert.deepEqual(left.item, right.item);
  assert.notEqual(left.created, right.created);
  await assert.rejects(createWebsiteContent(db, faqInput("Different data"), requestId), { status: 409 });
  const fresh = await readAdminWebsiteContent(db, "faqs");
  const reversed = fresh.items.map((entry) => entry._id).reverse();
  const moved = await reorderWebsiteFaqs(db, reversed, fresh.revision);
  assert.deepEqual(moved.items.map((entry) => entry._id), reversed);
  assert.deepEqual((await readPublicWebsiteContent(db)).faqs.map((entry) => entry.id), reversed);
  await assert.rejects(reorderWebsiteFaqs(db, reversed, fresh.revision), { status: 409 });
  await assert.rejects(reorderWebsiteFaqs(db, reversed.slice(1), moved.revision), { status: 409 });
  for (const record of moved.items) await deleteWebsiteContent(db, "faqs", record._id, record.version);
  assert.deepEqual((await readAdminWebsiteContent(db, "faqs")).items, []);
  assert.deepEqual((await readPublicWebsiteContent(db)).faqs, []);
  await assert.rejects(createWebsiteContent(db, customData, requestId), { status: 409 });
});

test("a local replica protects service icons, chips, and multiple synced images from deletion", {
  skip: !localReplica && "Set DIGITAL_BANO_TEST_MONGODB_URI to a disposable localhost MongoDB replica set.",
  timeout: 45_000,
}, async (t) => {
  const db = await localDatabase(t, "media");
  const previousMongo = globalThis.digitalBanoMongo;
  const priorEnv = Object.fromEntries(["MONGODB_URI", "MONGODB_DB", "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"].map((key) => [key, process.env[key]]));
  Object.assign(process.env, {
    MONGODB_URI: testUri, MONGODB_DB: db.databaseName,
    CLOUDINARY_CLOUD_NAME: "content-test", CLOUDINARY_API_KEY: "test", CLOUDINARY_API_SECRET: "test",
  });
  globalThis.digitalBanoMongo = { uri: testUri, connection: Promise.resolve(db.client) };
  t.after(() => {
    globalThis.digitalBanoMongo = previousMongo;
    for (const [key, value] of Object.entries(priorEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const assetId = "a1".repeat(16);
  const secondId = "b2".repeat(16);
  const asset = (id) => ({
    asset_id: id, public_id: `content-test-icon-${id}`, width: 64, height: 64, bytes: 40,
    format: "png", version: 1, type: "upload", resource_type: "image", created_at: new Date().toISOString(),
  });
  let destroys = 0;
  let enter;
  let release;
  const sentToCloud = new Promise((resolve) => { enter = resolve; });
  const cloudResult = new Promise((resolve) => { release = resolve; });
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const address = new URL(url);
    assert.equal(address.hostname, "api.cloudinary.com");
    assert.match(address.pathname, /^\/v1_1\/content-test\//);
    if (address.pathname.endsWith("/image/destroy")) {
      destroys++;
      assert.equal(options.body.get("asset_id"), assetId);
      enter();
      await cloudResult;
      return Response.json({ result: "ok" });
    }
    const id = address.pathname.split("/").at(-1);
    assert.ok([assetId, secondId].includes(id));
    return Response.json(asset(id));
  });
  const { item: service } = await createWebsiteContent(db, serviceInput("Synthetic service", assetId), randomUUID());
  const { item: integration } = await createWebsiteContent(db, integrationInput("Synthetic integration", assetId), randomUUID());
  const index = async () => readMediaReferences(db, await mediaContentCollections(db));
  const uses = (resources, id) => mediaLocations(resources, { assetId: id, publicId: asset(id).public_id });
  const references = uses(await index(), assetId);
  assert.ok(references.some(({ label }) => label.includes("Our Services → Synthetic service → Icon")));
  assert.ok(references.some(({ label }) => label.includes("Synthetic integration → Technology chip · Test platform")));
  await assert.rejects(deleteSpacesAsset(assetId), { status: 409 });
  assert.equal(destroys, 0);
  await deleteWebsiteContent(db, "services", service._id, service.version);
  await deleteWebsiteContent(db, "integrations", integration._id, integration.version);
  const draftId = "c3".repeat(16);
  const deviceId = "d4".repeat(16);
  await registerMediaDrafts(db, deviceId, [assetId, secondId].map((id) => ({
    id: draftId, title: "Editing multiple icons", type: "website-content", assetId: id,
  })));
  const drafts = await index();
  for (const id of [assetId, secondId]) assert.deepEqual(uses(drafts, id), [
    { label: "Drafts → Editing multiple icons → Image", draftId },
  ]);
  await assert.rejects(deleteSpacesAsset(assetId), { status: 409 });
  await registerMediaDrafts(db, deviceId, []);
  const deleteAttempt = deleteSpacesAsset(assetId);
  try {
    await Promise.race([sentToCloud, deleteAttempt.then(() => assert.fail("Deletion did not reach Cloudinary"))]);
    await assert.rejects(createWebsiteContent(db, integrationInput("Competing chip", assetId), randomUUID()), { status: 422 });
  } finally {
    release();
    await deleteAttempt;
  }
  assert.equal(destroys, 1);
  assert.deepEqual(uses(await index(), assetId), []);
});
