import type { Collection, Db, Filter, MongoClient, Sort } from "mongodb";
import {
  appointmentStatus, appointmentStatusActions, appointmentStatusFilter,
  type AppointmentStatusUpdate,
} from "./appointment-lifecycle";
import { appointmentDateRange, appointmentServices, type AppointmentListQuery } from "./appointment-admin-query";
import { appointmentConfirmationEmailView } from "./appointment-confirmation-email";
import { appointmentLocalDate } from "./appointment-schedule";
import { readAppointmentSettings, type AppointmentDocument } from "./appointment-storage";
import { PortfolioError } from "./http-response";
import { inquiryServices } from "./inquiry";

const activeStatuses = ["in_progress", "upcoming"] as const;
const statisticStatuses = ["pending", "upcoming", "completed", "missed", "cancelled"] as const;
const nameCollation = { locale: "en", strength: 2 };
const initialized = new WeakMap<MongoClient, Map<string, Promise<void>>>();
const bookingIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function appointmentCollection(db: Db) {
  return db.collection<AppointmentDocument>("appointments", {
    readPreference: "primary",
    writeConcern: { w: "majority" },
  });
}

async function appointmentIndexes(db: Db, bookings: Collection<AppointmentDocument>) {
  let databases = initialized.get(db.client);
  if (!databases) {
    databases = new Map();
    initialized.set(db.client, databases);
  }
  const existing = databases.get(db.databaseName);
  if (existing) return existing;
  const create = bookings.createIndexes([
    { key: { bookingId: 1 }, name: "appointment_admin_reference" },
    { key: { startAt: 1, _id: 1 }, name: "appointment_admin_schedule" },
    { key: { date: 1, startAt: 1, _id: 1 }, name: "appointment_admin_date" },
    { key: { createdAt: -1, _id: -1 }, name: "appointment_admin_booked" },
    { key: { "contact.name": 1, _id: 1 }, name: "appointment_admin_name", collation: nameCollation },
    { key: { "confirmationEmail.status": 1, "confirmationEmail.retryAt": 1 }, name: "appointment_confirmation_queue",
      partialFilterExpression: { "confirmationEmail.status": "pending" } },
  ]).then(() => undefined).catch((error: unknown) => {
    databases.delete(db.databaseName);
    throw error;
  });
  databases.set(db.databaseName, create);
  return create;
}

function appointmentView(booking: AppointmentDocument, now: number, details = false) {
  const { contact, bookingId, date, startAt, endAt, durationMinutes, timezone, createdAt } = booking;
  const clock = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
  return {
    id: bookingId,
    reference: bookingId,
    customerName: contact.name,
    service: contact.service,
    serviceLabel: contact.projectTitle ?? contact.categoryLabel ?? inquiryServices[contact.service]?.[0] ?? contact.service,
    date,
    localToday: appointmentLocalDate(timezone, now),
    startAt: startAt.toISOString(),
    endAt: endAt.toISOString(),
    startTime: clock.format(startAt),
    endTime: clock.format(endAt),
    durationMinutes,
    timezone,
    createdAt: createdAt.toISOString(),
    status: appointmentStatus(booking, now),
    ...(details ? {
      email: contact.email,
      phone: contact.phone,
      business: contact.business || null,
      budget: contact.budget || null,
      description: contact.description,
      confirmationEmail: appointmentConfirmationEmailView(booking, new Date(now)),
      allowedStatuses: appointmentStatusActions(booking, now),
      statusHistory: (booking.statusHistory ?? []).map(({ from, to, changedAt }) => ({
        from, to, changedAt: changedAt.toISOString(),
      })),
    } : {}),
  };
}

function literalRegex(value: string) {
  return new RegExp(value.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&"), "i");
}

function listFilter(query: AppointmentListQuery, today: string, now: Date, legacyProjects: string[]): Filter<AppointmentDocument> {
  const clauses: Filter<AppointmentDocument>[] = [];
  if (query.quick === "today") clauses.push({ date: today });
  else if (query.quick === "active") clauses.push(appointmentStatusFilter(activeStatuses, now));
  else if (query.quick !== "all") clauses.push(appointmentStatusFilter([query.quick], now));
  if (query.status.length) clauses.push(appointmentStatusFilter(query.status, now));
  if (query.service?.startsWith("custom-")) clauses.push({ $or: [
    { "contact.categoryId": query.service },
    { "contact.categoryId": { $exists: false }, "contact.projectId": { $in: legacyProjects } },
  ] });
  else if (query.service) clauses.push({ "contact.service": query.service });
  const range = appointmentDateRange(query, today);
  if (range) clauses.push({ date: { $gte: range[0], $lte: range[1] } });
  if (query.search) {
    const expression = literalRegex(query.search);
    const services = Object.entries(inquiryServices)
      .filter(([, labels]) => labels.some((label) => expression.test(label)))
      .map(([id]) => id);
    const phone = /^\+?[\d().\s-]+$/.test(query.search) ? query.search.replace(/\D/g, "") : "";
    clauses.push({
      $or: [
        { "contact.name": expression },
        { "contact.email": expression },
        { "contact.phone": phone ? literalRegex(phone) : expression },
        { "contact.business": expression },
        { "contact.service": expression },
        { "contact.projectTitle": expression },
        { bookingId: expression },
        ...(services.length ? [{ "contact.service": { $in: services } }] : []),
      ],
    });
  }
  return clauses.length === 0 ? {} : clauses.length === 1 ? clauses[0] : { $and: clauses };
}

const sortBy: Record<AppointmentListQuery["sort"], Sort> = {
  nearest: { startAt: 1, _id: 1 },
  newest: { startAt: -1, _id: -1 },
  oldest: { startAt: 1, _id: 1 },
  booked: { createdAt: -1, _id: -1 },
  name_asc: { "contact.name": 1, _id: 1 },
  name_desc: { "contact.name": -1, _id: -1 },
};

function readPage(bookings: Collection<AppointmentDocument>, filter: Filter<AppointmentDocument>, query: AppointmentListQuery, now: Date) {
  const skip = (query.page - 1) * query.limit;
  const activeOnly = ["active", "upcoming", "in_progress", "pending"].includes(query.quick);
  if (query.sort === "nearest" && !activeOnly) {
    // Give active appointments priority over history while keeping time and pagination deterministic.
    const active = { $or: [
      { $and: [{ $eq: ["$status", "confirmed"] }, { $gt: ["$endAt", now] }] },
      { $and: [{ $eq: ["$status", "pending"] }, { $gt: ["$startAt", now] }] },
    ] };
    return bookings.aggregate<AppointmentDocument>([
      { $match: filter },
      { $set: {
        activeRank: { $cond: [active, 0, 1] },
        startRank: { $cond: [active, { $toLong: "$startAt" }, { $multiply: [-1, { $toLong: "$startAt" }] }] },
      } },
      { $sort: { activeRank: 1, startRank: 1, _id: 1 } },
      { $skip: skip },
      { $limit: query.limit },
    ], { allowDiskUse: true }).toArray();
  }
  const names = query.sort === "name_asc" || query.sort === "name_desc";
  return bookings.find(filter, {
    skip, limit: query.limit, sort: sortBy[query.sort], ...(names ? { collation: nameCollation } : {}),
  }).toArray();
}

async function statistics(bookings: Collection<AppointmentDocument>, now: Date) {
  type Statistic = typeof statisticStatuses[number] | "total";
  const facet = await bookings.aggregate<Record<Statistic, { count: number }[]>>([
    { $project: { status: 1, startAt: 1, endAt: 1 } },
    { $facet: {
      total: [{ $count: "count" }],
      ...Object.fromEntries(statisticStatuses.map((status) => [status, [
        { $match: appointmentStatusFilter([status], now) }, { $count: "count" },
      ]])),
    } },
  ]).next();
  return {
    total: facet?.total[0]?.count ?? 0,
    pending: facet?.pending[0]?.count ?? 0,
    upcoming: facet?.upcoming[0]?.count ?? 0,
    completed: facet?.completed[0]?.count ?? 0,
    missed: facet?.missed[0]?.count ?? 0,
    cancelled: facet?.cancelled[0]?.count ?? 0,
  };
}

export async function listAdminAppointments(db: Db, query: AppointmentListQuery, now = Date.now()) {
  const bookings = appointmentCollection(db);
  const [settings] = await Promise.all([readAppointmentSettings(db), appointmentIndexes(db, bookings)]);
  const today = appointmentLocalDate(settings.timezone, now);
  const instant = new Date(now);
  const [categories, legacyProjects, historical] = await Promise.all([
    db.collection<{ _id: string; en: string }>("portfolio_categories").find().sort({ en: 1 }).toArray(),
    query.service?.startsWith("custom-")
      ? db.collection("portfolio_projects").find({ categoryId: query.service }, { projection: { _id: 1 } }).toArray()
      : [],
    bookings.aggregate<{ _id: string; label: string }>([
      { $match: { "contact.categoryId": /^custom-/, "contact.categoryLabel": { $type: "string" } } },
      { $group: { _id: "$contact.categoryId", label: { $first: "$contact.categoryLabel" } } },
    ]).toArray(),
  ]);
  const services = new Map<string, string>(appointmentServices.map(({ id, label }) => [id, label]));
  for (const { _id, label } of historical) services.set(_id, label);
  for (const { _id, en } of categories) services.set(_id, en);
  const filter = listFilter(query, today, instant, legacyProjects.map(({ _id }) => String(_id)));
  const [page, total, stats] = await Promise.all([
    readPage(bookings, filter, query, instant),
    query.counts ? bookings.countDocuments(filter) : undefined,
    query.counts ? statistics(bookings, instant) : undefined,
  ]);
  return { items: page.map((appointment) => appointmentView(appointment, now)), total, stats,
    services: [...services].map(([id, label]) => ({ id, label })), timezone: settings.timezone, today };
}

async function findAppointment(db: Db, id: string) {
  const missing = () => new PortfolioError(404, "The appointment was not found.");
  if (!bookingIdPattern.test(id)) throw missing();
  const bookings = appointmentCollection(db);
  await appointmentIndexes(db, bookings);
  const appointment = await bookings.findOne({ bookingId: id.toLowerCase() });
  if (!appointment) throw missing();
  return { appointment, bookings };
}

export async function readAdminAppointment(db: Db, id: string, now = Date.now()) {
  const { appointment } = await findAppointment(db, id);
  return appointmentView(appointment, now, true);
}

export async function updateAdminAppointmentStatus(db: Db, id: string, status: AppointmentStatusUpdate, requestedAt?: number) {
  const { appointment, bookings } = await findAppointment(db, id);
  const now = requestedAt ?? Date.now();
  if (appointment.status === status) return appointmentView(appointment, now, true);
  if (!appointmentStatusActions(appointment, now).includes(status)) {
    throw new PortfolioError(409, "This status change is unavailable for the current appointment.");
  }
  const changedAt = new Date(now);
  const updated = await bookings.findOneAndUpdate({
    _id: appointment._id,
    status: appointment.status,
    ...(appointment.status === "pending" ? { startAt: { $gt: changedAt } } : {}),
  }, {
    $set: {
      status,
      ...(status === "confirmed" ? { confirmationEmail: { status: "pending", attempts: 0, retryAt: changedAt } } : {}),
      ...(status === "cancelled" ? { cancellationEmail: { status: "pending", attempts: 0, retryAt: changedAt } } : {}),
    },
    $push: { statusHistory: { from: appointmentStatus(appointment, now), to: status, changedAt } },
  }, { returnDocument: "after" });
  if (updated) return appointmentView(updated, now, true);
  const latest = await bookings.findOne({ _id: appointment._id });
  if (latest?.status === status) return appointmentView(latest, now, true);
  throw new PortfolioError(409, "The appointment changed. Reload it before trying again.");
}
