import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/server") return nextResolve("next/server.js", context);
    if (specifier.startsWith(".") && !/\.[a-z0-9]+$/i.test(specifier) && context.parentURL) {
      const source = new URL(`${specifier}.ts`, context.parentURL);
      if (existsSync(source)) return nextResolve(source.href, context);
    }
    return nextResolve(specifier, context);
  },
});

const { DELETE } = await import("../app/api/admin/portfolio/categories/[id]/route.ts");
const { POST } = await import("../app/api/admin/portfolio/categories/route.ts");
const { POST: login } = await import("../app/api/admin/session/route.ts");
const { deletePortfolioCategory, editPortfolioProject, readManagedPortfolio } = await import("../app/lib/portfolio-storage.ts");
const { getDatabase } = await import("../app/lib/mongodb.ts");
const { portfolioCategories, projects, websitePortfolioConcepts } = await import("../app/lib/portfolio.ts");
const path = "http://localhost/api/admin/portfolio/categories";

function remove(id, token) {
  return DELETE(new Request(`${path}/${id}`, {
    method: "DELETE",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  }), { params: Promise.resolve({ id }) });
}

test("category deletion requires a revocable admin session", async () => {
  const legacyToken = `legacy-test-${randomUUID()}`;
  process.env.PORTFOLIO_ADMIN_TOKEN = legacyToken;
  assert.equal((await remove("business")).status, 401);
  assert.equal((await remove("business", legacyToken)).status, 401);
});

test("every built-in category is protected before any database lookup", async () => {
  for (const id of Object.keys(portfolioCategories)) {
    await assert.rejects(deletePortfolioCategory(id), { status: 403 });
  }
  await assert.rejects(deletePortfolioCategory("not-created-by-admin"), { status: 404 });
});

test("website concept cards retain their source category, localized content and separate read-only IDs", async () => {
  const cards = websitePortfolioConcepts();
  assert.equal(cards.length, projects.length);
  for (const source of projects) {
    const card = cards.find((entry) => entry.id === source.id);
    assert.equal(card.categoryId, source.category);
    assert.equal(card.en.title, source.title.en);
    assert.equal(card.hi.details, source.details.hi);
    assert.deepEqual(card.en.features, source.features.map((feature) => feature.en));
    assert.equal(card.image.url, `/portfolio-concepts/${source.preview}.jpg`);
    assert.ok(existsSync(new URL(`../public${card.image.url}`, import.meta.url)));
    assert.equal("updatedAt" in card, false);
    await assert.rejects(editPortfolioProject(card.id, {}), { status: 404 });
  }
});

test("category deletion checks published projects in its write transaction", async (t) => {
  const uri = "mongodb://unit-test.invalid";
  const previousUri = process.env.MONGODB_URI;
  const previousMongo = globalThis.digitalBanoMongo;
  const id = "custom-19cbbf1d195e4231ede8de8b";
  let inUse = true;
  let deletes = 0;
  const session = { withTransaction: async (operation) => operation() };
  const collections = {
    media_reference_guard: {
      findOne: async () => ({ _id: "media-references" }),
      updateOne: async (_, __, options) => {
        assert.equal(options.session, session);
        return { matchedCount: 1 };
      },
    },
    portfolio_projects: {
      findOne: async (filter, options) => {
        assert.deepEqual(filter, { categoryId: id });
        assert.equal(options.session, session);
        return inUse ? { _id: "synthetic-project" } : null;
      },
    },
    portfolio_categories: {
      deleteOne: async (filter, options) => {
        assert.deepEqual(filter, { _id: id });
        assert.equal(options.session, session);
        deletes++;
      },
    },
  };
  const client = {
    withSession: async (operation) => operation(session),
    db: () => ({ client, collection: (name) => collections[name] }),
  };
  process.env.MONGODB_URI = uri;
  globalThis.digitalBanoMongo = { uri, connection: Promise.resolve(client) };
  t.after(() => {
    if (previousUri === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = previousUri;
    if (previousMongo === undefined) delete globalThis.digitalBanoMongo;
    else globalThis.digitalBanoMongo = previousMongo;
  });

  await assert.rejects(deletePortfolioCategory(id), { status: 409 });
  assert.equal(deletes, 0);
  inUse = false;
  await deletePortfolioCategory(id);
  assert.equal(deletes, 1);
});

const testUri = process.env.DIGITAL_BANO_TEST_MONGODB_URI;

test("deletion keeps published projects and removes only eligible categories", {
  skip: !testUri && "Set DIGITAL_BANO_TEST_MONGODB_URI to run the isolated MongoDB route test.",
  timeout: 60_000,
}, async (t) => {
  const dbName = `db_category_test_${randomUUID().replaceAll("-", "")}`;
  const password = `Aa9!-${randomUUID()}`;
  Object.assign(process.env, {
    MONGODB_URI: testUri,
    MONGODB_DB: dbName,
    ADMIN_APP_PASSWORD: password,
  });
  const db = await getDatabase();
  assert.equal(db.databaseName, dbName);
  t.after(async () => {
    try {
      await db.dropDatabase();
    } finally {
      await db.client.close();
    }
  });

  const signedIn = await login(new Request("http://localhost/api/admin/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
  }));
  assert.equal(signedIn.status, 200);
  const { token } = await signedIn.json();
  assert.ok(token);
  const created = await POST(new Request(path, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ en: "Synthetic category" }),
  }));
  assert.equal(created.status, 201);
  const { category } = await created.json();
  assert.equal(category.canDelete, true);
  assert.equal((await remove("business", token)).status, 403);
  const snapshot = await readManagedPortfolio(false);
  assert.equal(snapshot.categories.find(({ id }) => id === "business").canDelete, false);
  assert.equal(snapshot.categories.find(({ id }) => id === category.id).canDelete, true);

  const projects = db.collection("portfolio_projects");
  const { insertedId } = await projects.insertOne({ categoryId: category.id });
  assert.equal((await remove(category.id, token)).status, 409);
  assert.equal((await projects.findOne({ _id: insertedId })).categoryId, category.id);
  await projects.updateOne({ _id: insertedId }, { $set: { categoryId: "business" } });
  assert.equal((await remove(category.id, token)).status, 200);
  assert.equal((await remove(category.id, token)).status, 200);
  assert.equal(await db.collection("portfolio_categories").countDocuments({ _id: category.id }), 0);
  assert.equal((await projects.findOne({ _id: insertedId })).categoryId, "business");
});
