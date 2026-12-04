import { connection } from "next/server";
import { adminAction, adminJson } from "../../../../lib/admin-auth-http";
import { readDeviceSchedule } from "../../../../lib/appointment-notification-store";

export async function GET(request: Request) {
  await connection();
  return adminAction(request, async (session) => adminJson({ notices: await readDeviceSchedule(session) }));
}
