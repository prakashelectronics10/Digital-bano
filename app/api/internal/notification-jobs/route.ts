import { createHash, timingSafeEqual } from "node:crypto";
import { connection } from "next/server";
import { adminEndpoint } from "../../../lib/admin-auth-http";
import { processAppointmentCancellationQueue, processAppointmentConfirmationQueue } from "../../../lib/appointment-confirmation-email";
import { NotificationDeliveryError } from "../../../lib/appointment-notification-fcm";
import { processNotificationQueue } from "../../../lib/appointment-notification-store";
import { PortfolioError, portfolioJson } from "../../../lib/http-response";
import { getDatabase } from "../../../lib/mongodb";

export const maxDuration = 28;

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

export function POST(request: Request) {
  const started = Date.now();
  return adminEndpoint(request, async () => {
    const secrets = [process.env.NOTIFICATION_CRON_SECRET?.trim(), process.env.CRON_SECRET?.trim()]
      .filter((value): value is string => !!value && value.length >= 32);
    if (!secrets.length) throw new PortfolioError(503, "The notification scheduler is not configured.");
    const authorization = digest(request.headers.get("authorization") ?? "");
    if (!secrets.some((secret) => timingSafeEqual(authorization, digest(`Bearer ${secret}`)))) {
      throw new PortfolioError(401, "Scheduler authentication is required.");
    }
    try {
      const db = await getDatabase();
      const [result] = await Promise.all([
        processNotificationQueue(db, undefined, started),
        Promise.all([processAppointmentConfirmationQueue(db), processAppointmentCancellationQueue(db)]).catch((error: unknown) => {
          console.error("Appointment confirmation email queue failed.", error instanceof Error ? error.name : "Unknown error");
        }),
      ]);
      if (result.deliveryUnavailable) throw new PortfolioError(503, "Firebase notification delivery is unavailable.");
      return portfolioJson(result);
    } catch (error) {
      if (error instanceof NotificationDeliveryError) {
        throw new PortfolioError(503, "Firebase notification delivery is unavailable.");
      }
      throw error;
    }
  });
}

export async function GET(request: Request) {
  await connection();
  return POST(request);
}
