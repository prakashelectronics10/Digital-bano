import type { StoredAppointmentStatus } from "./appointment-lifecycle";

export type WorkingInterval = { start: string; end: string };
export type WorkingDay = {
  weekday: number;
  enabled: boolean;
  intervals: WorkingInterval[];
  breaks: WorkingInterval[];
};
export type BlockedDate = {
  id: string;
  startDate: string;
  endDate: string;
  startTime?: string;
  endTime?: string;
  kind: "blocked" | "holiday" | "leave";
  reason?: string;
};
export type AppointmentSettings = {
  revision: number;
  enabled: boolean;
  timezone: string;
  durationMinutes: number;
  bufferMinutes: number;
  minimumAdvanceMinutes: number;
  maximumAdvanceDays: number;
  days: WorkingDay[];
  blockedDates: BlockedDate[];
};
export type AppointmentSlot = { startAt: string; endAt: string };
export type ReservedAppointment = {
  startAt: Date;
  endAt: Date;
  bufferMinutes?: number;
};
export type AppointmentReceipt = AppointmentSlot & {
  id: string;
  date: string;
  durationMinutes: number;
  timezone: string;
  status: StoredAppointmentStatus;
};

export const minuteMs = 60_000;
const dayMs = 24 * 60 * minuteMs;
export const maximumBufferMinutes = 720;
const maximumAdvanceDays = 365;

export const defaultAppointmentSettings: AppointmentSettings = {
  revision: 0,
  enabled: false,
  timezone: "Asia/Kolkata",
  durationMinutes: 30,
  bufferMinutes: 0,
  minimumAdvanceMinutes: 0,
  maximumAdvanceDays: 30,
  days: Array.from({ length: 7 }, (_, index) => ({ weekday: index + 1, enabled: false, intervals: [], breaks: [] })),
  blockedDates: [],
};

export class AppointmentSettingsInputError extends Error {}

type MinuteInterval = { start: number; end: number };

export function calendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "0001-01-01" || value > "9998-12-31") {
    return false;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function utcMidnight(date: string) {
  return Date.parse(`${date}T00:00:00.000Z`);
}

export function advanceDate(date: string, days: number) {
  return new Date(utcMidnight(date) + days * dayMs).toISOString().slice(0, 10);
}

export function canonicalSlotInstant(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\.000Z$/.test(value)) return false;
  const instant = new Date(value);
  return Number.isFinite(instant.getTime()) && instant.toISOString() === value;
}

function clockMinute(value: unknown, end = false) {
  if (end && value === "24:00") return 24 * 60;
  if (typeof value !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return NaN;
  return Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
}

function toMinuteInterval({ start, end }: WorkingInterval): MinuteInterval {
  return { start: clockMinute(start), end: clockMinute(end, true) };
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new AppointmentSettingsInputError("Please provide valid appointment settings.");
  }
  return value as Record<string, unknown>;
}

function integer(value: unknown, minimum: number, maximum: number, label: string) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new AppointmentSettingsInputError(`${label} must be between ${minimum} and ${maximum}.`);
  }
  return value;
}

function intervals(value: unknown, label: string): WorkingInterval[] {
  if (!Array.isArray(value) || value.length > 24) {
    throw new AppointmentSettingsInputError(`${label} must contain up to 24 intervals.`);
  }
  const parsed = value.map((raw) => {
    const { start, end } = record(raw);
    if (typeof start !== "string" || typeof end !== "string" || !(clockMinute(start) < clockMinute(end, true))) {
      throw new AppointmentSettingsInputError(`${label} must end after its start time.`);
    }
    return { start, end };
  }).sort((left, right) => left.start.localeCompare(right.start));

  if (parsed.some((interval, index) => index > 0 && interval.start < parsed[index - 1].end)) {
    throw new AppointmentSettingsInputError(`${label} must not overlap.`);
  }
  return parsed;
}

function workingDays(value: unknown): WorkingDay[] {
  if (!Array.isArray(value) || value.length !== 7) throw new AppointmentSettingsInputError("Provide settings for all seven weekdays.");

  const parsed = value.map((raw) => {
    const day = record(raw);
    const weekday = integer(day.weekday, 1, 7, "Weekday");
    if (typeof day.enabled !== "boolean") throw new AppointmentSettingsInputError("Choose whether each weekday accepts bookings.");
    const work = intervals(day.intervals, "Working hours");
    const breaks = intervals(day.breaks, "Break times");
    if (day.enabled && work.length === 0) {
      throw new AppointmentSettingsInputError("Each enabled weekday needs at least one working interval.");
    }
    if (breaks.some((pause) => !work.some((open) => open.start <= pause.start && open.end >= pause.end))) {
      throw new AppointmentSettingsInputError("Each break must fit within one working interval.");
    }
    return { weekday, enabled: day.enabled, intervals: work, breaks };
  }).sort((left, right) => left.weekday - right.weekday);

  if (new Set(parsed.map(({ weekday }) => weekday)).size !== 7) {
    throw new AppointmentSettingsInputError("Each weekday must appear exactly once.");
  }
  return parsed;
}

function blockedDates(value: unknown): BlockedDate[] {
  if (!Array.isArray(value) || value.length > 500) {
    throw new AppointmentSettingsInputError("Provide no more than 500 blocked dates and date ranges.");
  }
  const parsed = value.map((raw): BlockedDate => {
    const { id, startDate, endDate, startTime, endTime, kind, reason } = record(raw);
    if (typeof id !== "string" || !/^[\w-]{1,100}$/.test(id)) throw new AppointmentSettingsInputError("A blocked date is missing its identifier.");
    if (!calendarDate(startDate) || !calendarDate(endDate) || endDate < startDate) {
      throw new AppointmentSettingsInputError("Choose a valid start and end date for each block.");
    }
    if (kind !== "blocked" && kind !== "holiday" && kind !== "leave") {
      throw new AppointmentSettingsInputError("Choose a valid blocked date type.");
    }
    if (reason != null && (typeof reason !== "string" || reason.trim().length > 200)) {
      throw new AppointmentSettingsInputError("Keep the reason at 200 characters or fewer.");
    }
    const block: BlockedDate = { id, startDate, endDate, kind, ...(typeof reason === "string" && reason.trim() ? { reason: reason.trim() } : {}) };
    if (startTime == null && endTime == null) return block;
    if (startDate !== endDate || typeof startTime !== "string" || typeof endTime !== "string" ||
      !(clockMinute(startTime) < clockMinute(endTime, true))) {
      throw new AppointmentSettingsInputError("A timed block needs one date and an end time after its start time.");
    }
    return { ...block, startTime, endTime };
  });

  if (new Set(parsed.map(({ id }) => id)).size !== parsed.length) {
    throw new AppointmentSettingsInputError("Each blocked date needs a unique identifier.");
  }
  return parsed;
}

function zonedClock(timezone: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    calendar: "iso8601",
    numberingSystem: "latn",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}

function checkedTimezone(value: unknown) {
  if (typeof value === "string" && /^(?:UTC|[A-Za-z][A-Za-z0-9_+-]*(?:\/[A-Za-z0-9_+-]+)+)$/.test(value) && value.length <= 100) {
    try {
      zonedClock(value);
      return value;
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
    }
  }
  throw new AppointmentSettingsInputError("Enter a valid timezone, such as Asia/Kolkata.");
}

export function parseAppointmentSettings(input: unknown): AppointmentSettings {
  const settings = record(input);
  if (typeof settings.enabled !== "boolean") throw new AppointmentSettingsInputError("Choose whether to accept bookings.");
  const days = workingDays(settings.days);
  if (settings.enabled && !days.some(({ enabled }) => enabled)) {
    throw new AppointmentSettingsInputError("Enable at least one working day before accepting bookings.");
  }
  return {
    revision: integer(settings.revision, 0, Number.MAX_SAFE_INTEGER - 1, "Settings revision"),
    enabled: settings.enabled,
    timezone: checkedTimezone(settings.timezone),
    durationMinutes: integer(settings.durationMinutes, 1, 720, "Appointment duration"),
    bufferMinutes: integer(settings.bufferMinutes, 0, maximumBufferMinutes, "Buffer time"),
    minimumAdvanceMinutes: integer(settings.minimumAdvanceMinutes, 0, maximumAdvanceDays * 24 * 60, "Minimum advance time"),
    maximumAdvanceDays: integer(settings.maximumAdvanceDays, 1, maximumAdvanceDays, "Maximum advance days"),
    days,
    blockedDates: blockedDates(settings.blockedDates),
  };
}

function localParts(clock: Intl.DateTimeFormat, instant: number) {
  const parts = Object.fromEntries(clock.formatToParts(instant).map(({ type, value }) => [type, value]));
  return {
    date: `${parts.year.padStart(4, "0")}-${parts.month}-${parts.day}`,
    minute: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

function localEpoch(clock: Intl.DateTimeFormat, instant: number) {
  const local = localParts(clock, instant);
  return utcMidnight(local.date) + local.minute * minuteMs;
}

export function appointmentLocalDate(timezone: string, instant: number) {
  return localParts(zonedClock(timezone), instant).date;
}

function dateOffsets(clock: Intl.DateTimeFormat, date: string) {
  const plainMidnight = utcMidnight(date);
  const hours = [-36, -12, 0, 12, 24, 36, 60];
  return [...new Set(hours.map((hour) => {
    const instant = plainMidnight + hour * 60 * minuteMs;
    return localEpoch(clock, instant) - instant;
  }))];
}

function slotStart(clock: Intl.DateTimeFormat, plainStart: number, duration: number, offsets: number[]) {
  const candidates = offsets.map((offset) => plainStart - offset).sort((left, right) => left - right);
  // Keep one instance of a repeated wall-clock slot and omit candidates spanning a clock change.
  return candidates.find((start) => localEpoch(clock, start) === plainStart &&
    localEpoch(clock, start + duration) === plainStart + duration);
}

function openIntervals(day: WorkingDay, blocks: BlockedDate[]) {
  const exclusions = [
    ...day.breaks.map(toMinuteInterval),
    ...blocks.map((block) => ({ start: clockMinute(block.startTime), end: clockMinute(block.endTime, true) })),
  ].sort((left, right) => left.start - right.start);

  return day.intervals.map(toMinuteInterval).flatMap(({ start, end }) => {
    const periods: MinuteInterval[] = [];
    let cursor = start;
    for (const exclusion of exclusions) {
      if (exclusion.end <= cursor || exclusion.start >= end) continue;
      if (exclusion.start > cursor) periods.push({ start: cursor, end: exclusion.start });
      cursor = Math.max(cursor, exclusion.end);
    }
    if (cursor < end) periods.push({ start: cursor, end });
    return periods;
  });
}

export function appointmentDates(settings: AppointmentSettings, now: number) {
  const today = appointmentLocalDate(settings.timezone, now);
  return { today, lastDate: advanceDate(today, settings.maximumAdvanceDays) };
}

export function createSlotFinder(settings: AppointmentSettings, reserved: ReservedAppointment[], now: number) {
  const clock = zonedClock(settings.timezone);
  const { today, lastDate } = appointmentDates(settings, now);
  const earliest = now + settings.minimumAdvanceMinutes * minuteMs;
  const duration = settings.durationMinutes * minuteMs;
  const cadence = settings.durationMinutes + settings.bufferMinutes;
  const conflicts = reserved.map(({ startAt, endAt, bufferMinutes }) => ({
    start: startAt.getTime(),
    end: endAt.getTime(),
    buffer: Math.max(settings.bufferMinutes, bufferMinutes ?? 0) * minuteMs,
  }));

  return function slotsForDate(date: string, firstOnly = false): AppointmentSlot[] {
    if (!settings.enabled || date < today || date > lastDate) return [];
    const midnight = utcMidnight(date);
    const weekday = new Date(midnight).getUTCDay() || 7;
    const day = settings.days.find((workingDay) => workingDay.weekday === weekday);
    if (!day?.enabled) return [];

    const blocks = settings.blockedDates.filter((block) => block.startDate <= date && block.endDate >= date);
    if (blocks.some((block) => block.startTime == null)) return [];
    const offsets = dateOffsets(clock, date);
    const slots: AppointmentSlot[] = [];
    const nearby = conflicts.filter((booking) => booking.start - booking.buffer < midnight + 2 * dayMs &&
      booking.end + booking.buffer > midnight - dayMs);

    for (const interval of openIntervals(day, blocks)) {
      for (let minute = interval.start; minute + settings.durationMinutes <= interval.end; minute += cadence) {
        const start = slotStart(clock, midnight + minute * minuteMs, duration, offsets);
        if (start === undefined || start < earliest) continue;
        const end = start + duration;
        if (nearby.some((booking) => start < booking.end + booking.buffer && booking.start < end + booking.buffer)) continue;
        slots.push({ startAt: new Date(start).toISOString(), endAt: new Date(end).toISOString() });
        if (firstOnly) return slots;
      }
    }

    return slots;
  };
}

export function blockOverlapsAppointment(block: BlockedDate, booking: ReservedAppointment, timezone: string) {
  const clock = zonedClock(timezone);
  const from = booking.startAt.getTime();
  const to = booking.endAt.getTime();
  const start = localParts(clock, from);
  const end = localParts(clock, to - 1);
  if (end.date < block.startDate || start.date > block.endDate) return false;
  if (block.startTime == null) return true;
  const blockStart = clockMinute(block.startTime);
  const blockEnd = clockMinute(block.endTime, true);
  for (let instant = from; instant < to; instant += minuteMs) {
    const local = localParts(clock, instant);
    if (local.date === block.startDate && local.minute >= blockStart && local.minute < blockEnd) return true;
  }
  return false;
}
