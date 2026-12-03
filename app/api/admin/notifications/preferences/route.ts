import { connection } from "next/server";
import { adminAction, adminJson, adminRequestJson } from "../../../../lib/admin-auth-http";
import { firebaseNotificationConfigured } from "../../../../lib/appointment-notification-fcm";
import { getNotificationPreferences, saveNotificationPreferences } from "../../../../lib/appointment-notification-store";

export async function GET(request: Request) {
  await connection();
  return adminAction(request, async (session) => adminJson({
    preferences: await getNotificationPreferences(session), deliveryConfigured: firebaseNotificationConfigured(),
  }));
}

export function PUT(request: Request) {
  return adminAction(request, async (session) => {
    const input = await adminRequestJson(request);
    return adminJson({ preferences: await saveNotificationPreferences(session, input), deliveryConfigured: firebaseNotificationConfigured() });
  });
}
