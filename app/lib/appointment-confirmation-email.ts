import { randomUUID } from "node:crypto";
import type { Db, Filter } from "mongodb";
import { appointmentCancellationTemplate, appointmentConfirmationTemplate } from "./appointment-confirmation-template";
import type { AppointmentDocument } from "./appointment-storage";
import { brevoSettings } from "./brevo-settings";
import { PortfolioError } from "./http-response";
import { isEmailAddress } from "./inquiry";

type Failure = "provider_unavailable" | "rate_limited" | "rejected" | "invalid_recipient" | "unknown" | "expired";

export type AppointmentConfirmationEmail = {
  status: "pending" | "sent" | "failed";
  attempts: number;
  retryAt?: Date;
  claim?: { id: string; expiresAt: Date };
  sentAt?: Date;
  providerMessageId?: string;
  failure?: Failure;
};

const maximumAttempts = 3;
const leaseDuration = 30_000;
const providerTimeout = 8_000;
export const immediateConfirmationRetryMs = 2_000;

function collection(db: Db) {
  return db.collection<AppointmentDocument>("appointments", { readPreference: "primary", writeConcern: { w: "majority" } });
}

export function appointmentConfirmationEmailView(booking: AppointmentDocument, now: Date) {
  const job = booking.confirmationEmail;
  if (!job) return null;
  const eligible = booking.status === "confirmed" && booking.startAt > now;
  const staleClaim = job.claim && job.claim.expiresAt <= now;
  const failure = job.status === "pending"
    ? staleClaim ? "unknown" : eligible ? job.failure : "expired"
    : job.failure;
  const status = job.status === "pending" && (staleClaim || !eligible) ? "failed" : job.status;
  const retryDue = !!job.retryAt && +job.retryAt + (job.attempts ? 0 : leaseDuration) <= +now;
  const canRetry = eligible && !job.claim && (
    (status === "failed" && (failure === "provider_unavailable" || failure === "rejected")) ||
    (retryDue && (status === "pending" || failure === "rate_limited"))
  );
  return {
    status,
    sentAt: job.sentAt?.toISOString() ?? null,
    providerMessageId: job.providerMessageId ?? null,
    retryAt: status === "pending" || failure === "rate_limited"
      ? job.retryAt ? new Date(+job.retryAt + (job.attempts ? 0 : leaseDuration)).toISOString() : null
      : null,
    failure: failure ?? null,
    canRetry,
  };
}

type Result = { messageId: string } | { failure: Failure; retryAfterMs?: number };

function retryDelay(header: string | null, now: Date) {
  if (!header) return 0;
  if (/^\d+$/.test(header)) return Math.min(Number(header) * 1000, 24 * 60 * 60 * 1000);
  return Math.min(Math.max(0, Date.parse(header) - +now) || 0, 24 * 60 * 60 * 1000);
}

export async function sendAppointmentConfirmation(booking: AppointmentDocument, send = fetch): Promise<Result> {
  if (booking.status !== "confirmed") return { failure: "expired" };
  return sendAppointmentEmail(booking, send, false);
}

async function sendAppointmentEmail(booking: AppointmentDocument, send: typeof fetch, cancelled: boolean): Promise<Result> {
  const settings = brevoSettings();
  if (!settings) return { failure: "provider_unavailable" };
  if (!isEmailAddress(booking.contact.email)) return { failure: "invalid_recipient" };
  const content = cancelled ? appointmentCancellationTemplate(booking) : appointmentConfirmationTemplate(booking);
  try {
    const response = await send("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": settings.apiKey, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: settings.sender,
        to: [{ email: booking.contact.email, name: booking.contact.name }],
        headers: { idempotencyKey: cancelled ? booking.bookingId + "-cancelled" : booking.bookingId },
        ...content,
      }),
      signal: AbortSignal.timeout(providerTimeout),
      redirect: "error",
    });
    if (response.status === 429) {
      await response.body?.cancel();
      return { failure: "rate_limited", retryAfterMs: retryDelay(response.headers.get("retry-after"), new Date()) };
    }
    if (!response.ok) {
      const body = await response.json().catch(() => null) as { code?: unknown } | null;
      if (response.status >= 500 || response.status === 408 || response.status === 409 || body?.code === "duplicate_parameter") {
        return { failure: "unknown" };
      }
      return { failure: "rejected" };
    }
    const body = await response.json() as { messageId?: unknown } | null;
    return typeof body?.messageId === "string" && body.messageId.trim()
      ? { messageId: body.messageId }
      : { failure: "unknown" };
  } catch {
    return { failure: "unknown" };
  }
}

export async function attemptAppointmentConfirmation(
  db: Db,
  bookingId: string,
  send = sendAppointmentConfirmation,
  now = new Date(),
) {
  const bookings = collection(db);
  const claim = { id: randomUUID(), expiresAt: new Date(+now + leaseDuration) };
  const booking = await bookings.findOneAndUpdate({
    bookingId,
    status: "confirmed",
    startAt: { $gt: now },
    "confirmationEmail.status": "pending",
    "confirmationEmail.claim": { $exists: false },
    "confirmationEmail.retryAt": { $lte: now },
  }, {
    $set: { "confirmationEmail.claim": claim },
    $inc: { "confirmationEmail.attempts": 1 },
  }, { returnDocument: "after" });
  if (!booking?.confirmationEmail) return;
  const { attempts } = booking.confirmationEmail;
  const result = await send(booking).catch((): Result => ({ failure: "unknown" }));
  const finishedAt = new Date();
  let next: AppointmentConfirmationEmail;
  if ("messageId" in result) {
    next = { status: "sent", attempts, sentAt: finishedAt, providerMessageId: result.messageId };
  } else {
    const backoff = attempts === 1 ? immediateConfirmationRetryMs : 60_000 * 2 ** (attempts - 2);
    const retryAt = new Date(+finishedAt + Math.max(backoff, result.retryAfterMs ?? 0));
    next = result.failure === "rate_limited" && attempts < maximumAttempts && retryAt < booking.startAt
      ? { status: "pending", attempts, retryAt, failure: result.failure }
      : { status: "failed", attempts, failure: result.failure, ...(result.failure === "rate_limited" ? { retryAt } : {}) };
  }
  // A timed-out process may have submitted the email before persisting its result,
  // so only the request that holds the original claim can record the outcome.
  await bookings.updateOne(
    { _id: booking._id, "confirmationEmail.claim.id": claim.id },
    { $set: { confirmationEmail: next } },
  );
  if (next.status === "pending") return next.retryAt;
}

export async function retryAppointmentConfirmation(db: Db, bookingId: string, now = new Date()) {
  const bookings = collection(db);
  const eligible: Filter<AppointmentDocument> = {
    bookingId,
    status: "confirmed",
    startAt: { $gt: now },
    "confirmationEmail.claim": { $exists: false },
  };
  const reset = await bookings.updateOne({
    ...eligible,
    "confirmationEmail.status": "failed",
    $or: [
      { "confirmationEmail.failure": { $in: ["provider_unavailable", "rejected"] } },
      { "confirmationEmail.failure": "rate_limited", "confirmationEmail.retryAt": { $lte: now } },
    ],
  }, { $set: { confirmationEmail: { status: "pending", attempts: 0, retryAt: now } } });
  if (!reset.modifiedCount) {
    const pending = await bookings.findOne({
      ...eligible,
      "confirmationEmail.status": "pending",
      $or: [
        { "confirmationEmail.attempts": { $gt: 0 }, "confirmationEmail.retryAt": { $lte: now } },
        { "confirmationEmail.attempts": 0, "confirmationEmail.retryAt": { $lte: new Date(+now - leaseDuration) } },
      ],
    });
    if (!pending) throw new PortfolioError(409, "This confirmation email is unavailable for retry.");
  }
  await attemptAppointmentConfirmation(db, bookingId);
}

export async function processAppointmentConfirmationQueue(db: Db, now = new Date()) {
  const bookings = collection(db);
  await bookings.updateMany({
    "confirmationEmail.status": "pending",
    "confirmationEmail.claim.expiresAt": { $lte: now },
  }, {
    $set: { "confirmationEmail.status": "failed", "confirmationEmail.failure": "unknown" },
    $unset: { "confirmationEmail.claim": "", "confirmationEmail.retryAt": "" },
  });
  const queued = await bookings.find({
    status: "confirmed",
    startAt: { $gt: now },
    "confirmationEmail.status": "pending",
    "confirmationEmail.claim": { $exists: false },
    "confirmationEmail.retryAt": { $lte: now },
  }, { projection: { bookingId: 1 }, sort: { "confirmationEmail.retryAt": 1 }, limit: 4 }).toArray();
  await Promise.all(queued.map(({ bookingId }) => attemptAppointmentConfirmation(db, bookingId)));
}

export async function attemptAppointmentCancellation(db: Db, bookingId: string, now = new Date()) {
  const bookings = collection(db);
  const claim = { id: randomUUID(), expiresAt: new Date(+now + leaseDuration) };
  const booking = await bookings.findOneAndUpdate({
    bookingId, status: "cancelled", "cancellationEmail.status": "pending",
    "cancellationEmail.claim": { $exists: false }, "cancellationEmail.retryAt": { $lte: now },
  }, {
    $set: { "cancellationEmail.claim": claim },
    $inc: { "cancellationEmail.attempts": 1 },
  }, { returnDocument: "after" });
  if (!booking?.cancellationEmail) return;
  const { attempts } = booking.cancellationEmail;
  const result = await sendAppointmentEmail(booking, fetch, true);
  const finishedAt = new Date();
  let job: AppointmentConfirmationEmail;
  if ("messageId" in result) {
    job = { status: "sent", attempts, sentAt: finishedAt, providerMessageId: result.messageId };
  } else {
    const retry = ["rate_limited", "provider_unavailable"].includes(result.failure) && attempts < maximumAttempts;
    job = retry
      ? { status: "pending", attempts, failure: result.failure, retryAt: new Date(+finishedAt + Math.max(60_000 * attempts, result.retryAfterMs ?? 0)) }
      : { status: "failed", attempts, failure: result.failure };
  }
  await bookings.updateOne({ _id: booking._id, "cancellationEmail.claim.id": claim.id }, { $set: { cancellationEmail: job } });
}

export async function processAppointmentCancellationQueue(db: Db, now = new Date()) {
  const bookings = collection(db);
  await bookings.updateMany({
    "cancellationEmail.status": "pending", "cancellationEmail.claim.expiresAt": { $lte: now },
  }, {
    $set: { "cancellationEmail.status": "failed", "cancellationEmail.failure": "unknown" },
    $unset: { "cancellationEmail.claim": "", "cancellationEmail.retryAt": "" },
  });
  const queued = await bookings.find({
    status: "cancelled", "cancellationEmail.status": "pending",
    "cancellationEmail.claim": { $exists: false }, "cancellationEmail.retryAt": { $lte: now },
  }, { projection: { bookingId: 1 }, sort: { "cancellationEmail.retryAt": 1 }, limit: 4 }).toArray();
  await Promise.all(queued.map(({ bookingId }) => attemptAppointmentCancellation(db, bookingId)));
}
