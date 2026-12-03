import { connection } from "next/server";
import { adminAction } from "../../../lib/admin-auth-http";
import {
  appointmentLocalDate,
  AppointmentSettingsInputError,
  parseAppointmentSettings,
  type AppointmentSettings,
} from "../../../lib/appointment-schedule";
import { AppointmentError, readAppointmentSettings, saveAppointmentSettings } from "../../../lib/appointment-storage";
import { PortfolioError, portfolioJson, portfolioRequestBytes } from "../../../lib/http-response";

function settingsResponse(settings: AppointmentSettings) {
  return portfolioJson({ settings, today: appointmentLocalDate(settings.timezone, Date.now()) });
}

export async function GET(request: Request) {
  await connection();
  return adminAction(request, async () => settingsResponse(await readAppointmentSettings()));
}

export async function PUT(request: Request) {
  return adminAction(request, async () => {
    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
      throw new PortfolioError(415, "Provide appointment settings as JSON.");
    }

    const bytes = await portfolioRequestBytes(request, 384_000);
    let body: Record<string, unknown>;
    try {
      const payload: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new TypeError();
      body = payload as Record<string, unknown>;
    } catch {
      throw new PortfolioError(400, "Provide valid appointment settings.");
    }

    if (body.acknowledgeConflicts !== undefined && typeof body.acknowledgeConflicts !== "boolean") {
      throw new PortfolioError(422, "The conflict confirmation must be true or false.");
    }

    try {
      const next = parseAppointmentSettings(body.settings);
      return settingsResponse(await saveAppointmentSettings(next, body.acknowledgeConflicts === true));
    } catch (error) {
      if (error instanceof AppointmentSettingsInputError) return portfolioJson({ error: error.message }, 422);
      if (error instanceof AppointmentError) {
        return portfolioJson({ error: error.message, code: error.code, conflictCount: error.conflictCount }, 409);
      }
      throw error;
    }
  });
}
