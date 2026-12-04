import { advanceDate, calendarDate, utcMidnight } from "./appointment-schedule";
import { appointmentStatuses, type AppointmentStatus } from "./appointment-lifecycle";
import { PortfolioError } from "./http-response";
import { inquiryServices, type InquiryService } from "./inquiry";

const quickFilters = ["all", "today", "active", ...appointmentStatuses] as const;
const dateFilters = [
  "all", "today", "yesterday", "tomorrow", "this_week", "last_week", "next_week",
  "last_7_days", "last_30_days", "this_month", "last_month", "next_month", "custom",
] as const;
const sortOrders = ["nearest", "newest", "oldest", "booked", "name_asc", "name_desc"] as const;

export const appointmentServices = Object.entries(inquiryServices)
  .map(([id, [label]]) => ({ id, label }));

function isService(value: string): value is InquiryService {
  return Object.hasOwn(inquiryServices, value);
}

function option<T extends string>(value: string, valid: readonly T[], label: string): T {
  const match = valid.find((candidate) => candidate === value);
  if (match === undefined) throw new PortfolioError(422, "Choose a valid " + label + ".");
  return match;
}

function integer(value: string | null, fallback: number, maximum: number, label: string) {
  if (value === null) return fallback;
  const parsed = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
    throw new PortfolioError(422, "Choose a valid " + label + ".");
  }
  return parsed;
}

export function parseAppointmentListQuery(query: URLSearchParams) {
  const quick = option(query.get("quick") ?? "all", quickFilters, "quick filter");
  const sort = option(query.get("sort") ??
    (quick === "active" || quick === "upcoming" || quick === "in_progress" || quick === "pending" ? "nearest" : "newest"),
  sortOrders, "sort order");
  const from = query.get("from");
  const to = query.get("to");
  const range = option(query.get("range") ?? (from || to ? "custom" : "all"), dateFilters, "date filter");
  if (range === "custom" && (!calendarDate(from) || !calendarDate(to) || from > to)) {
    throw new PortfolioError(422, "Choose a valid start and end date.");
  }
  if (range !== "custom" && (from !== null || to !== null)) {
    throw new PortfolioError(422, "Use a custom date range for start and end dates.");
  }
  const status: AppointmentStatus[] = [...new Set(query.getAll("status")
    .flatMap((input) => input.split(","))
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => option(value, appointmentStatuses, "appointment status")))];
  const service = query.get("service");
  if (service !== null && !isService(service) && !/^custom-[a-f0-9]{24}$/.test(service)) throw new PortfolioError(422, "Choose a valid service.");
  const search = query.get("q")?.trim() ?? "";
  if (search.length > 120) throw new PortfolioError(422, "Search can contain up to 120 characters.");
  const page = integer(query.get("page"), 1, 100_000, "page number");
  const limit = integer(query.get("limit"), 20, 100, "page size");
  const counts = option(query.get("counts") ?? "1", ["0", "1"], "count option") === "1";
  return { quick, sort, range, from, to, status, service, search, page, limit, counts };
}

export type AppointmentListQuery = ReturnType<typeof parseAppointmentListQuery>;

export function appointmentDateRange(query: AppointmentListQuery, today: string): [string, string] | null {
  const monthStart = today.slice(0, 7) + "-01";
  const weekStart = advanceDate(today, -((new Date(utcMidnight(today)).getUTCDay() + 6) % 7));
  const nextMonth = (first: string) => advanceDate(first.slice(0, 7) + "-28", 4).slice(0, 7) + "-01";
  const day = (offset: number): [string, string] => [advanceDate(today, offset), advanceDate(today, offset)];
  switch (query.range) {
    case "all": return null;
    case "today": return day(0);
    case "yesterday": return day(-1);
    case "tomorrow": return day(1);
    case "this_week": return [weekStart, advanceDate(weekStart, 6)];
    case "last_week": return [advanceDate(weekStart, -7), advanceDate(weekStart, -1)];
    case "next_week": return [advanceDate(weekStart, 7), advanceDate(weekStart, 13)];
    case "last_7_days": return [advanceDate(today, -6), today];
    case "last_30_days": return [advanceDate(today, -29), today];
    case "this_month": return [monthStart, advanceDate(nextMonth(monthStart), -1)];
    case "last_month": {
      const last = advanceDate(monthStart, -1);
      return [last.slice(0, 7) + "-01", last];
    }
    case "next_month": {
      const first = nextMonth(monthStart);
      return [first, advanceDate(nextMonth(first), -1)];
    }
    case "custom": return [query.from!, query.to!];
  }
}
