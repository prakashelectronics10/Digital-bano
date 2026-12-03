import { isEmailAddress } from "./inquiry";

export function brevoSettings() {
  const email = process.env.BREVO_SENDER_EMAIL?.trim();
  const apiKey = process.env.BREVO_API_KEY?.trim();
  if (!email || !isEmailAddress(email) || !apiKey) return;
  return { apiKey, sender: { email, name: process.env.BREVO_SENDER_NAME?.trim() || "Digital Bano" } };
}
