import { createHash } from "node:crypto";
import type { AppointmentReceipt } from "./appointment-schedule";
import type { getInquiryDeliveryConfig } from "./contact-config";
import { formatInquiry, type Inquiry } from "./inquiry";

export async function deliverInquiry(
  delivery: NonNullable<ReturnType<typeof getInquiryDeliveryConfig>>,
  inquiry: Inquiry,
  appointment?: AppointmentReceipt,
) {
  const idempotencyKey = appointment
    ? `digital-bano-appointment/${appointment.id}`
    : `digital-bano-inquiry/${createHash("sha256").update(JSON.stringify(inquiry)).digest("hex")}`;
  const headers = new Headers({ "Content-Type": "application/json", "Idempotency-Key": idempotencyKey });
  const options: RequestInit = { method: "POST", headers, redirect: "error", signal: AbortSignal.timeout(8_000) };

  if (delivery.method === "webhook") {
    if (delivery.token) headers.set("Authorization", `Bearer ${delivery.token}`);
    const body = appointment ? { ...inquiry, appointment } : inquiry;
    const response = await fetch(delivery.url, { ...options, body: JSON.stringify(body) });
    await response.body?.cancel();
    return response.ok;
  }

  const consultation = appointment
    ? [
      "",
      `Consultation request: ${appointment.id}`,
      `Appointment status: ${appointment.status === "pending" ? "Pending approval" : appointment.status}`,
      `Start (UTC): ${appointment.startAt}`,
      `End (UTC): ${appointment.endAt}`,
      `Appointment timezone: ${appointment.timezone}`,
    ].join("\n")
    : "";
  headers.set("Authorization", `Bearer ${delivery.key}`);
  const response = await fetch("https://api.resend.com/emails", {
    ...options,
    body: JSON.stringify({
      from: `Digital Bano Website <${delivery.from}>`,
      to: [delivery.to],
      reply_to: inquiry.email,
      subject: appointment ? "New Digital Bano consultation request" : "New Digital Bano project inquiry",
      text: `${formatInquiry(inquiry)}${consultation}`,
    }),
  });

  if (!response.ok) {
    await response.body?.cancel();
    return false;
  }

  const result: { id?: unknown } | null = await response.json();
  return typeof result?.id === "string" && result.id.length > 0;
}
