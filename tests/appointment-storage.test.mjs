import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";

// Node's TypeScript support needs explicit extensions while the Next.js app uses bundler resolution.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith(".") && !/\.[a-z0-9]+$/i.test(specifier) && context.parentURL) {
      const source = new URL(`${specifier}.ts`, context.parentURL);
      if (existsSync(source)) return nextResolve(source.href, context);
    }
    return nextResolve(specifier, context);
  },
});

const { POST } = await import("../app/api/appointments/route.ts");
const { GET } = await import("../app/api/appointments/availability/route.ts");
const { defaultAppointmentSettings, parseAppointmentSettings } = await import("../app/lib/appointment-schedule.ts");
const { readAppointmentSettings, saveAppointmentSettings } = await import("../app/lib/appointment-storage.ts");
const { updateAdminAppointmentStatus } = await import("../app/lib/appointment-admin-storage.ts");
const { getDatabase } = await import("../app/lib/mongodb.ts");
const { validateInquiry, formatInquiry } = await import("../app/lib/inquiry.ts");
const { resolveInquiryProject, InquiryProjectUnavailable } = await import("../app/lib/booking-projects-server.ts");

const inquiry = {
  name: "Appointment Test",
  email: "appointment@example.invalid",
  phone: "1234567890",
  phoneCountryCode: "+91",
  service: "website",
  description: "Synthetic inquiry for appointment availability tests.",
};

function post(body, key = randomUUID()) {
  return POST(new Request("http://localhost/api/appointments", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": key },
    body: JSON.stringify(body),
  }));
}

async function availability(date) {
  const url = new URL("http://localhost/api/appointments/availability");
  if (date) url.searchParams.set("date", date);
  const response = await GET(new Request(url));
  assert.equal(response.status, 200);
  return response.json();
}

test("public booking rejects missing slots, invalid dates and missing idempotency keys", async () => {
  assert.equal((await post(inquiry)).status, 422);
  assert.equal((await post(inquiry, "")).status, 400);
  const response = await GET(new Request("http://localhost/api/appointments/availability?date=2026-02-30"));
  assert.equal(response.status, 422);
});

test("a consultation records the published project and its category instead of caller-supplied labels", async () => {
  const service = validateInquiry({ ...inquiry, projectId: "" }).inquiry;
  assert.equal("projectId" in service, false);
  assert.equal(await resolveInquiryProject(service), service);
  assert.equal(validateInquiry({ ...inquiry, projectId: [] }).errors.service, "invalid");
  assert.equal(validateInquiry({ ...inquiry, projectId: "../invalid" }).errors.service, "invalid");

  const chosen = validateInquiry({ ...inquiry, projectId: "form-field", projectTitle: "Forged project" }).inquiry;
  assert.equal("projectTitle" in chosen, false);
  const concept = await resolveInquiryProject(chosen);
  assert.equal(concept.service, "ecommerce");
  assert.equal(concept.projectTitle, "E-commerce Store");
  assert.match(formatInquiry(concept), /Requested project: E-commerce Store/);
  await assert.rejects(resolveInquiryProject({ ...chosen, projectId: "removed-project" }), InquiryProjectUnavailable);
});

test("booking project lookup reads only the published title and category for a managed project", async () => {
  const projectId = "0123456789abcdef01234567";
  const chosen = validateInquiry({ ...inquiry, projectId }).inquiry;
  const session = {};
  let stored = { categoryId: "custom-client-projects", en: { title: "Published work" } };
  const db = { collection(name) {
    assert.equal(name, "portfolio_projects");
    return { findOne(query, options) {
      assert.equal(query._id.toHexString(), projectId);
      assert.deepEqual(options.projection, { _id: 0, categoryId: 1, "en.title": 1 });
      assert.equal(options.session, session);
      return stored;
    } };
  } };
  const project = await resolveInquiryProject(chosen, db, session);
  assert.equal(project.service, "other");
  assert.equal(project.projectTitle, "Published work");
  stored = null;
  await assert.rejects(resolveInquiryProject(chosen, db, session), InquiryProjectUnavailable);
});

test("appointment routes enforce booking and schedule transactions on MongoDB", {
  skip: process.env.APPOINTMENT_MONGO_TEST !== "1",
  timeout: 60_000,
}, async (t) => {
  const testDatabase = `db_appts_test_${randomUUID().replaceAll("-", "").slice(0, 20)}`;
  process.env.MONGODB_DB = testDatabase;
  // Booking integration tests reserve synthetic data with external notifications disabled.
  delete process.env.INQUIRY_WEBHOOK_URL;
  delete process.env.INQUIRY_RESEND_API_KEY;

  const db = await getDatabase();
  assert.equal(db.databaseName, testDatabase);
  t.after(async () => {
    try {
      await db.dropDatabase();
    } finally {
      await db.client.close();
    }
  });

  assert.equal((await availability()).enabled, false);
  const input = parseAppointmentSettings({
    ...defaultAppointmentSettings,
    enabled: true,
    timezone: "UTC",
    days: defaultAppointmentSettings.days.map((day) => ({
      ...day,
      enabled: true,
      intervals: [{ start: "10:00", end: "12:00" }],
    })),
  });
  const settings = await saveAppointmentSettings(input, false, db);
  assert.deepEqual(await readAppointmentSettings(db), settings);
  const day = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
  const nextDay = new Date(Date.now() + 4 * 86_400_000).toISOString().slice(0, 10);
  const { slots } = await availability(day);
  assert.equal(slots.length, 4);
  const first = slots[0];
  const payload = { ...inquiry, appointment: first };

  const keys = [randomUUID(), randomUUID()];
  const responses = await Promise.all(keys.map((key) => post(payload, key)));
  assert.deepEqual(responses.map(({ status }) => status).sort(), [201, 409]);
  const winningIndex = responses.findIndex(({ status }) => status === 201);
  const confirmation = await responses[winningIndex].json();
  assert.deepEqual(confirmation.appointment, { ...first, id: confirmation.appointment.id, date: day, durationMinutes: 30, timezone: "UTC", status: "pending" });
  assert.equal((await responses[1 - winningIndex].json()).code, "slot_unavailable");
  const retry = await post(payload, keys[winningIndex]);
  assert.equal(retry.status, 200);
  assert.deepEqual(await retry.json(), confirmation);
  const mismatch = await post({ ...payload, description: "Different booking details" }, keys[winningIndex]);
  assert.equal(mismatch.status, 409);
  assert.equal((await mismatch.json()).code, "idempotency_conflict");

  const bookings = db.collection("appointments");
  const bookingLookup = { bookingId: confirmation.appointment.id };
  assert.equal(await bookings.countDocuments(), 1);
  assert.equal((await bookings.findOne(bookingLookup)).status, "pending");
  assert.equal((await bookings.findOne(bookingLookup)).confirmationEmail, undefined);
  assert.deepEqual((await availability(day)).slots, slots.slice(1));
  assert.equal((await updateAdminAppointmentStatus(db, confirmation.appointment.id, "rejected")).status, "rejected");
  assert.deepEqual((await availability(day)).slots, slots);
  await assert.rejects(updateAdminAppointmentStatus(db, confirmation.appointment.id, "confirmed"), { status: 409 });
  for (const status of ["completed", "missed"]) {
    await bookings.updateOne(bookingLookup, { $set: { status } });
    assert.deepEqual((await availability(day)).slots, slots.slice(1));
  }
  await bookings.updateOne(bookingLookup, { $set: { status: "cancelled" } });
  assert.deepEqual((await availability(day)).slots, slots);
  await bookings.updateOne(bookingLookup, { $set: { status: "confirmed" } });

  const block = { ...settings, blockedDates: [{ id: "test-holiday", kind: "holiday", startDate: day, endDate: day }] };
  await assert.rejects(saveAppointmentSettings(block, false, db), { code: "blocked_appointments", conflictCount: 1 });
  assert.deepEqual(await readAppointmentSettings(db), settings);
  const blocked = await saveAppointmentSettings(block, true, db);
  assert.equal((await availability(day)).availableDates.includes(day), false);
  await assert.rejects(saveAppointmentSettings(settings, false, db), { code: "settings_changed" });

  const adjusted = await saveAppointmentSettings({ ...blocked, blockedDates: [], durationMinutes: 45 }, false, db);
  const revisedSlots = (await availability(day)).slots;
  assert.deepEqual(revisedSlots, [{ startAt: `${day}T10:45:00.000Z`, endAt: `${day}T11:30:00.000Z` }]);
  const original = await bookings.findOne(bookingLookup);
  assert.equal(original.durationMinutes, 30);
  assert.equal(original.startAt.toISOString(), first.startAt);
  assert.equal(original.endAt.toISOString(), first.endAt);
  assert.equal((await post({ ...inquiry, appointment: slots[1] })).status, 409);
  assert.equal((await post({ ...inquiry, appointment: revisedSlots[0] })).status, 201);
  assert.equal((await availability(day)).availableDates.includes(day), false);

  const untouchedSlot = (await availability(nextDay)).slots[0];
  const [racingBooking, disabled] = await Promise.all([
    post({ ...inquiry, appointment: untouchedSlot }),
    saveAppointmentSettings({ ...adjusted, enabled: false }, false, db),
  ]);
  assert.ok(racingBooking.status === 201 || racingBooking.status === 409);
  assert.equal(disabled.enabled, false);
  assert.equal((await availability(nextDay)).enabled, false);
  assert.equal(await bookings.countDocuments({ startAt: new Date(untouchedSlot.startAt) }), racingBooking.status === 201 ? 1 : 0);
});
