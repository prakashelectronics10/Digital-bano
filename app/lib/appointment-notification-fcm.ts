import { GoogleAuth } from "google-auth-library";
import { notificationPayload, type NotificationPlan } from "./appointment-notification-plan";

const messagingScope = "https://www.googleapis.com/auth/firebase.messaging";
const androidPackage = "com.digitalbano.digital_bano_admin";
const projectPattern = /^[a-z0-9][a-z0-9-]{3,61}[a-z0-9]$/;
type FirebaseClient = { projectId: string; auth: GoogleAuth };

let cached: FirebaseClient | undefined;

export class NotificationDeliveryError extends Error {
  constructor(
    readonly reason: string,
    readonly retryable: boolean,
    readonly invalidToken = false,
    readonly retryAfterMs = 0,
  ) {
    super(reason);
  }
}

export function firebaseProjectId() {
  return process.env.FIREBASE_PROJECT_ID?.trim() || process.env.GOOGLE_CLOUD_PROJECT?.trim();
}

export function firebaseNotificationConfigured() {
  const projectId = firebaseProjectId();
  return !!projectId && projectPattern.test(projectId) &&
    !!process.env.FIREBASE_CLIENT_EMAIL?.trim() === !!process.env.FIREBASE_PRIVATE_KEY?.trim();
}

function firebaseClient(): FirebaseClient {
  if (cached) return cached;
  const projectId = firebaseProjectId();
  if (!projectId || !projectPattern.test(projectId)) {
    throw new NotificationDeliveryError("firebase_not_configured", false);
  }
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n").trim();
  if ((!clientEmail || !privateKey) && (clientEmail || privateKey)) {
    throw new NotificationDeliveryError("firebase_credentials_incomplete", false);
  }
  cached = {
    projectId,
    auth: new GoogleAuth({
      projectId,
      scopes: [messagingScope],
      ...(clientEmail && privateKey ? { credentials: { client_email: clientEmail, private_key: privateKey } } : {}),
    }),
  };
  return cached;
}

export async function firebaseDeliveryClient() {
  const { auth, projectId } = firebaseClient();
  let accessToken: string | null | undefined;
  try {
    const timeout = AbortSignal.timeout(5_000);
    accessToken = await Promise.race([
      auth.getAccessToken(),
      new Promise<never>((_, reject) => timeout.addEventListener("abort", () => reject(timeout.reason), { once: true })),
    ]);
  } catch {
    throw new NotificationDeliveryError("firebase_auth_unavailable", true);
  }
  if (!accessToken) throw new NotificationDeliveryError("firebase_auth_unavailable", true);

  return firebaseMessageSender(projectId, accessToken);
}

export function firebaseMessageSender(projectId: string, accessToken: string) {
  return async function deliver(plan: NotificationPlan, token: string, audience: string) {
    const remaining = +plan.expiresAt - Date.now();
    if (remaining <= 0) return;
    const ttlSeconds = Math.min(2_419_200, Math.floor(remaining / 1000));
    const response = await fetch(`https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        message: {
          token,
          data: { ...notificationPayload(plan), audience },
          android: {
            ttl: `${ttlSeconds}s`,
            priority: plan.kind.startsWith("cancel") ? "NORMAL" : "HIGH",
            restricted_package_name: androidPackage,
          },
        },
      }),
      signal: AbortSignal.timeout(5_000),
      redirect: "error",
    });
    if (response.ok) {
      await response.body?.cancel().catch(() => {});
      return;
    }

    const body = await response.json().catch(() => null) as {
      error?: { details?: { errorCode?: string }[] };
    } | null;
    const errorCode = body?.error?.details?.find((entry) => entry.errorCode)?.errorCode;
    if (errorCode === "UNREGISTERED" || errorCode === "SENDER_ID_MISMATCH") {
      throw new NotificationDeliveryError("device_token_inactive", false, true);
    }
    const retryAfter = response.headers.get("retry-after") ?? "";
    const retryAfterMs = /^\d+$/.test(retryAfter) ? Number(retryAfter) * 1000 : Date.parse(retryAfter) - Date.now();
    throw new NotificationDeliveryError(`firebase_http_${response.status}`,
      response.status === 401 || response.status === 408 || response.status === 429 || response.status >= 500,
      false, Number.isFinite(retryAfterMs) ? Math.max(0, retryAfterMs) : 0);
  };
}
