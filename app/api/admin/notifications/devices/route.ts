import { adminAction, adminJson, adminRequestJson } from "../../../../lib/admin-auth-http";
import { attachNotificationDevice, detachNotificationDevice } from "../../../../lib/appointment-notification-store";

export function PUT(request: Request) {
  return adminAction(request, async (session) => adminJson(await attachNotificationDevice(session, await adminRequestJson(request))));
}

export function DELETE(request: Request) {
  return adminAction(request, async (session) => {
    await detachNotificationDevice(session, await adminRequestJson(request));
    return adminJson({ ok: true });
  });
}
