import { connection } from "next/server";
import { adminAction, adminJson } from "../../../lib/admin-auth-http";
import { parseAppointmentListQuery } from "../../../lib/appointment-admin-query";
import { listAdminAppointments } from "../../../lib/appointment-admin-storage";

export async function GET(request: Request) {
  await connection();
  return adminAction(request, async ({ db }) =>
    adminJson(await listAdminAppointments(db, parseAppointmentListQuery(new URL(request.url).searchParams))));
}
