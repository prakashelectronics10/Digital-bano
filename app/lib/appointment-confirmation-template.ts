import type { AppointmentDocument } from "./appointment-storage";
import { getContactConfig } from "./contact-config";
import { inquiryServices } from "./inquiry";
import { defaultSiteOrigin, siteOrigin } from "./site";
import { emailBrandHtml } from "./email-brand";

const subject = "Your Appointment Is Confirmed | Digital Bano";
const preview = "Your consultation with Digital Bano has been confirmed. View your appointment details.";
const intro = "Thank you for choosing Digital Bano! Your consultation has been reviewed and confirmed by our team.";
const closing = "We’re excited to learn more about your business and explore how Digital Bano can help you build the right digital solution.";

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function meetingLink(value: string | undefined) {
  if (!value) return;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password) return url.href;
  } catch {
    return;
  }
}

export function appointmentConfirmationTemplate(booking: AppointmentDocument) {
  const { contact, timezone, startAt, endAt } = booking;
  const day = new Intl.DateTimeFormat("en-US", { timeZone: timezone, weekday: "long" }).format(startAt);
  const date = new Intl.DateTimeFormat("en-US", { timeZone: timezone, dateStyle: "long" }).format(startAt);
  const time = new Intl.DateTimeFormat("en-US", { timeZone: timezone, timeStyle: "short" });
  const timezoneName = new Intl.DateTimeFormat("en-US", { timeZone: timezone, timeZoneName: "long" })
    .formatToParts(startAt).find(({ type }) => type === "timeZoneName")?.value;
  const duration = `${booking.durationMinutes} ${booking.durationMinutes === 1 ? "minute" : "minutes"}`;
  const fields = [
    ["Reference", booking.bookingId],
    ["Customer", contact.name],
    ["Requested service", contact.categoryLabel ?? inquiryServices[contact.service]?.[0] ?? contact.service],
    ["Requested project", contact.projectTitle],
    ["Day", day],
    ["Date", date],
    ["Start time", time.format(startAt)],
    ["End time", time.format(endAt)],
    ["Duration", duration],
    ["Timezone", timezoneName ? `${timezoneName} (${timezone})` : timezone],
    ["Status", "Confirmed"],
    ["Business", contact.business],
    ["Meeting method", booking.meetingMethod],
  ].filter((field): field is [string, string] => Boolean(field[1]));
  const link = meetingLink(booking.meetingUrl);
  const site = siteOrigin();
  const { email, whatsapp } = getContactConfig();
  const links = [
    ...(site ? [{ href: site, label: "Website" }] : []),
    ...(email ? [{ href: `mailto:${email}`, label: email }] : []),
    ...(whatsapp ? [{ href: whatsapp, label: "WhatsApp" }] : []),
  ];
  const textContent = [
    "DIGITAL BANO", "Your Ideas. Our Technology.", "", "Appointment Confirmed", "", `Hi ${contact.name},`, "",
    intro, "", ...fields.map(([label, value]) => `${label}: ${value}`), ...(link ? [`Meeting link: ${link}`] : []),
    "", closing, "If you have any questions regarding your appointment, please contact our team.", "",
    "Digital Bano", "Turning Ideas Into Digital Reality.", ...links.map(({ href }) => href.replace(/^mailto:/, "")),
  ].join("\n");
  const htmlContent = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Appointment Confirmed</title></head>
<body style="margin:0;background:#f4f5fb;color:#202743;font-family:Arial,sans-serif">
<div style="display:none;font-size:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">${preview}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f4f5fb"><tr><td align="center" style="padding:24px 12px">
<!--[if mso]><table role="presentation" width="600" align="center"><tr><td><![endif]-->
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background:#ffffff;border:1px solid #e2e5f2;border-radius:16px">
<tr><td style="padding:24px;border-bottom:1px solid #e2e5f2">
${emailBrandHtml()}<p style="margin:8px 0 0;font-size:13px;color:#515b74">Your Ideas. Our Technology.</p></td></tr>
<tr><td style="padding:24px;font-size:15px;line-height:1.6">
<h1 style="margin:0 0 14px;color:#202743;font-size:28px;line-height:1.2">Appointment Confirmed</h1>
<span style="background:#e8f5eb;border:1px solid #c9e8d3;border-radius:12px;color:#236242;padding:4px 9px;font-size:12px;font-weight:bold">Confirmed</span>
<p style="margin:22px 0 8px">Hi ${escapeHtml(contact.name)},</p><p style="margin:0 0 22px">${intro}</p>
<table width="100%" cellspacing="0" cellpadding="0" border="0" aria-label="Appointment details" style="background:#f8f8ff;border:1px solid #e3e3f4;border-radius:12px;table-layout:fixed">
${fields.map(([label, value]) => `<tr><th width="35%" scope="row" style="padding:9px 10px;text-align:left;vertical-align:top;color:#4d5478;font-size:13px;line-height:1.4;border-bottom:1px solid #e6e7f3">${escapeHtml(label)}</th><td style="padding:9px 10px;vertical-align:top;word-break:break-word;font-size:14px;line-height:1.4;border-bottom:1px solid #e6e7f3">${escapeHtml(value)}</td></tr>`).join("")}
</table>
${link ? `<p style="margin:16px 0"><a href="${escapeHtml(link)}" style="color:#4837b2;font-weight:bold">Open meeting link</a></p>` : ""}
<p style="margin:22px 0 8px">${closing}</p><p style="margin:0">If you have any questions regarding your appointment, please contact our team.</p>
</td></tr><tr><td style="padding:20px 24px;border-top:1px solid #e2e5f2;font-size:13px;line-height:1.6;color:#515b74">
<strong style="color:#202743">Digital Bano</strong><br>Turning Ideas Into Digital Reality.
${links.length ? `<br>${links.map(({ href, label }) => `<a href="${escapeHtml(href)}" style="color:#4837b2">${escapeHtml(label)}</a>`).join(" &nbsp;·&nbsp; ")}` : ""}
</td></tr></table><!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>`;
  return { subject, textContent, htmlContent };
}

export function appointmentCancellationTemplate(booking: AppointmentDocument) {
  const subject = "Your appointment has been cancelled | Digital Bano";
  const time = new Intl.DateTimeFormat("en-IN", {
    dateStyle: "full", timeStyle: "short", timeZone: booking.timezone,
  }).format(booking.startAt) + " (" + booking.timezone + ")";
  const name = booking.contact.name;
  const service = booking.contact.projectTitle ?? booking.contact.categoryLabel ?? inquiryServices[booking.contact.service][0];
  const site = new URL("/#contact", siteOrigin() ?? defaultSiteOrigin).href;
  const intro = "Your scheduled consultation with Digital Bano has been cancelled. If you would like to meet at another time, you can request a new appointment.";
  const information = [["Originally scheduled", time], ["Service", service], ["Reference", booking.bookingId]];
  const textContent = [
    "Digital Bano", "Appointment cancelled", "Hi " + name + ",", intro,
    ...information.map(([label, value]) => label + ": " + value),
    "Request a new appointment: " + site, "Digital Bano",
  ].join("\n\n");
  const htmlContent = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Appointment cancelled</title></head>
<body style="margin:0;background:#fff;color:#202743;font-family:Arial,sans-serif">
<table role="presentation" width="100%" cellspacing="0" cellpadding="16" style="background:#fff"><tr><td align="center">
<table role="presentation" width="100%" cellspacing="0" cellpadding="24" style="max-width:600px;text-align:left;border:1px solid #e2e5f2;border-radius:16px">
<tr><td>${emailBrandHtml()}</td></tr><tr><td style="line-height:1.6;border-top:1px solid #e2e5f2">
<h1 style="margin:0;color:#202743;font-size:27px">Appointment cancelled</h1>
<p>Hi ${escapeHtml(name)},</p><p>${intro}</p>
<table width="100%" cellspacing="0" cellpadding="8" style="background:#f8f8ff">
${information.map(([label, value]) => `<tr><th scope="row" align="left">${label}</th><td>${escapeHtml(value)}</td></tr>`).join("")}
</table><p><a href="${escapeHtml(site)}" style="color:#4837b2;font-weight:bold">Request a new appointment</a></p>
<p>Digital Bano</p></td></tr></table></td></tr></table></body></html>`;
  return { subject, textContent, htmlContent };
}
