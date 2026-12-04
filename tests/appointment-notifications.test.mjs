import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);
const loader = require.extensions[".ts"];
require.extensions[".ts"] = (module, filename) => {
  module._compile(ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);
};
const { appointmentBookedPlan, defaultPreferences, notificationPlans, notificationPayload } = require("../app/lib/appointment-notification-plan.ts");
const { firebaseMessageSender, NotificationDeliveryError } = require("../app/lib/appointment-notification-fcm.ts");
const { notifyAdminOfAppointmentBooking, processNotificationQueue, reconcileAppointmentNotifications } = require("../app/lib/appointment-notification-store.ts");
const { getAdminAccount, issueAdminSession } = require("../app/lib/admin-auth.ts");
const { getDatabase } = require("../app/lib/mongodb.ts");
const devicesRoute = require("../app/api/admin/notifications/devices/route.ts");
const preferencesRoute = require("../app/api/admin/notifications/preferences/route.ts");
const scheduler = require("../app/api/internal/notification-jobs/route.ts");
if (loader) require.extensions[".ts"] = loader;
else delete require.extensions[".ts"];

const minute = 60_000;
const appointment = {
  bookingId: "booking-for-test", startAt: new Date("2026-12-09T04:30:00Z"),
  createdAt: new Date("2026-12-06T05:00:00Z"), timezone: "Asia/Kolkata",
};
const preferenceBody = (overrides = {}) => ({
  revision: 0, reminderEnabled: true, reminderMinutes: 30, ...overrides,
});
const legacyCountdown = { enabled: true, minutes: 30, generation: 0, changedAt: new Date(0) };
const legacyAdvance = { ...legacyCountdown, enabled: false, minutes: 1440 };
const legacyPreferences = { revision: 0, countdown: legacyCountdown, advance: legacyAdvance };

test("new bookings create an immediate, retryable notification outbox plan", () => {
  const plan = appointmentBookedPlan(appointment);
  assert.equal(plan.kind, "booking");
  assert.equal(+plan.dueAt, +appointment.createdAt);
  assert.equal(+plan.expiresAt, Math.min(+appointment.startAt, +appointment.createdAt + 24 * 60 * minute));
  assert.equal(notificationPayload(plan).kind, "booking");
  assert.equal(notificationPayload(plan).appointmentId, appointment.bookingId);
});

function request(method, path, body, token) {
  return new Request(`http://localhost/api/${path}`, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

test("one reminder preserves legacy preferences, handles late bookings, and skips timing edits past the threshold", () => {
  const plans = notificationPlans(appointment, defaultPreferences);
  assert.equal(plans.length, 1);
  const [reminder] = plans;
  assert.equal(reminder.kind, "reminder");
  assert.equal(reminder.dueAt.toISOString(), "2026-12-09T04:00:00.000Z");
  assert.equal(reminder.expiresAt.toISOString(), "2026-12-09T04:15:00.000Z");
  assert.equal(notificationPayload(reminder).timezone, "Asia/Kolkata");
  assert.equal(notificationPayload(reminder).startAt, String(+appointment.startAt));
  assert.deepEqual(notificationPlans(appointment, legacyPreferences), plans);
  const [migrated] = notificationPlans(appointment, {
    ...legacyPreferences, advance: { ...legacyAdvance, enabled: true },
  });
  assert.equal(migrated.kind, "reminder");
  assert.equal(migrated.dueAt.toISOString(), "2026-12-08T04:30:00.000Z");
  const recent = { ...appointment, createdAt: new Date(+appointment.startAt - minute) };
  const [lateBooking] = notificationPlans(recent, defaultPreferences);
  assert.equal(+lateBooking.dueAt, +recent.createdAt);
  assert.equal(+lateBooking.expiresAt, +appointment.startAt);
  const changed = { revision: 1, reminder: { enabled: true, minutes: 30, changedAt: new Date(+appointment.startAt - 5 * minute) } };
  assert.deepEqual(notificationPlans(appointment, changed), []);
  assert.equal(+notificationPlans(recent, changed)[0].dueAt, +recent.createdAt);
  assert.deepEqual(notificationPlans(appointment, { ...changed, reminder: { ...changed.reminder, enabled: false } }), []);
  assert.deepEqual(notificationPlans(appointment, {
    ...legacyPreferences, countdown: { ...legacyCountdown, enabled: false },
  }), []);
});

test("FCM sends only string scheduling fields and classifies expirations, invalid tokens and retry windows", async (t) => {
  const startAt = new Date(Date.now() + 45 * minute);
  const [plan] = notificationPlans({ ...appointment, createdAt: new Date(Date.now() - minute), startAt }, defaultPreferences);
  const responses = [
    () => Response.json({ name: "accepted" }),
    () => Response.json({ error: { details: [{ errorCode: "UNREGISTERED" }] } }, { status: 404 }),
    () => Response.json({ error: { details: [] } }, { status: 429, headers: { "Retry-After": "125" } }),
  ];
  const substitute = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://fcm.googleapis.com/v1/projects/project-for-test/messages:send");
    assert.equal(options.method, "POST");
    assert.equal(options.headers.Authorization, "Bearer test-oauth-token");
    const { message } = JSON.parse(options.body);
    assert.deepEqual(Object.keys(message).sort(), ["android", "data", "token"]);
    assert.deepEqual(Object.keys(message.data).sort(), ["appointmentId", "audience", "expiresAt", "kind", "notificationId", "startAt", "timezone"]);
    assert.ok(Object.values(message.data).every((value) => typeof value === "string"));
    assert.equal(message.android.restricted_package_name, "com.digitalbano.digital_bano_admin");
    assert.equal(message.android.priority, message.data.kind.startsWith("cancel") ? "NORMAL" : "HIGH");
    assert.ok(Number.parseInt(message.android.ttl, 10) > 29 * 60);
    return responses.shift()();
  });
  const deliver = firebaseMessageSender("project-for-test", "test-oauth-token");
  await deliver(plan, "android-notification-token", "audience-for-test");
  await assert.rejects(deliver(plan, "invalid-token", "audience-for-test"), { invalidToken: true, retryable: false });
  await assert.rejects(deliver({ ...plan, kind: "cancel", cancelsId: plan._id }, "android-notification-token", "audience-for-test"), {
    retryable: true, retryAfterMs: 125_000,
  });
  await deliver({ ...plan, expiresAt: new Date(Date.now() - 1) }, "android-notification-token", "audience-for-test");
  assert.equal(substitute.mock.callCount(), 3);
});

test("notification writes and scheduler execution reject anonymous or incorrect authorization", async (t) => {
  const secret = randomUUID();
  t.mock.method(globalThis, "fetch", async () => assert.fail("Rejected requests must not reach Google."));
  const previous = process.env.NOTIFICATION_CRON_SECRET;
  t.after(() => {
    if (previous === undefined) delete process.env.NOTIFICATION_CRON_SECRET;
    else process.env.NOTIFICATION_CRON_SECRET = previous;
  });
  process.env.NOTIFICATION_CRON_SECRET = secret;
  assert.equal((await devicesRoute.PUT(request("PUT", "admin/notifications/devices", {}))).status, 401);
  assert.equal((await devicesRoute.DELETE(request("DELETE", "admin/notifications/devices", {}))).status, 401);
  assert.equal((await preferencesRoute.PUT(request("PUT", "admin/notifications/preferences", preferenceBody()))).status, 401);
  assert.equal((await scheduler.POST(request("POST", "internal/notification-jobs", undefined, `${secret}wrong`))).status, 401);
});

test("Mongo queue reconciles preference revisions, serializes dispatch and revokes unauthorized devices", {
  skip: process.env.NOTIFICATION_MONGO_TEST !== "1",
  timeout: 90_000,
}, async (t) => {
  const previousDatabase = process.env.MONGODB_DB;
  const namespace = `db_notif_test_${randomUUID().replaceAll("-", "").slice(0, 10)}`;
  process.env.MONGODB_DB = namespace;
  const db = await getDatabase();
  assert.equal(db.databaseName, namespace);
  t.after(async () => {
    try { await db.dropDatabase(); } finally {
      await db.client.close();
      if (previousDatabase === undefined) delete process.env.MONGODB_DB;
      else process.env.MONGODB_DB = previousDatabase;
    }
  });

  const account = await getAdminAccount(db);
  const { token } = await issueAdminSession(db, { revision: account.revision });
  const register = (identity) => devicesRoute.PUT(request("PUT", "admin/notifications/devices", identity, token));
  const save = (preferences) => preferencesRoute.PUT(request("PUT", "admin/notifications/preferences", preferences, token));
  const bookings = db.collection("appointments");
  const jobs = db.collection("notification_jobs");
  const deliveries = db.collection("notification_delivery_logs");
  const devices = db.collection("admin_notification_devices");
  const now = Date.now();
  const makeBooking = async (distance, createdAt = new Date(now - 2000 * minute)) => {
    const booking = {
      ...appointment, bookingId: randomUUID(), status: "confirmed",
      startAt: new Date(now + distance * minute), endAt: new Date(now + (distance + 30) * minute),
      createdAt,
    };
    await bookings.insertOne(booking);
    await reconcileAppointmentNotifications(booking.bookingId, db);
    return booking;
  };
  const soon = await makeBooking(25);
  const later = await makeBooking(40);
  const far = await makeBooking(48 * 60);
  const phone = (name) => ({ deviceId: randomUUID(), audience: randomUUID(), token: `synthetic-fcm-token-${name}` });
  const first = phone("first");
  const second = phone("second");
  const registered = await register(first);
  assert.equal(registered.status, 200);
  assert.deepEqual((await registered.json()).activeCountdowns, []);
  assert.equal((await register(second)).status, 200);
  assert.equal((await register({ ...second, token: "bad" })).status, 422);

  const newlyBooked = await makeBooking(70, new Date());
  const bookingCalls = [];
  const bookingSender = async () => async (plan, target, audience) => bookingCalls.push({ plan, target, audience });
  assert.deepEqual(await notifyAdminOfAppointmentBooking(newlyBooked.bookingId, db, bookingSender), { queued: true, processed: 1 });
  assert.deepEqual(bookingCalls.map(({ target }) => target).sort(), [first.token, second.token]);
  assert.ok(bookingCalls.every(({ plan }) => plan.kind === "booking" && plan.bookingId === newlyBooked.bookingId));
  assert.equal((await jobs.findOne({ bookingId: newlyBooked.bookingId, kind: "booking" })).state, "sent");
  await notifyAdminOfAppointmentBooking(newlyBooked.bookingId, db, bookingSender);
  assert.equal(bookingCalls.length, 2, "idempotent booking retries must not duplicate the push");

  assert.equal((await save(preferenceBody({ reminderMinutes: 10081 }))).status, 422);
  assert.equal((await save(preferenceBody({ reminderEnabled: undefined }))).status, 422);
  const unchanged = await save({ revision: 0, countdownEnabled: true, countdownMinutes: 30, advanceEnabled: false, advanceMinutes: 1440 });
  assert.equal(unchanged.status, 200);
  const unchangedPrefs = (await unchanged.json()).preferences;
  assert.equal(unchangedPrefs.revision, 0);
  assert.equal(unchangedPrefs.reminderEnabled, true);
  assert.equal(unchangedPrefs.reminderMinutes, 30);
  assert.equal(unchangedPrefs.countdownEnabled, false);

  const calls = [];
  const collect = async () => async (plan, target, audience) => { calls.push({ plan, target, audience }); };
  let enter;
  let unblock;
  const entered = new Promise((resolve) => { enter = resolve; });
  const pause = new Promise((resolve) => { unblock = resolve; });
  const initialDispatch = processNotificationQueue(db, async () => async (plan, target, audience) => {
    enter();
    await pause;
    calls.push({ plan, target, audience });
  });
  await Promise.race([entered, initialDispatch.then(() => assert.fail("Dispatch ended without attempting the expected notification."))]);
  try {
    assert.equal((await processNotificationQueue(db, collect)).running, true);
  } finally { unblock(); }
  await initialDispatch;
  assert.deepEqual(calls.map(({ target }) => target).sort(), [first.token, second.token]);
  assert.ok(calls.every(({ plan }) => plan.bookingId === soon.bookingId && plan.kind === "reminder"));
  const firstReminderId = calls[0].plan._id;
  await processNotificationQueue(db, collect);
  assert.equal(calls.length, 2);

  const adjusted = await save(preferenceBody({ reminderMinutes: 35 }));
  assert.equal(adjusted.status, 200);
  assert.equal((await adjusted.json()).preferences.revision, 1);
  assert.equal((await save(preferenceBody({ reminderMinutes: 50 }))).status, 409);
  await processNotificationQueue(db, collect);
  assert.ok(calls.some(({ plan }) => plan.kind === "cancel" && plan.cancelsId === firstReminderId));
  assert.equal(calls.filter(({ plan }) => plan.kind === "reminder").length, 2);
  const farJobs = await jobs.find({ bookingId: far.bookingId }).toArray();
  assert.equal(farJobs.find(({ preferenceGeneration }) => preferenceGeneration === 0)?.state, "cancelled");
  assert.equal(farJobs.find(({ preferenceGeneration }) => preferenceGeneration === 1)?.state, "pending");

  const legacy = await makeBooking(20, new Date());
  const oldDueAt = new Date(Date.now() - minute);
  const oldCountdownId = `${legacy.bookingId}:countdown:${+legacy.startAt}:0`;
  const previousReminderId = `${legacy.bookingId}:reminder:${+legacy.startAt}:0`;
  const purgeAt = new Date(+legacy.startAt + 7 * 24 * 60 * minute);
  await jobs.insertOne({
    _id: oldCountdownId, bookingId: legacy.bookingId, kind: "countdown", dueAt: oldDueAt,
    retryAt: oldDueAt, startAt: legacy.startAt, expiresAt: legacy.startAt, timezone: legacy.timezone,
    purgeAt, state: "sent", preferenceGeneration: 0,
  });
  const deliveryId = (identity, device) => createHash("sha256").update(`${identity}:${device.deviceId}`).digest("hex");
  await deliveries.insertMany([
    { _id: deliveryId(oldCountdownId, first), jobId: oldCountdownId, status: "sent", attempts: 1, purgeAt },
    { _id: deliveryId(`${legacy.bookingId}:reminder:${+legacy.startAt}`, second), jobId: previousReminderId, status: "sent", attempts: 1, purgeAt },
  ]);
  await processNotificationQueue(db, collect);
  assert.ok(calls.some(({ plan }) => plan.kind === "cancel" && plan.cancelsId === oldCountdownId));
  assert.ok(calls.every(({ plan }) => plan.kind !== "reminder" || plan.bookingId !== legacy.bookingId));

  const nextStart = new Date(now + 90 * minute);
  await bookings.updateOne({ bookingId: soon.bookingId }, { $set: { startAt: nextStart, endAt: new Date(+nextStart + 30 * minute) } });
  await reconcileAppointmentNotifications(soon.bookingId, db);
  await bookings.updateOne({ bookingId: later.bookingId }, { $set: { status: "cancelled" } });
  await reconcileAppointmentNotifications(later.bookingId, db);
  await processNotificationQueue(db, collect);
  assert.ok(await jobs.findOne({ bookingId: soon.bookingId, startAt: nextStart, state: "pending" }));
  assert.equal(await jobs.countDocuments({ bookingId: later.bookingId, state: "pending", kind: { $in: ["reminder", "start"] } }), 0);

  const retryBooking = await makeBooking(20, new Date());
  const log = await processNotificationQueue(db, async () => async (plan, target) => {
    assert.equal(plan.bookingId, retryBooking.bookingId);
    if (target === first.token) throw new NotificationDeliveryError("firebase_http_429", true, false, 125_000);
  });
  assert.equal(log.deliveryUnavailable, false);
  const queued = await jobs.findOne({ bookingId: retryBooking.bookingId, kind: "reminder" });
  assert.equal(queued.state, "pending");
  const retryLog = await deliveries.findOne({ jobId: queued._id, status: "retry" });
  assert.equal(retryLog.reason, "firebase_http_429");
  assert.ok(+retryLog.retryAt - Date.now() > 120_000);
  const before = calls.length;
  await processNotificationQueue(db, collect);
  assert.equal(calls.length, before);
  await jobs.updateOne({ _id: queued._id }, { $set: { retryAt: new Date(0) } });
  await deliveries.updateOne({ _id: retryLog._id }, { $set: { retryAt: new Date(0) } });
  await processNotificationQueue(db, async () => async (_, target) => {
    assert.equal(target, first.token);
    throw new NotificationDeliveryError("device_token_inactive", false, true);
  });
  assert.equal(await devices.countDocuments({ _id: first.deviceId }), 0);
  assert.equal((await jobs.findOne({ _id: queued._id })).state, "failed");

  const uncertain = await makeBooking(20, new Date());
  await processNotificationQueue(db, async () => async (plan) => {
    assert.equal(plan.bookingId, uncertain.bookingId);
    throw new Error("Connection closed before a definite acknowledgment");
  });
  const ambiguous = await jobs.findOne({ bookingId: uncertain.bookingId, kind: "reminder" });
  assert.equal(ambiguous.state, "failed");
  assert.equal((await deliveries.findOne({ jobId: ambiguous._id })).reason, "delivery_acceptance_unknown");
  await processNotificationQueue(db, async () => async () => assert.fail("An ambiguous send must not be retried"));

  const firstDisable = await save(preferenceBody({ revision: 1, reminderEnabled: false, reminderMinutes: 35 }));
  assert.equal(firstDisable.status, 200);
  await processNotificationQueue(db, collect);
  assert.equal((await register(second)).status, 200);
  assert.equal(await jobs.countDocuments({ bookingId: far.bookingId, kind: "reminder", state: "pending" }), 0);

  assert.equal((await save(preferenceBody({ revision: 2 }))).status, 200);
  const afterResetBooking = await makeBooking(15, new Date());
  await db.collection("admin_credentials").updateOne({ _id: account._id }, { $inc: { revision: 1 } });
  const sentBeforeReset = calls.length;
  await processNotificationQueue(db, collect);
  assert.equal(calls.length, sentBeforeReset);
  assert.equal(await devices.countDocuments(), 0);
  assert.equal((await jobs.findOne({ bookingId: afterResetBooking.bookingId, kind: "reminder" })).state, "skipped");
  assert.equal((await register(second)).status, 401);
});
