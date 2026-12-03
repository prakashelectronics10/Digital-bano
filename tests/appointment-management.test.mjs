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

const { appointmentStatus, appointmentStatusActions } = await import("../app/lib/appointment-lifecycle.ts");
const { appointmentDateRange, parseAppointmentListQuery } = await import("../app/lib/appointment-admin-query.ts");
const { listAdminAppointments, readAdminAppointment, updateAdminAppointmentStatus } = await import("../app/lib/appointment-admin-storage.ts");
const { attemptAppointmentConfirmation } = await import("../app/lib/appointment-confirmation-email.ts");
const { getDatabase } = await import("../app/lib/mongodb.ts");
const { PATCH } = await import("../app/api/admin/appointments/[id]/route.ts");
const { POST: retryEmail } = await import("../app/api/admin/appointments/[id]/confirmation-email/route.ts");

const now = Date.parse("2026-12-07T13:00:00.000Z");
const instant = (offsetMinutes) => new Date(now + offsetMinutes * 60_000);
const query = (parameters = "") => parseAppointmentListQuery(new URLSearchParams(parameters));

test("appointment states use exact time boundaries and preserve explicit outcomes", () => {
  const booking = { status: "confirmed", startAt: instant(0), endAt: instant(30) };
  assert.equal(appointmentStatus(booking, now - 1), "upcoming");
  assert.equal(appointmentStatus(booking, now), "in_progress");
  assert.equal(appointmentStatus(booking, +booking.endAt), "missed");
  assert.deepEqual(appointmentStatusActions(booking, now), ["completed", "missed", "cancelled"]);
  assert.deepEqual(appointmentStatusActions(booking, +booking.endAt), ["completed", "missed"]);
  for (const status of ["completed", "cancelled", "missed"]) {
    assert.equal(appointmentStatus({ ...booking, status }, now + 10_000_000), status);
  }
  assert.deepEqual(appointmentStatusActions({ ...booking, status: "missed" }, now), ["completed"]);
  const pending = { ...booking, status: "pending" };
  assert.equal(appointmentStatus(pending, now - 1), "pending");
  assert.deepEqual(appointmentStatusActions(pending, now - 1), ["confirmed", "rejected"]);
  assert.equal(appointmentStatus(pending, now), "missed");
  assert.deepEqual(appointmentStatusActions(pending, now), []);
  assert.equal(appointmentStatus({ ...booking, status: "pending" }, +booking.endAt), "missed");
  assert.deepEqual(appointmentStatusActions({ ...booking, status: "rejected" }, now - 1), []);
});

test("appointment ranges handle business dates, month boundaries and contradictory inputs", () => {
  assert.deepEqual(appointmentDateRange(query("range=this_week"), "2026-12-06"), ["2026-11-30", "2026-12-06"]);
  assert.deepEqual(appointmentDateRange(query("range=next_week"), "2026-12-06"), ["2026-12-07", "2026-12-13"]);
  assert.deepEqual(appointmentDateRange(query("range=last_month"), "2024-03-01"), ["2024-02-01", "2024-02-29"]);
  assert.deepEqual(appointmentDateRange(query("range=next_month"), "2026-12-31"), ["2027-01-01", "2027-01-31"]);
  assert.deepEqual(appointmentDateRange(query("range=last_7_days"), "2026-12-07"), ["2026-12-01", "2026-12-07"]);
  assert.deepEqual(appointmentDateRange(query("from=2026-12-01&to=2026-12-07"), "2026-12-07"), ["2026-12-01", "2026-12-07"]);
  assert.equal(query("quick=upcoming").sort, "nearest");
  assert.equal(query("quick=completed").sort, "newest");
  assert.deepEqual(query("status=completed,missed&status=missed").status, ["completed", "missed"]);
  for (const invalid of ["range=custom", "range=today&from=2026-01-01", "range=custom&from=2026-02-29&to=2026-03-03", "service=bad", "counts=bad", "limit=101"]) {
    assert.throws(() => query(invalid), { status: 422 });
  }
});

test("appointment status changes reject anonymous requests before accessing customer data", async () => {
  const id = randomUUID();
  const response = await PATCH(new Request(`http://localhost/api/admin/appointments/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: "cancelled" }),
  }), { params: Promise.resolve({ id }) });
  assert.equal(response.status, 401);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  const retry = await retryEmail(new Request(`http://localhost/api/admin/appointments/${id}/confirmation-email`, {
    method: "POST",
  }), { params: Promise.resolve({ id }) });
  assert.equal(retry.status, 401);
});

test("admin appointment lists, search, pagination and lifecycle changes use isolated MongoDB", {
  skip: process.env.APPOINTMENT_MONGO_TEST !== "1",
  timeout: 60_000,
}, async (t) => {
  const databaseName = `db_appt_mgmt_${randomUUID().replaceAll("-", "").slice(0, 16)}`;
  process.env.MONGODB_DB = databaseName;
  const db = await getDatabase();
  assert.equal(db.databaseName, databaseName);
  t.after(async () => {
    try { await db.dropDatabase(); }
    finally { await db.client.close(); }
  });
  const bookings = db.collection("appointments");
  const records = [
    ["Sita progress", "confirmed", -5],
    ["Ada (Studio)", "confirmed", 35],
    ["Uma Studio", "confirmed", 1_495],
    ["Anil completed", "completed", -90],
    ["Hari past", "confirmed", -190],
    ["Arun missed", "missed", -160],
    ["Neha cancelled", "cancelled", 55],
    ["Manu pending", "pending", 80],
  ].map(([name, status, offset], index) => {
    const startAt = instant(offset);
    const endAt = instant(offset + 30);
    return {
      _id: randomUUID(), bookingId: randomUUID(), requestHash: randomUUID(), status, startAt, endAt,
      date: startAt.toISOString().slice(0, 10), durationMinutes: 30, timezone: "UTC", createdAt: instant(-500 + index),
      contact: {
        name, email: `contact${index}@example.invalid`, phone: `+91123456789${index}`, business: index === 1 ? "Central Desk" : "",
        service: index === 2 ? "ecommerce" : "website", budget: "", description: "Private project details", consultationDate: "",
      },
    };
  });
  await bookings.insertMany(records);
  const [progress, closest, future, , elapsed, missed, cancelled, pending] = records;

  const home = await listAdminAppointments(db, query("quick=active&limit=3&counts=0"), now);
  assert.deepEqual(home.items.map(({ id, status }) => [id, status]), [
    [progress.bookingId, "in_progress"], [closest.bookingId, "upcoming"], [future.bookingId, "upcoming"],
  ]);
  assert.equal(home.stats, undefined);
  assert.equal(home.items[1].email, undefined);
  assert.equal(home.items[1].description, undefined);
  const detail = await readAdminAppointment(db, closest.bookingId, now);
  assert.equal(detail.email, closest.contact.email);
  assert.equal(detail.description, closest.contact.description);
  assert.deepEqual(detail.allowedStatuses, ["cancelled"]);

  const combo = "range=custom&from=2026-12-07&to=2026-12-08&status=upcoming,in_progress&sort=nearest&limit=2";
  const first = await listAdminAppointments(db, query(combo), now);
  assert.deepEqual(first.items.map(({ id }) => id), [progress.bookingId, closest.bookingId]);
  assert.deepEqual(first.stats, { total: 8, pending: 1, upcoming: 2, completed: 1, missed: 2, cancelled: 1 });
  assert.equal(first.total, 3);
  const next = await listAdminAppointments(db, query(`${combo}&page=2`), now);
  assert.deepEqual(next.items.map(({ id }) => id), [future.bookingId]);
  const combined = await listAdminAppointments(db, query(`${combo}&q=desk&service=website`), now);
  assert.deepEqual(combined.items.map(({ id }) => id), [closest.bookingId]);
  for (const value of ["ADA (", "CENTRAL DESK", closest.contact.email, "+91 (12345) 67891", closest.bookingId]) {
    const found = await listAdminAppointments(db, query(new URLSearchParams({ q: value })), now);
    assert.deepEqual(found.items.map(({ id }) => id), [closest.bookingId]);
  }
  const service = await listAdminAppointments(db, query("q=E-commerce+Development"), now);
  assert.deepEqual(service.items.map(({ id }) => id), [future.bookingId]);
  const past = await listAdminAppointments(db, query("quick=missed"), now);
  assert.deepEqual(new Set(past.items.map(({ id }) => id)), new Set([elapsed.bookingId, missed.bookingId]));

  await assert.rejects(updateAdminAppointmentStatus(db, closest.bookingId, "completed", now), { status: 409 });
  const corrected = await updateAdminAppointmentStatus(db, missed.bookingId, "completed", now);
  assert.equal(corrected.status, "completed");
  assert.deepEqual(corrected.statusHistory, [{ from: "missed", to: "completed", changedAt: instant(0).toISOString() }]);
  assert.deepEqual(await updateAdminAppointmentStatus(db, missed.bookingId, "completed", now), corrected);
  await assert.rejects(updateAdminAppointmentStatus(db, cancelled.bookingId, "completed", now), { status: 409 });
  const newlyCancelled = await updateAdminAppointmentStatus(db, closest.bookingId, "cancelled", now);
  assert.equal(newlyCancelled.status, "cancelled");
  assert.equal(newlyCancelled.startAt, closest.startAt.toISOString());
  assert.deepEqual(newlyCancelled.statusHistory.map(({ from, to }) => [from, to]), [["upcoming", "cancelled"]]);
  const refreshed = await listAdminAppointments(db, query("quick=active"), now);
  assert.deepEqual(refreshed.items.map(({ id }) => id), [progress.bookingId, future.bookingId]);
  assert.deepEqual(refreshed.stats, { total: 8, pending: 1, upcoming: 1, completed: 2, missed: 1, cancelled: 2 });
  const race = await Promise.allSettled([
    updateAdminAppointmentStatus(db, progress.bookingId, "completed", now),
    updateAdminAppointmentStatus(db, progress.bookingId, "cancelled", now),
  ]);
  assert.deepEqual(race.map(({ status }) => status).sort(), ["fulfilled", "rejected"]);
  const updated = await readAdminAppointment(db, progress.bookingId, now);
  assert.equal(updated.statusHistory.length, 1);
  assert.equal(updated.statusHistory[0].to, updated.status);

  assert.equal(detail.confirmationEmail, null);
  const approvals = await Promise.all([
    updateAdminAppointmentStatus(db, pending.bookingId, "confirmed", now),
    updateAdminAppointmentStatus(db, pending.bookingId, "confirmed", now),
  ]);
  for (const approval of approvals) {
    assert.equal(approval.status, "upcoming");
    assert.equal(approval.confirmationEmail.status, "pending");
    assert.deepEqual(approval.statusHistory, [{ from: "pending", to: "confirmed", changedAt: instant(0).toISOString() }]);
  }
  let sends = 0;
  const send = async (booking) => {
    sends++;
    assert.equal(booking.contact.email, pending.contact.email);
    return { messageId: "synthetic-brevo-id" };
  };
  await Promise.all([
    attemptAppointmentConfirmation(db, pending.bookingId, send, instant(0)),
    attemptAppointmentConfirmation(db, pending.bookingId, send, instant(0)),
  ]);
  assert.equal(sends, 1);
  const accepted = await readAdminAppointment(db, pending.bookingId, now);
  assert.equal(accepted.confirmationEmail.status, "sent");
  assert.equal(accepted.confirmationEmail.providerMessageId, "synthetic-brevo-id");
  assert.equal(accepted.confirmationEmail.canRetry, false);
  await assert.rejects(updateAdminAppointmentStatus(db, pending.bookingId, "rejected", now), { status: 409 });
});
