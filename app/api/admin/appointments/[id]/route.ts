import { after, connection } from "next/server";
import { adminAction, adminJson, adminRequestJson } from "../../../../lib/admin-auth-http";
import { readAdminAppointment, updateAdminAppointmentStatus } from "../../../../lib/appointment-admin-storage";
import { attemptAppointmentCancellation, attemptAppointmentConfirmation, immediateConfirmationRetryMs } from "../../../../lib/appointment-confirmation-email";
import { appointmentStatusUpdates } from "../../../../lib/appointment-lifecycle";
import { reconcileAppointmentNotifications } from "../../../../lib/appointment-notification-store";
import { PortfolioError } from "../../../../lib/http-response";

export const maxDuration = 28;

type AppointmentParams = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: AppointmentParams) {
  await connection();
  return adminAction(request, async ({ db }) =>
    adminJson({ appointment: await readAdminAppointment(db, (await params).id) }));
}

export async function PATCH(request: Request, { params }: AppointmentParams) {
  return adminAction(request, async ({ db }) => {
    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
      throw new PortfolioError(415, "Provide the appointment status as JSON.");
    }
    const input = await adminRequestJson(request);
    const status = appointmentStatusUpdates.find((candidate) => candidate === input.status);
    if (!status) throw new PortfolioError(422, "Choose a valid new appointment status.");
    const appointment = await updateAdminAppointmentStatus(db, (await params).id, status);
    if (status === "confirmed" && appointment.confirmationEmail?.status === "pending") {
      after(async () => {
        try {
          const retryAt = await attemptAppointmentConfirmation(db, appointment.id);
          if (retryAt && +retryAt - Date.now() <= immediateConfirmationRetryMs) {
            await new Promise((resolve) => setTimeout(resolve, Math.max(0, +retryAt - Date.now())));
            await attemptAppointmentConfirmation(db, appointment.id);
          }
        } catch (error) {
          console.error("Appointment confirmation email processing failed.", error instanceof Error ? error.name : "Unknown error");
        }
      });
    }
    if (status === "cancelled") {
      after(async () => {
        try {
          await attemptAppointmentCancellation(db, appointment.id);
        } catch (error) {
          console.error("Appointment cancellation email processing failed.", error instanceof Error ? error.name : "Unknown error");
        }
      });
    }
    try {
      await reconcileAppointmentNotifications(appointment.id, db);
    } catch (error) {
      console.error("Appointment notification reconciliation failed.", error instanceof Error ? error.name : "Unknown error");
    }
    return adminJson({ appointment });
  });
}
