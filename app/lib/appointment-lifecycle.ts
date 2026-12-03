export const appointmentStatuses = ["upcoming", "in_progress", "completed", "missed", "cancelled", "pending", "rejected"] as const;
export const finalAppointmentStatuses = ["completed", "missed", "cancelled", "rejected"] as const;
export const appointmentStatusUpdates = ["confirmed", ...finalAppointmentStatuses] as const;

export type AppointmentStatus = typeof appointmentStatuses[number];
export type FinalAppointmentStatus = typeof finalAppointmentStatuses[number];
export type AppointmentStatusUpdate = typeof appointmentStatusUpdates[number];
export type StoredAppointmentStatus = "confirmed" | "pending" | FinalAppointmentStatus;
export type AppointmentStatusHistoryEntry = {
  from: AppointmentStatus;
  to: AppointmentStatusUpdate;
  changedAt: Date;
};

type LifecycleFields = { status: StoredAppointmentStatus; startAt: Date; endAt: Date };
type Rule = {
  stored: readonly StoredAppointmentStatus[];
  start?: "future" | "reached";
  end?: "future" | "reached";
};

const rules: Record<AppointmentStatus, readonly Rule[]> = {
  upcoming: [{ stored: ["confirmed"], start: "future", end: "future" }],
  in_progress: [{ stored: ["confirmed"], start: "reached", end: "future" }],
  completed: [{ stored: ["completed"] }],
  missed: [{ stored: ["missed"] }, { stored: ["confirmed"], end: "reached" }, { stored: ["pending"], start: "reached" }],
  cancelled: [{ stored: ["cancelled"] }],
  pending: [{ stored: ["pending"], start: "future" }],
  rejected: [{ stored: ["rejected"] }],
};

function timeMatches(instant: Date, boundary: Rule["start"], now: number) {
  return boundary === undefined || (instant.getTime() > now) === (boundary === "future");
}

export function appointmentStatus(booking: LifecycleFields, now = Date.now()): AppointmentStatus {
  for (const status of appointmentStatuses) {
    if (rules[status].some((rule) =>
      rule.stored.includes(booking.status) && timeMatches(booking.startAt, rule.start, now) &&
      timeMatches(booking.endAt, rule.end, now)
    )) return status;
  }
  throw new Error("The appointment has an unsupported status.");
}

export function appointmentStatusFilter(
  statuses: readonly AppointmentStatus[],
  now: Date,
) {
  function boundary(value: NonNullable<Rule["start"]>) {
    return value === "future" ? { $gt: now } : { $lte: now };
  }
  const filters = statuses.flatMap((status) => rules[status].map(({ stored, start, end }) => ({
    status: stored.length === 1 ? stored[0] : { $in: stored },
    ...(start ? { startAt: boundary(start) } : {}),
    ...(end ? { endAt: boundary(end) } : {}),
  })));
  return filters.length === 1 ? filters[0] : { $or: filters };
}

export function appointmentStatusActions(booking: LifecycleFields, now = Date.now()): AppointmentStatusUpdate[] {
  switch (appointmentStatus(booking, now)) {
    case "upcoming":
      return ["cancelled"];
    case "pending":
      return ["confirmed", "rejected"];
    case "in_progress":
      return ["completed", "missed", "cancelled"];
    case "missed":
      if (booking.status === "pending") return [];
      return booking.status === "missed" ? ["completed"] : ["completed", "missed"];
    default:
      return [];
  }
}
