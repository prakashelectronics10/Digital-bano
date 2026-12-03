import { calendarDate } from "../../../lib/appointment-schedule";
import { appointmentAvailability } from "../../../lib/appointment-storage";
import { portfolioJson } from "../../../lib/http-response";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const month = searchParams.get("month") ?? undefined;
  const date = searchParams.get("date") ?? undefined;
  if ((month !== undefined && (!/^\d{4}-\d{2}$/.test(month) || !calendarDate(`${month}-01`))) ||
    (date !== undefined && (!calendarDate(date) || (month !== undefined && !date.startsWith(month))))) {
    return portfolioJson({ error: "Choose a valid appointment date or month." }, 422);
  }

  try {
    return portfolioJson(await appointmentAvailability({ month, date }));
  } catch (error) {
    console.error("Appointment availability failed.", error instanceof Error ? error.name : "Unknown error");
    return portfolioJson({ error: "Appointment availability is temporarily unavailable." }, 503);
  }
}
