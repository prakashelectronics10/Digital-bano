import { canonicalSlotInstant } from "../../lib/appointment-schedule";
import { notifyAdminOfAppointmentBooking, reconcileAppointmentNotifications } from "../../lib/appointment-notification-store";
import { AppointmentError, bookAppointment, deliverAppointmentNotice } from "../../lib/appointment-storage";
import { getInquiryDeliveryConfig } from "../../lib/contact-config";
import { PortfolioError, portfolioJson, portfolioRequestBytes } from "../../lib/http-response";
import { deliverInquiry } from "../../lib/inquiry-delivery";
import { validateInquiry } from "../../lib/inquiry";
import { InquiryProjectUnavailable } from "../../lib/booking-projects-server";
import { recordWebsiteBooking } from "../../lib/website-analytics";

const requestId = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const bodyLimit = 24_000;

export async function POST(request: Request) {
  const invalid = (status: number) => portfolioJson({ ok: false, code: "invalid" }, status);
  if (request.headers.get("sec-fetch-site") === "cross-site") return invalid(403);
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return invalid(415);
  const idempotencyKey = request.headers.get("idempotency-key");
  if (!idempotencyKey || !requestId.test(idempotencyKey)) return invalid(400);

  let raw: Record<string, unknown>;
  try {
    const json = new TextDecoder("utf-8", { fatal: true }).decode(await portfolioRequestBytes(request, bodyLimit));
    const payload: unknown = JSON.parse(json);
    if (typeof payload !== "object" || !payload || Array.isArray(payload)) return invalid(400);
    raw = payload as Record<string, unknown>;
  } catch (error) {
    return invalid(error instanceof PortfolioError ? error.status : 400);
  }

  if (raw.faxNumber) return invalid(400);
  const { inquiry, errors } = validateInquiry({ ...raw, consultationDate: undefined });
  if (!inquiry) return portfolioJson({ ok: false, code: "invalid", errors }, 422);
  const slot = raw.appointment;
  if (!slot || typeof slot !== "object" || Array.isArray(slot)) return invalid(422);
  const { startAt, endAt } = slot as Record<string, unknown>;
  if (!canonicalSlotInstant(startAt) || !canonicalSlotInstant(endAt) || endAt <= startAt) return invalid(422);

  try {
    const booking = await bookAppointment(inquiry, { startAt, endAt }, idempotencyKey.toLowerCase());
    if (booking.created) {
      await recordWebsiteBooking(request);
      try {
        await notifyAdminOfAppointmentBooking(booking.appointment.id);
      } catch (error) {
        console.error("New appointment push notification failed.", error instanceof Error ? error.name : "Unknown error");
      }
    }
    try {
      await reconcileAppointmentNotifications(booking.appointment.id);
    } catch (error) {
      console.error("Appointment notification reconciliation failed.", error instanceof Error ? error.name : "Unknown error");
    }
    const delivery = getInquiryDeliveryConfig();
    if (delivery) {
      try {
        await deliverAppointmentNotice(booking, () => deliverInquiry(delivery, booking.inquiry, booking.appointment));
      } catch (error) {
        console.error("Appointment notice failed.", error instanceof Error ? error.name : "Unknown error");
      }
    }
    return portfolioJson({ ok: true, appointment: booking.appointment }, booking.created ? 201 : 200);
  } catch (error) {
    if (error instanceof InquiryProjectUnavailable) {
      return portfolioJson({ ok: false, code: "invalid", errors: { service: "invalid" } }, 422);
    }
    if (error instanceof AppointmentError) {
      const taken = error.code === "slot_taken";
      return portfolioJson({ ok: false, code: taken ? "slot_unavailable" : error.code, ...(taken ? { reason: "already_booked" } : {}), error: error.message }, 409);
    }
    console.error("Appointment booking failed.", error instanceof Error ? error.name : "Unknown error");
    return portfolioJson({ ok: false, code: "unavailable" }, 503);
  }
}
