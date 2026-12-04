import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);
const previousLoader = require.extensions[".ts"];
require.extensions[".ts"] = (module, filename) => {
  const source = readFileSync(filename, "utf8");
  module._compile(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);
};
const { deleteSpacesAsset, managedSpacesAsset, searchManagedSpaces, searchSpaces, spacesAsset, spacesPortfolioImage, uploadSpacesImage } = require("../app/lib/spaces.ts");
const { cloudinaryPublicIds, mediaLocations, readMediaReferences, registerMediaDrafts } = require("../app/lib/media-references.ts");
const { getDatabase } = require("../app/lib/mongodb.ts");
const { addPortfolioProject } = require("../app/lib/portfolio-storage.ts");
const { destroySpacesImage } = require("../app/lib/portfolio-image.ts");
const { readProjectRequest } = require("../app/lib/portfolio-input.ts");
const spacesRoute = require("../app/api/admin/spaces/route.ts");
const assetRoute = require("../app/api/admin/spaces/[id]/route.ts");
if (previousLoader) require.extensions[".ts"] = previousLoader;
else delete require.extensions[".ts"];

const sampleId = "0baa7bdd893e474eab56fe561ea21d1a";
const resource = {
  asset_id: sampleId, public_id: "digital-bano-portfolio/cover", display_name: "Sample cover",
  asset_folder: "digital-bano-portfolio", resource_type: "image", type: "upload", width: 1600,
  height: 900, format: "jpg", bytes: 4200, version: 1, uploaded_at: "2026-12-02T14:00:00Z",
};

function mockCloudinary(t, handler) {
  const names = ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"];
  const previous = names.map((name) => process.env[name]);
  [process.env.CLOUDINARY_CLOUD_NAME, process.env.CLOUDINARY_API_KEY, process.env.CLOUDINARY_API_SECRET] = ["spaces-test", "test-key", "test-secret"];
  t.after(() => names.forEach((name, index) => {
    if (previous[index] === undefined) delete process.env[name];
    else process.env[name] = previous[index];
  }));
  return t.mock.method(globalThis, "fetch", handler);
}

test("search, sorting, date ranges, formats, folders and pagination are forwarded to Cloudinary", async (t) => {
  const fetch = mockCloudinary(t, async (url, request) => {
    assert.match(url, /\/resources\/search$/);
    assert.equal(request.method, "POST");
    const search = JSON.parse(request.body);
    assert.equal(search.sort_by[0].display_name, "asc");
    assert.match(search.expression, /filename:"demo\\" term"/);
    assert.match(search.expression, /asset_folder="digital-bano-portfolio"/);
    assert.match(search.expression, /format=\(jpg OR png\)/);
    assert.match(search.expression, /uploaded_at>="2026-12-01T00:00:00.000Z"/);
    assert.match(search.expression, /uploaded_at<"2026-12-04T00:00:00.000Z"/);
    return Response.json({ resources: [resource], total_count: 40, next_cursor: search.next_cursor ? undefined : "page-two" });
  });
  const query = new URLSearchParams([
    ["q", 'demo" term'], ["sort", "nameAsc"], ["format", "png"], ["format", "jpg"],
    ["from", "2026-12-01"], ["to", "2026-12-03"], ["folder", "digital-bano-portfolio"],
  ]);
  const first = await searchSpaces(query);
  assert.equal(first.total, 40);
  assert.equal(first.items[0].assetId, sampleId);
  assert.match(first.items[0].thumbnailUrl, /w_360/);
  assert.equal(first.nextCursor, "page-two");
  assert.equal(await searchSpaces(query), first);
  query.set("cursor", first.nextCursor);
  assert.equal((await searchSpaces(query)).nextCursor, null);
  assert.equal(fetch.mock.callCount(), 2);
  assert.throws(() => searchSpaces(new URLSearchParams("from=2026-02-30&to=2026-03-01")), { status: 422 });
});

test("reusing a cover resolves an authorized asset by ID and never uploads it", async (t) => {
  const fetch = mockCloudinary(t, async (url, request) => {
    assert.match(url, new RegExp(`/resources/${sampleId}$`));
    assert.equal(request.method, undefined);
    return Response.json(resource);
  });
  const form = new FormData();
  form.set("project", JSON.stringify({ categoryId: "business", en: {
    name: "Project", title: "Project", summary: "Summary", details: "Details",
  }, spacesAssetId: sampleId }));
  const read = async () => readProjectRequest(new Request("http://local/projects", { method: "POST", body: form }), true);
  const { image, project } = await read();
  assert.equal(image, undefined);
  assert.equal((await spacesPortfolioImage(project.spacesAssetId)).publicId, resource.public_id);
  assert.equal(fetch.mock.callCount(), 1);
  form.set("image", new File([Uint8Array.of(0xff, 0xd8, 0xff, 0xe0)], "cover.jpg", { type: "image/jpeg" }));
  await assert.rejects(read, { status: 422 });
  assert.equal((await spacesRoute.POST(new Request("http://local/api/admin/spaces", { method: "POST" }))).status, 401);
});

test("uploads are validated and signed server-side, and protected images cannot be reused", async (t) => {
  const fetch = mockCloudinary(t, async (url, request) => {
    if (url.endsWith("/image/upload")) {
      const publicId = request.body.get("public_id");
      assert.match(publicId, /^digital-bano-portfolio\//);
      assert.match(request.body.get("signature"), /^[a-f\d]{64}$/);
      assert.equal(request.body.get("overwrite"), "false");
      assert.equal(request.body.get("display_name"), "Reusable cover");
      return Response.json({ ...resource, public_id: publicId });
    }
    return Response.json({ ...resource, access_control: [{ access_type: "token" }] });
  });
  const upload = (file) => {
    const form = new FormData();
    form.set("image", file);
    return uploadSpacesImage(new Request("http://local/spaces", { method: "POST", body: form }));
  };
  await assert.rejects(upload(new File(["plain text"], "fake.jpg", { type: "image/jpeg" })), { status: 422 });
  assert.equal(fetch.mock.callCount(), 0);
  const saved = await upload(new File([Uint8Array.of(0xff, 0xd8, 0xff, 0xe0)], "Reusable cover.jpg", { type: "image/jpeg" }));
  assert.equal(saved.name, "Reusable cover");
  await assert.rejects(spacesPortfolioImage(sampleId), { status: 404 });
});

test("legacy URLs and stable IDs detect usage across database-backed content and drafts", async (t) => {
  mockCloudinary(t, () => assert.fail("Reference inspection never calls the provider"));
  const legacy = "https://res.cloudinary.com/spaces-test/image/upload/c_fill,w_720/v42/digital-bano-portfolio/cover.webp?update=2";
  const match = { assetId: sampleId, publicId: resource.public_id };
  const records = new Map([
    ["portfolio_projects", [{ _id: "p1", en: { name: "Legacy project" }, image: { url: legacy } }]],
    ["website_sections", [{ _id: "home", hero: { cloudinaryAssetId: sampleId } }]],
    ["media_draft_references", [{ references: [{ id: "local-draft", title: "Upcoming site", publicId: resource.public_id }] }]],
  ]);
  const db = { collection: (name) => ({ find: () => records.get(name) ?? [] }) };
  const index = await readMediaReferences(db, ["portfolio_projects", "website_sections"]);
  const locations = mediaLocations(index, match);
  assert.deepEqual(locations, [
    { label: "Website sections → Record home → Hero" },
    { label: "Portfolio → Legacy project → Cover image", projectId: "p1" },
    { label: "Drafts → Upcoming site → Cover image", draftId: "local-draft" },
  ]);
  assert.equal(mediaLocations(index, { assetId: "other", publicId: "other" }).length, 0);
  assert.deepEqual([...cloudinaryPublicIds(`![Cover](${legacy})`, "spaces-test")], [resource.public_id]);
  assert.equal(cloudinaryPublicIds(legacy, "another-environment").size, 0);
  assert.ok(cloudinaryPublicIds("https://res.cloudinary.com/spaces-test/image/upload/l_logos:mark/fl_layer_apply/w_400/f_auto/homes/cabin.jpg", "spaces-test").has("logos/mark"));
});

test("Spaces deletion is authenticated and Cloudinary destroys by asset ID with CDN invalidation", async (t) => {
  let attempts = 0;
  const fetch = mockCloudinary(t, async (url, request) => {
    const endpoint = new URL(url);
    assert.equal(endpoint.pathname, "/v1_1/spaces-test/resources");
    assert.equal(request.method, "DELETE");
    assert.deepEqual(endpoint.searchParams.getAll("asset_ids[]"), [sampleId]);
    assert.equal(endpoint.searchParams.get("invalidate"), "true");
    assert.match(request.headers.Authorization, /^Basic /);
    return ++attempts === 1 ? Response.json({ deleted: { [sampleId]: "deleted" } }) : Response.json({ deleted: {} });
  });
  const url = `http://local/api/admin/spaces/${sampleId}`;
  assert.equal((await assetRoute.DELETE(new Request(url, { method: "DELETE" }), { params: Promise.resolve({ id: sampleId }) })).status, 401);
  assert.equal(fetch.mock.callCount(), 0);
  await destroySpacesImage(sampleId);
  await assert.rejects(destroySpacesImage(sampleId), { status: 502 });
});

test("Spaces rechecks saved and draft usage, rejects racing writes, and retries uncertain deletions", {
  skip: !process.env.SPACES_TEST_MONGODB_URI,
  timeout: 60_000,
}, async (t) => {
  const database = `db_spaces_test_${randomUUID().replaceAll("-", "").slice(0, 20)}`;
  const previousDb = process.env.MONGODB_DB;
  const previousUri = process.env.MONGODB_URI;
  process.env.MONGODB_DB = database;
  process.env.MONGODB_URI = process.env.SPACES_TEST_MONGODB_URI;
  t.after(() => {
    if (previousDb === undefined) delete process.env.MONGODB_DB;
    else process.env.MONGODB_DB = previousDb;
    if (previousUri === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = previousUri;
  });
  const db = await getDatabase();
  assert.equal(db.databaseName, database);
  t.after(async () => {
    try { await db.dropDatabase(); }
    finally { await db.client.close(); }
  });
  let destroyCalls = 0;
  let deleteEntered;
  let releaseDelete;
  const waitingForCloudinary = new Promise((resolve) => { deleteEntered = resolve; });
  const providerResponse = new Promise((resolve) => { releaseDelete = resolve; });
  const unusedId = "1a".repeat(16);
  const unused = { ...resource, asset_id: unusedId, public_id: "standalone" };
  mockCloudinary(t, async (url, request) => {
    if (url.endsWith("/resources/search")) {
      const paging = JSON.parse(request.body).next_cursor;
      return Response.json({ resources: paging ? [unused] : [resource], total_count: 2, ...(paging ? {} : { next_cursor: "part-2" }) });
    }
    if (request.method === "DELETE") {
      destroyCalls++;
      assert.equal(new URL(url).searchParams.get("asset_ids[]"), sampleId);
      if (destroyCalls === 1) {
        deleteEntered();
        await providerResponse;
        return new Response(null, { status: 503 });
      }
      return Response.json({ deleted: { [sampleId]: "deleted" } });
    }
    assert.ok(url.endsWith(`/resources/${sampleId}`));
    return destroyCalls >= 2 ? new Response(null, { status: 404 }) : Response.json(resource);
  });
  await db.collection("website_sections").insertOne({ image: { url: `https://res.cloudinary.com/spaces-test/image/upload/w_700/v1/${resource.public_id}.png` } });
  const usagePage = await searchManagedSpaces(new URLSearchParams("usage=unused&refresh=1"));
  assert.deepEqual(usagePage.items.map((asset) => asset.assetId), [unusedId]);
  assert.equal((await managedSpacesAsset(sampleId)).usage, "inUse");
  await assert.rejects(deleteSpacesAsset(sampleId), { status: 409 });
  const device = "ab".repeat(16);
  const draftId = "cd".repeat(16);
  await registerMediaDrafts(db, device, [{ id: draftId, title: "Draft project", assetId: sampleId }]);
  await db.collection("website_sections").deleteMany({});
  assert.equal((await managedSpacesAsset(sampleId)).usages[0].draftId, draftId);
  await assert.rejects(deleteSpacesAsset(sampleId), { status: 409 });
  assert.equal(destroyCalls, 0);
  await registerMediaDrafts(db, device, []);

  const firstAttempt = assert.rejects(deleteSpacesAsset(sampleId), { status: 502 });
  await Promise.race([waitingForCloudinary, firstAttempt.then(() => assert.fail("Deletion did not reach the provider"))]);
  try {
    assert.equal((await managedSpacesAsset(sampleId)).usage, "pending");
    await assert.rejects(addPortfolioProject({
      categoryId: "business", spacesAssetId: sampleId,
      en: { name: "Race", title: "Race", summary: "Synthetic", details: "Synthetic data" },
    }), { status: 422 });
  } finally { releaseDelete(); }
  await firstAttempt;
  assert.equal(await db.collection("portfolio_projects").countDocuments(), 0);
  await deleteSpacesAsset(sampleId);
  await deleteSpacesAsset(sampleId);
  assert.equal(destroyCalls, 2);
  await assert.rejects(managedSpacesAsset(sampleId), { status: 404 });
});

test("configured Cloudinary library can be searched and paginated", { skip: process.env.SPACES_CLOUDINARY_TEST !== "1" }, async () => {
  const query = new URLSearchParams("refresh=1");
  const page = await searchSpaces(query);
  assert.ok(page.items.length > 0);
  if (page.nextCursor) {
    query.set("cursor", page.nextCursor);
    const next = await searchSpaces(query);
    const seen = new Set(page.items.map((image) => image.assetId));
    assert.ok(next.items.length > 0);
    assert.ok(next.items.every((image) => !seen.has(image.assetId)));
  }
  const asset = await spacesAsset(page.items[0].assetId);
  assert.equal(asset.assetId, page.items[0].assetId);
  const preview = await fetch(asset.thumbnailUrl, { method: "HEAD", signal: AbortSignal.timeout(10_000) });
  assert.equal(preview.status, 200);
  const day = asset.uploadedAt.slice(0, 10);
  const filtered = await searchSpaces(new URLSearchParams({ from: day, to: day, format: asset.format, sort: "nameAsc" }));
  assert.ok(filtered.items.some((item) => item.assetId === asset.assetId) || filtered.nextCursor);
  assert.ok(filtered.items.every((item) => item.uploadedAt.slice(0, 10) === day && item.format === asset.format));
});
