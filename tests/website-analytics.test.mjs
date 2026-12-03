import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith(".") && !/\.[a-z0-9]+$/i.test(specifier) && context.parentURL) {
      const source = new URL(`${specifier}.ts`, context.parentURL);
      if (existsSync(source)) return nextResolve(source.href, context);
    }
    return nextResolve(specifier, context);
  },
});

const { POST: recordVisit } = await import("../app/api/analytics/visit/route.ts");
const { GET: report } = await import("../app/api/admin/analytics/route.ts");
const { POST: book } = await import("../app/api/appointments/route.ts");
const { defaultAppointmentSettings, parseAppointmentSettings } = await import("../app/lib/appointment-schedule.ts");
const { saveAppointmentSettings } = await import("../app/lib/appointment-storage.ts");
const { issueAdminSession, verifyAdminPassword } = await import("../app/lib/admin-auth.ts");
const { getDatabase } = await import("../app/lib/mongodb.ts");
const { analyticsPeriod, readWebsiteAnalytics, recordWebsiteVisit, websiteVisitsCollection } =
  await import("../app/lib/website-analytics.ts");

const visitUrl = "http://localhost/api/analytics/visit";
const reportUrl = "http://localhost/api/admin/analytics";
const dayMs = 86_400_000;
const normalVisitor = "Mozilla/5.0 Chrome/131.0.0.0 Safari/537.36";

function postVisit(payload, headers = {}) {
  return recordVisit(new Request(visitUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(payload),
  }));
}

test("analytics intake rejects forged and malformed events and ignores preview traffic and GPC", async () => {
  const monitor = { visitId: randomUUID(), event: "view" };
  assert.equal((await postVisit(monitor, { origin: "https://another.example" })).status, 403);
  assert.equal((await postVisit(monitor, { "sec-fetch-site": "cross-site" })).status, 403);
  assert.equal((await postVisit(monitor, { "sec-fetch-site": "same-site" })).status, 403);
  assert.equal((await postVisit(monitor, { "Content-Type": "text/plain" })).status, 415);
  assert.equal((await postVisit({ ...monitor, event: "booking" })).status, 422);
  assert.equal((await postVisit({ ...monitor, visitId: "invalid" })).status, 422);
  assert.equal((await postVisit({ ...monitor, private: "prohibited" })).status, 422);
  assert.equal((await postVisit({ ...monitor, private: "x".repeat(512) })).status, 413);
  assert.equal((await postVisit(monitor, { "sec-gpc": "1" })).status, 204);
  assert.equal((await postVisit(monitor, { "user-agent": "ExampleCrawler" })).status, 204);
  assert.equal((await postVisit(monitor, { "sec-purpose": "prefetch;prerender" })).status, 204);
});

test("admin analytics requires authentication and only supports the three rolling periods", async () => {
  const denied = await report(new Request(reportUrl));
  assert.equal(denied.status, 401);
  assert.equal(denied.headers.get("www-authenticate"), "Bearer");
  assert.equal(analyticsPeriod(new URLSearchParams()), "7d");
  assert.equal(analyticsPeriod(new URLSearchParams("period=30d")), "30d");
  assert.equal(analyticsPeriod(new URLSearchParams("period=1y")), "1y");
  assert.throws(() => analyticsPeriod(new URLSearchParams("period=14d")), { status: 422 });
  assert.throws(() => analyticsPeriod(new URLSearchParams("period=7d&period=1y")), { status: 422 });
});

const localMongo = process.env.DIGITAL_BANO_TEST_MONGODB_URI?.trim();
test("MongoDB deduplicates website visits and attributes successful booking to one visit", {
  skip: !/^mongodb:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?(?:\/|$)/.test(localMongo ?? "") &&
    "Set DIGITAL_BANO_TEST_MONGODB_URI to a disposable localhost MongoDB replica.",
  timeout: 45_000,
}, async (t) => {
  const testDatabase = `db_analytics_test_${randomUUID().replaceAll("-", "").slice(0, 20)}`;
  const password = "analytics-fixture-admin";
  Object.assign(process.env, {
    MONGODB_URI: localMongo,
    MONGODB_DB: testDatabase,
    ADMIN_APP_PASSWORD: password,
    INQUIRY_WEBHOOK_URL: "",
    INQUIRY_RESEND_API_KEY: "",
  });
  const db = await getDatabase();
  assert.equal(db.databaseName, testDatabase);
  t.after(async () => {
    try {
      await db.dropDatabase();
    } finally {
      await db.client.close();
    }
  });
  const { credential } = await verifyAdminPassword(db, new Request(reportUrl), password, "session.login");
  const { token } = await issueAdminSession(db, credential);
  const periodReport = async (period) => {
    const result = await report(new Request(`${reportUrl}?period=${period}`, {
      headers: { authorization: `Bearer ${token}` },
    }));
    assert.equal(result.status, 200);
    assert.equal(result.headers.get("cache-control"), "no-store");
    return result.json();
  };
  const empty = await periodReport("7d");
  assert.equal(empty.totalVisits, 0);
  assert.equal(empty.interestRate, null);
  assert.equal(empty.bookingRate, null);

  const engaged = randomUUID();
  const shallow = randomUUID();
  const booked = randomUUID();
  const abandoned = randomUUID();
  const events = await Promise.all([
    postVisit({ visitId: engaged, event: "engaged" }),
    postVisit({ visitId: engaged.toUpperCase(), event: "view" }),
    postVisit({ visitId: shallow, event: "view" }),
    postVisit({ visitId: shallow, event: "view" }),
    postVisit({ visitId: booked, event: "view" }),
    postVisit({ visitId: abandoned, event: "view" }, { "sec-gpc": "1" }),
  ]);
  assert.ok(events.every((answer) => answer.status === 204));
  const now = Date.now();
  await recordWebsiteVisit(randomUUID(), "view", db, new Date(now - 10 * dayMs));
  await recordWebsiteVisit(randomUUID(), "engaged", db, new Date(now - 80 * dayMs));
  await recordWebsiteVisit(randomUUID(), "engaged", db, new Date(now - 365.5 * dayMs));
  const indexes = await db.collection(websiteVisitsCollection).indexes();
  assert.equal(indexes.find((index) => index.name === "analytics_visit_retention").expireAfterSeconds, 366 * 86400);

  const settings = parseAppointmentSettings({
    ...defaultAppointmentSettings,
    enabled: true,
    timezone: "UTC",
    days: defaultAppointmentSettings.days.map((day) => ({
      ...day, enabled: true, intervals: [{ start: "10:00", end: "12:00" }],
    })),
  });
  await saveAppointmentSettings(settings, false, db);
  const bookingDay = new Date(now + 3 * dayMs).toISOString().slice(0, 10);
  const appointment = { startAt: `${bookingDay}T10:00:00.000Z`, endAt: `${bookingDay}T10:30:00.000Z` };
  const inquiry = { name: "Analytics Test", email: "analytics@example.invalid", phone: "1234567890", phoneCountryCode: "+91", service: "website", description: "Synthetic appointment for analytics attribution." };
  const requestId = randomUUID();
  function booking(visitId, requestKey, slot = appointment, headers = {}) {
    return book(new Request("http://localhost/api/appointments", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": requestKey,
        "analytics-visit-id": visitId,
        "user-agent": normalVisitor,
        ...headers,
      },
      body: JSON.stringify({ ...inquiry, appointment: slot }),
    }));
  }
  assert.equal((await booking(booked, requestId)).status, 201);
  assert.equal((await booking(randomUUID(), requestId)).status, 200);
  assert.equal((await booking(shallow, randomUUID())).status, 409);
  assert.equal((await booking(booked, randomUUID(), {
    startAt: `${bookingDay}T10:30:00.000Z`, endAt: `${bookingDay}T11:00:00.000Z`,
  })).status, 201);
  assert.equal((await booking(shallow, randomUUID(), {
    startAt: `${bookingDay}T11:00:00.000Z`, endAt: `${bookingDay}T11:30:00.000Z`,
  }, { "sec-gpc": "1" })).status, 201);

  const recent = await periodReport("7d");
  assert.equal(recent.period, "7d");
  assert.equal(+new Date(recent.to) - +new Date(recent.from), 7 * dayMs);
  assert.equal(recent.views, 1);
  assert.equal(recent.viewers, 2);
  assert.equal(recent.totalVisits, 3);
  assert.equal(recent.bookingVisits, 1);
  assert.equal(recent.interestRate, 2 / 3 * 100);
  assert.equal(recent.bookingRate, 1 / 3 * 100);
  const monthly = await periodReport("30d");
  assert.equal(monthly.views, 2);
  assert.equal(monthly.interestRate, 50);
  assert.equal(monthly.bookingRate, 25);
  const yearly = await periodReport("1y");
  assert.equal(yearly.totalVisits, 5);
  assert.equal(yearly.viewers, 3);
  assert.equal(yearly.bookingRate, 20);
  assert.equal((await readWebsiteAnalytics(db, "7d", new Date(now - 400 * dayMs))).totalVisits, 0);
  const visit = await db.collection(websiteVisitsCollection).findOne({ _id: booked });
  assert.deepEqual(Object.keys(visit).sort(), ["_id", "booked", "engaged", "startedAt"]);
});
