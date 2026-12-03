import { adminAction, adminJson } from "../../../../../lib/admin-auth-http";
import { readAdminAppointment } from "../../../../../lib/appointment-admin-storage";
import { retryAppointmentConfirmation } from "../../../../../lib/appointment-confirmation-email";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminAction(request, async ({ db }) => {
    const { id } = await params;
    const appointment = await readAdminAppointment(db, id);
    await retryAppointmentConfirmation(db, appointment.id);
    return adminJson({ appointment: await readAdminAppointment(db, appointment.id) });
  });
}
