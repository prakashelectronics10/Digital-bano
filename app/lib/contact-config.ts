import { isEmailAddress } from "./inquiry";

export type ContactConfig = {
  email: string | null;
  whatsapp: string | null;
  instagram: string | null;
  linkedin: string | null;
  deliveryEnabled: boolean;
};

function emailAddress(raw: string | undefined) {
  const email = raw?.trim();
  return email && isEmailAddress(email) ? email : null;
}

function httpsUrl(raw: string | undefined) {
  if (!raw) return null;

  try {
    const url = new URL(raw.trim());
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function getInquiryDeliveryConfig() {
  const webhook = httpsUrl(process.env.INQUIRY_WEBHOOK_URL);
  if (webhook) {
    return { method: "webhook" as const, url: webhook, token: process.env.INQUIRY_WEBHOOK_TOKEN?.trim() };
  }

  const key = process.env.INQUIRY_RESEND_API_KEY?.trim();
  const from = emailAddress(process.env.INQUIRY_FROM_EMAIL);
  const to = emailAddress(process.env.INQUIRY_TO_EMAIL?.trim() || process.env.DIGITAL_BANO_EMAIL);

  return key && from && to ? { method: "resend" as const, key, from, to } : null;
}

export function getContactConfig(): ContactConfig {
  const whatsapp = process.env.DIGITAL_BANO_WHATSAPP?.replace(/[\s().-]/g, "").replace(/^\+/, "");

  return {
    email: emailAddress(process.env.DIGITAL_BANO_EMAIL),
    whatsapp: whatsapp && /^[1-9]\d{7,14}$/.test(whatsapp) ? `https://wa.me/${whatsapp}` : null,
    instagram: httpsUrl(process.env.DIGITAL_BANO_INSTAGRAM_URL),
    linkedin: httpsUrl(process.env.DIGITAL_BANO_LINKEDIN_URL),
    deliveryEnabled: Boolean(getInquiryDeliveryConfig()),
  };
}
