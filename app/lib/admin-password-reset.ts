import { randomInt } from "node:crypto";
import { adminEmail, adminRateLimit, auditAdmin, authCollections, parseOpaqueId, recipientVersion, type AdminSession } from "./admin-auth";
import { digest, hmac, hashCustomPassword, isStrongPassword, opaqueToken, safeEqual } from "./admin-password";
import { brevoSettings } from "./brevo-settings";
import { PortfolioError } from "./http-response";
import { emailBrandHtml } from "./email-brand";

const validitySeconds = 300;
const cooldownSeconds = 60;
const maxAttempts = 5;

function resetSettings() {
  const to = adminEmail();
  const settings = brevoSettings();
  const secret = process.env.PASSWORD_RESET_OTP_SECRET?.trim();
  if (!to || !settings || !secret || secret.length < 32) return;
  return { ...settings, to, secret };
}

export function passwordResetAvailable() {
  return !!resetSettings();
}

function requireResetSettings() {
  const settings = resetSettings();
  if (!settings) throw new PortfolioError(503, "Password reset email is not configured.");
  return settings;
}

async function sendResetCode(settings: NonNullable<ReturnType<typeof resetSettings>>, code: string) {
  const paragraphs = [
    "Hello Admin,",
    "We received a request to reset your Digital Bano Admin custom login password.",
    "This verification code is valid for 5 minutes. For your security, do not share it with anyone.",
    "If you did not request a password reset, you can safely ignore this email.",
  ];
  const subject = "Digital Bano Admin – Password Reset Verification";
  const textContent = [paragraphs[0], paragraphs[1], `Your verification code is: ${code}`, paragraphs[2], paragraphs[3],
    "Digital Bano", "Security & Account Management"].join("\n\n");
  const htmlContent = `<!doctype html>
    <html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
    <body style="margin:0;padding:24px;background:#f4f5ff;color:#1d2240;font-family:Arial,sans-serif">
      <div style="max-width:520px;margin:auto;padding:28px;background:#fff;border:1px solid #e4e7f2;border-radius:16px">
        <div style="padding-bottom:20px;margin-bottom:22px;border-bottom:1px solid #e4e7f2">${emailBrandHtml()}<p style="margin:8px 0 0;color:#58617a;font-size:13px">Security &amp; Account Management</p></div>
        <h1 style="margin-top:0;color:#3b42b7;font-size:23px">Reset your custom password</h1>
        <p>${paragraphs[0]}</p><p>${paragraphs[1]}</p>
        <p>Your verification code is:</p>
        <p style="padding:16px;text-align:center;background:#eeedff;color:#3c2baf;border-radius:10px;font-size:30px;letter-spacing:6px;font-weight:bold">${code}</p>
        <p>${paragraphs[2]}</p><p>${paragraphs[3]}</p>
        <p style="margin-bottom:0"><strong>Digital Bano</strong><br>Security &amp; Account Management</p>
      </div>
    </body></html>`;

  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": settings.apiKey, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: settings.sender, to: [{ email: settings.to }], subject, textContent, htmlContent,
    }),
    signal: AbortSignal.timeout(8_000),
    redirect: "error",
  });
  if (!response.ok) {
    await response.body?.cancel();
    console.warn("Brevo rejected an admin password reset email.", response.status);
    throw new Error("Brevo did not accept the email.");
  }
  const payload = await response.json() as { messageId?: unknown };
  if (typeof payload.messageId !== "string" || !payload.messageId) throw new Error("Brevo did not confirm the email.");
}

function invalidCode() {
  return new PortfolioError(422, "The verification code is incorrect, expired, or already used. Request a new code if needed.");
}

function invalidReset() {
  return new PortfolioError(422, "Password verification has expired. Request a new code.");
}

export async function requestPasswordReset(request: Request, session: AdminSession) {
  const settings = requireResetSettings();
  await adminRateLimit(session.db, request, "reset.request", 6, 12, 60);
  const { accounts } = await authCollections(session.db);
  const _id = session.account._id;
  const revision = session.account.revision;
  const now = new Date();
  const id = opaqueToken();
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const recipient = recipientVersion(settings.to, session.account);
  const codeHash = hmac(settings.secret, `${id}:${recipient}:${code}`);
  const reset = {
    id, sessionId: session._id, recipient, codeHash, requestedAt: now, phase: "sending" as const,
    expiresAt: new Date(+now + validitySeconds * 1000), attempts: 0,
  };
  const began = await accounts.updateOne({
    _id, revision,
    $or: [
      { reset: { $exists: false } },
      { "reset.requestedAt": { $lte: new Date(+now - cooldownSeconds * 1000) } },
    ],
  }, { $set: { reset } });
  if (!began.matchedCount) {
    const active = await accounts.findOne({ _id, revision }, { projection: { "reset.requestedAt": 1 } });
    const remaining = Math.max(1, Math.ceil(((active?.reset?.requestedAt.getTime() ?? +now) + cooldownSeconds * 1000 - Date.now()) / 1000));
    throw new PortfolioError(429, "Wait before requesting a new verification code.", { "Retry-After": String(remaining) });
  }
  try {
    await sendResetCode(settings, code);
  } catch {
    await auditAdmin(session.db, request, "reset.delivery_failed");
    throw new PortfolioError(503, "The verification email could not be sent. Try again shortly.");
  }

  const accepted = await accounts.updateOne(
    { _id, revision, "reset.id": id, "reset.phase": "sending" },
    { $set: { "reset.phase": "ready", "reset.expiresAt": new Date(Date.now() + validitySeconds * 1000) } },
  );
  if (!accepted.matchedCount) throw invalidReset();
  await auditAdmin(session.db, request, "reset.code_sent");
  return { challengeId: id, expiresIn: validitySeconds, resendAfter: cooldownSeconds };
}

export async function verifyResetCode(request: Request, session: AdminSession, challengeId: unknown, code: unknown) {
  const settings = requireResetSettings();
  await adminRateLimit(session.db, request, "reset.verify", 15, 30);
  const id = parseOpaqueId(challengeId, "Choose a valid verification challenge.");
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) throw invalidCode();
  const { accounts } = await authCollections(session.db);
  const recipient = recipientVersion(settings.to, session.account);
  const filter = {
    _id: session.account._id, revision: session.account.revision, "reset.id": id,
    "reset.sessionId": session._id, "reset.recipient": recipient, "reset.phase": "ready" as const,
    "reset.expiresAt": { $gt: new Date() },
  };
  const attempted = await accounts.findOneAndUpdate(
    { ...filter, "reset.attempts": { $lt: maxAttempts } },
    { $inc: { "reset.attempts": 1 } },
    { returnDocument: "after" },
  );
  if (!attempted?.reset || !safeEqual(attempted.reset.codeHash, hmac(settings.secret, `${id}:${recipient}:${code}`))) {
    await auditAdmin(session.db, request, "reset.verification_failed");
    throw invalidCode();
  }
  const resetToken = opaqueToken();
  const verified = await accounts.updateOne(
    { ...filter, "reset.expiresAt": { $gt: new Date() } },
    { $set: {
      "reset.phase": "verified",
      "reset.tokenHash": digest(resetToken),
      "reset.expiresAt": new Date(Date.now() + validitySeconds * 1000),
    } },
  );
  if (!verified.matchedCount) throw invalidCode();
  await auditAdmin(session.db, request, "reset.code_verified");
  return { resetToken };
}

export async function completePasswordReset(request: Request, session: AdminSession, inputToken: unknown, password: unknown) {
  const settings = requireResetSettings();
  await adminRateLimit(session.db, request, "reset.complete", 8, 16);
  const token = parseOpaqueId(inputToken, "Choose a valid password verification token.");
  if (typeof password !== "string" || password.length > 256 || !isStrongPassword(password)) {
    throw new PortfolioError(422, "Use 12–128 characters and at least three of uppercase, lowercase, numbers, and symbols. Avoid spaces at either end.");
  }
  const { accounts } = await authCollections(session.db);
  const filter = {
    _id: session.account._id, revision: session.account.revision, "reset.phase": "verified" as const,
    "reset.sessionId": session._id, "reset.recipient": recipientVersion(settings.to, session.account),
    "reset.tokenHash": digest(token), "reset.expiresAt": { $gt: new Date() },
  };
  if (!await accounts.findOne(filter, { projection: { _id: 1 } })) {
    await auditAdmin(session.db, request, "reset.completion_failed");
    throw invalidReset();
  }
  const customPasswordHash = await hashCustomPassword(password);
  // The account revision makes old sessions, refresh tokens and biometric keys
  // unusable in the same atomic update that consumes the reset token.
  const updated = await accounts.updateOne(
    { ...filter, "reset.expiresAt": { $gt: new Date() } },
    { $set: { customPasswordHash }, $unset: { reset: "" }, $inc: { revision: 1 } },
  );
  if (!updated.matchedCount) throw invalidReset();
  await auditAdmin(session.db, request, "reset.password_updated");
  return { ok: true };
}
