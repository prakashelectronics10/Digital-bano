import assert from "node:assert/strict";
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

const { appointmentConfirmationEmailView, sendAppointmentConfirmation } = await import("../app/lib/appointment-confirmation-email.ts");
const { appointmentConfirmationTemplate } = await import("../app/lib/appointment-confirmation-template.ts");
const now = new Date("2026-12-01T00:00:00Z");
const booking = {
  bookingId: "4583770f-3988-4147-b0b1-b5f57679b286",
  status: "confirmed",
  timezone: "Asia/Kolkata",
  startAt: new Date("2026-12-05T20:30:00Z"),
  endAt: new Date("2026-12-05T21:00:00Z"),
  durationMinutes: 30,
  contact: {
    name: "Riya <Studio>",
    email: "customer@example.invalid",
    business: "R&D",
    service: "website",
  },
};

test("confirmation template uses the booked timezone and escapes saved customer details", () => {
  const template = appointmentConfirmationTemplate({ ...booking, meetingUrl: "javascript:alert(1)" });
  assert.equal(template.subject, "Your Appointment Is Confirmed | Digital Bano");
  assert.match(template.textContent, /Day: Sunday\nDate: December 6, 2026\nStart time: 2:00 AM\nEnd time: 2:30 AM/);
  assert.match(template.textContent, /Duration: 30 minutes/);
  assert.match(template.textContent, /Timezone: .*Asia\/Kolkata/);
  assert.match(template.htmlContent, /Riya &lt;Studio&gt;/);
  assert.match(template.htmlContent, /R&amp;D/);
  assert.match(template.htmlContent, /digital-bano-email-logo\.png/);
  assert.match(template.htmlContent, /bgcolor="#ffffff"/);
  assert.match(template.htmlContent, /background-color:#ffffff/);
  assert.doesNotMatch(template.htmlContent, /<Studio>|javascript:|Open meeting link/);
  const scheduled = appointmentConfirmationTemplate({
    ...booking, meetingMethod: "Video", meetingUrl: "https://meeting.example.invalid/call?a=1&b=2",
  });
  assert.match(scheduled.textContent, /Meeting method: Video/);
  assert.match(scheduled.htmlContent, /href="https:\/\/meeting.example.invalid\/call\?a=1&amp;b=2"/);

  const project = appointmentConfirmationTemplate({
    ...booking, contact: { ...booking.contact, projectTitle: "Retail & <Studio>" },
  });
  assert.match(project.textContent, /Requested project: Retail & <Studio>/);
  assert.match(project.htmlContent, /Retail &amp; &lt;Studio&gt;/);
});

test("Brevo sends to the booking customer, records API acceptance and classifies failed responses", async (t) => {
  const temporary = {
    BREVO_API_KEY: "fake-api-key",
    BREVO_SENDER_EMAIL: "sender@example.invalid",
    ADMIN_EMAIL: "admin@example.invalid",
  };
  for (const [key, value] of Object.entries(temporary)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }

  let calls = 0;
  const accepted = await sendAppointmentConfirmation(booking, async (url, request) => {
    calls++;
    assert.equal(url, "https://api.brevo.com/v3/smtp/email");
    assert.equal(request.headers["api-key"], temporary.BREVO_API_KEY);
    const data = JSON.parse(request.body);
    assert.equal(data.sender.email, temporary.BREVO_SENDER_EMAIL);
    assert.deepEqual(data.to, [{ name: booking.contact.name, email: booking.contact.email }]);
    assert.equal(data.cc, undefined);
    assert.equal(data.bcc, undefined);
    assert.equal(data.headers.idempotencyKey, booking.bookingId);
    assert.ok(data.textContent);
    assert.ok(data.htmlContent);
    return Response.json({ messageId: "synthetic-message-id" }, { status: 201 });
  });
  assert.deepEqual(accepted, { messageId: "synthetic-message-id" });
  await sendAppointmentConfirmation({ ...booking, status: "pending" }, () => { calls++; });
  assert.equal(calls, 1);
  const response = (status, body = {}) => async () => Response.json(body, { status });
  assert.equal((await sendAppointmentConfirmation(booking, response(429))).failure, "rate_limited");
  assert.equal((await sendAppointmentConfirmation(booking, response(401))).failure, "rejected");
  assert.equal((await sendAppointmentConfirmation(booking, response(400, { code: "duplicate_parameter" }))).failure, "unknown");
  assert.equal((await sendAppointmentConfirmation(booking, response(503))).failure, "unknown");
  assert.equal((await sendAppointmentConfirmation(booking, response(201))).failure, "unknown");
  assert.equal((await sendAppointmentConfirmation(booking, async () => { throw Error("network failure"); })).failure, "unknown");
});

test("email status allows only safe retries and keeps provider acceptance distinct from delivery", () => {
  const status = (job, date = now) => appointmentConfirmationEmailView({ ...booking, confirmationEmail: job }, date);
  assert.equal(status(undefined), null);
  const pending = { status: "pending", attempts: 0, retryAt: now };
  assert.equal(status(pending).canRetry, false);
  assert.equal(status(pending, new Date(+now + 30_001)).canRetry, true);
  assert.equal(status({ status: "failed", attempts: 1, failure: "unknown" }).canRetry, false);
  assert.equal(status({ ...pending, claim: { id: "claim", expiresAt: now } }).status, "failed");
  assert.equal(status({ status: "failed", attempts: 1, failure: "rejected" }).canRetry, true);
  const sent = status({ status: "sent", attempts: 1, providerMessageId: "message-id", sentAt: now });
  assert.equal(sent.status, "sent");
  assert.equal(sent.sentAt, now.toISOString());
  assert.equal(sent.providerMessageId, "message-id");
  assert.equal(sent.canRetry, false);
});
