import { createHash, randomUUID } from "node:crypto";
import { MongoServerError, type ClientSession, type Db, type Filter, type MongoClient } from "mongodb";
import {
  advanceDate,
  appointmentDates,
  appointmentLocalDate,
  blockOverlapsAppointment,
  createSlotFinder,
  defaultAppointmentSettings,
  maximumBufferMinutes,
  minuteMs,
  utcMidnight,
  type AppointmentReceipt,
  type AppointmentSettings,
  type AppointmentSlot,
  type BlockedDate,
  type ReservedAppointment,
} from "./appointment-schedule";
import type { AppointmentStatusHistoryEntry, StoredAppointmentStatus } from "./appointment-lifecycle";
import type { AppointmentConfirmationEmail } from "./appointment-confirmation-email";
import { resolveInquiryProject } from "./booking-projects-server";
import type { Inquiry } from "./inquiry";
import { getDatabase } from "./mongodb";

const settingsId = "appointments";
const dayMs = 24 * 60 * minuteMs;
const reservedStatuses = ["confirmed", "pending"] as const;
const occupiedStatuses = [...reservedStatuses, "completed", "missed"] as const;

type SettingsDocument = { _id: typeof settingsId; bookingSequence: number; settings: AppointmentSettings };
export type AppointmentDocument = {
  _id: string;
  bookingId: string;
  requestHash: string;
  status: StoredAppointmentStatus;
  statusHistory?: AppointmentStatusHistoryEntry[];
  contact: Inquiry;
  date: string;
  startAt: Date;
  endAt: Date;
  durationMinutes: number;
  timezone: string;
  bufferMinutes: number;
  createdAt: Date;
  notifiedAt?: Date;
  notificationClaim?: { id: string; until: Date };
  confirmationEmail?: AppointmentConfirmationEmail;
  cancellationEmail?: AppointmentConfirmationEmail;
  meetingMethod?: string;
  meetingUrl?: string;
};

type AppointmentErrorCode = "slot_unavailable" | "slot_taken" | "idempotency_conflict" | "blocked_appointments" | "settings_changed";

export class AppointmentError extends Error {
  readonly code: AppointmentErrorCode;
  readonly conflictCount?: number;

  constructor(code: AppointmentErrorCode, message: string, conflictCount?: number) {
    super(message);
    this.code = code;
    this.conflictCount = conflictCount;
  }
}

const initialized = new WeakMap<MongoClient, Map<string, Promise<void>>>();

function storage(db: Db) {
  return {
    settings: db.collection<SettingsDocument>("appointment_settings"),
    bookings: db.collection<AppointmentDocument>("appointments"),
  };
}

async function ready(db: Db) {
  let databases = initialized.get(db.client);
  if (!databases) {
    databases = new Map();
    initialized.set(db.client, databases);
  }
  const existing = databases.get(db.databaseName);
  if (existing) return existing;

  const bookings = db.collection<AppointmentDocument>("appointments", { writeConcern: { w: "majority" } });
  const settings = db.collection<SettingsDocument>("appointment_settings", { writeConcern: { w: "majority" } });
  const initialize = async () => {
    await bookings.createIndex({ status: 1, endAt: 1, startAt: 1 }, {
      name: "reserved_appointment_window",
    });
    try {
      await settings.updateOne({ _id: settingsId }, {
        $setOnInsert: { settings: defaultAppointmentSettings, bookingSequence: 0 },
      }, { upsert: true });
    } catch (error) {
      if (!(error instanceof MongoServerError) || error.code !== 11000) throw error;
    }
  };

  const pending = initialize().catch((error: unknown) => {
    databases.delete(db.databaseName);
    throw error;
  });
  databases.set(db.databaseName, pending);
  return pending;
}

async function withScheduleLock<T>(db: Db, action: (settings: AppointmentSettings, session: ClientSession) => Promise<T>) {
  await ready(db);
  const { settings } = storage(db);
  return db.client.withSession((session) => session.withTransaction(async () => {
    // Booking and settings writers take an actual write lock on the same document before reading availability.
    // A competing transaction retries on the updated snapshot, including newly committed appointments.
    const current = await settings.findOneAndUpdate({ _id: settingsId }, { $inc: { bookingSequence: 1 } }, {
      session,
      returnDocument: "after",
    });
    if (!current) throw new Error("The appointment settings document is missing.");
    return action(current.settings, session);
  }, {
    readPreference: "primary",
    readConcern: { level: "snapshot" },
    writeConcern: { w: "majority" },
    timeoutMS: 12_000,
  }));
}

export async function readAppointmentSettings(db?: Db) {
  const { settings } = storage(db ?? await getDatabase());
  const current = await settings.findOne({ _id: settingsId }, { readPreference: "primary" });
  return current?.settings ?? defaultAppointmentSettings;
}

function reservationWindow(from: number, until: number, padding = 0): Filter<AppointmentDocument> {
  return {
    startAt: { $lt: new Date(until + padding) },
    endAt: { $gt: new Date(from - padding) },
  };
}

async function readReservations(db: Db, start: string, last: string, session?: ClientSession) {
  const { bookings } = storage(db);
  return bookings.find<ReservedAppointment>({
    status: { $in: occupiedStatuses },
    // Only cancellation releases occupied time. Keep existing buffers after completing or marking a live appointment missed.
    // The surrounding UTC days cover local timezone offsets. The extra padding covers buffer at either edge.
    ...reservationWindow(utcMidnight(start) - dayMs, utcMidnight(last) + 2 * dayMs, maximumBufferMinutes * minuteMs),
  }, {
    session,
    projection: { _id: 0, startAt: 1, endAt: 1, bufferMinutes: 1 },
    readPreference: "primary",
  }).toArray();
}

function sameBlock(previous: BlockedDate | undefined, next: BlockedDate) {
  return previous?.startDate === next.startDate && previous.endDate === next.endDate &&
    previous.startTime === next.startTime && previous.endTime === next.endTime;
}

async function countBlockingConflicts(db: Db, current: AppointmentSettings, next: AppointmentSettings, session: ClientSession) {
  const previous = new Map(current.blockedDates.map((block) => [block.id, block]));
  const changed = next.blockedDates.filter((block) => current.timezone !== next.timezone || !sameBlock(previous.get(block.id), block));
  if (!changed.length) return 0;

  const { bookings } = storage(db);
  const reservations = bookings.find<ReservedAppointment>({
    status: { $in: reservedStatuses },
    $or: changed.map((block) => reservationWindow(utcMidnight(block.startDate) - dayMs, utcMidnight(block.endDate) + 2 * dayMs)),
  }, {
    session,
    projection: { _id: 0, startAt: 1, endAt: 1 },
  });
  let conflictCount = 0;
  for await (const booking of reservations) {
    if (changed.some((block) => blockOverlapsAppointment(block, booking, next.timezone))) conflictCount += 1;
  }
  return conflictCount;
}

export async function saveAppointmentSettings(next: AppointmentSettings, acknowledgeConflicts: boolean, db?: Db) {
  const database = db ?? await getDatabase();
  return withScheduleLock(database, async (current, session) => {
    if (current.revision !== next.revision) {
      throw new AppointmentError("settings_changed", "Appointment settings changed. Reload them before saving again.");
    }
    if (!acknowledgeConflicts) {
      const conflicts = await countBlockingConflicts(database, current, next, session);
      if (conflicts) {
        throw new AppointmentError("blocked_appointments", "This block overlaps existing appointments. Those bookings will remain scheduled.", conflicts);
      }
    }

    const settings = { ...next, revision: current.revision + 1 };
    await storage(database).settings.updateOne({ _id: settingsId }, { $set: { settings } }, { session });
    return settings;
  });
}

export async function appointmentAvailability(query: { month?: string; date?: string }, db?: Db, now = Date.now()) {
  const database = db ?? await getDatabase();
  const settings = await readAppointmentSettings(database);
  const { today, lastDate } = appointmentDates(settings, now);
  const month = query.date?.slice(0, 7) ?? query.month ?? today.slice(0, 7);
  const availableDates: string[] = [];
  let slots: AppointmentSlot[] = [];

  if (settings.enabled) {
    const first = today.startsWith(month) ? today : `${month}-01`;
    const rangeIsBookable = month >= today.slice(0, 7) && month <= lastDate.slice(0, 7);
    if (rangeIsBookable) {
      const endOfMonth = advanceDate(`${month}-28`, 4).slice(0, 7) + "-01";
      const last = lastDate.startsWith(month) ? lastDate : advanceDate(endOfMonth, -1);
      const reservations = await readReservations(database, first, last);
      const findSlots = createSlotFinder(settings, reservations, now);
      for (let date = first; date <= last; date = advanceDate(date, 1)) {
        const forDate = findSlots(date, date !== query.date);
        if (forDate.length) availableDates.push(date);
        if (date === query.date) slots = forDate;
      }
    }
  }

  return { enabled: settings.enabled, timezone: settings.timezone, durationMinutes: settings.durationMinutes, today, lastDate, month, availableDates, slots };
}

function receipt(booking: AppointmentDocument): AppointmentReceipt {
  return {
    id: booking.bookingId,
    date: booking.date,
    startAt: booking.startAt.toISOString(),
    endAt: booking.endAt.toISOString(),
    durationMinutes: booking.durationMinutes,
    timezone: booking.timezone,
    status: booking.status,
  };
}

type BookingResult = { storageId: string; appointment: AppointmentReceipt; inquiry: Inquiry; created: boolean };

export async function bookAppointment(inquiry: Inquiry, slot: AppointmentSlot, idempotencyKey: string, db?: Db) {
  const database = db ?? await getDatabase();
  const { bookings } = storage(database);
  const _id = createHash("sha256").update(idempotencyKey).digest("hex");
  // A portfolio choice is identified by its ID, even if its service category changes before a retry.
  const requestInquiry = inquiry.projectId ? { ...inquiry, service: "other" } : inquiry;
  const requestHash = createHash("sha256").update(JSON.stringify({ inquiry: requestInquiry, slot })).digest("hex");
  const bookingId = randomUUID();
  const startAt = new Date(slot.startAt);
  const endAt = new Date(slot.endAt);

  return withScheduleLock(database, async (settings, session): Promise<BookingResult> => {
    const previous = await bookings.findOne({ _id }, { session });
    if (previous) {
      if (previous.requestHash !== requestHash) throw new AppointmentError("idempotency_conflict", "This submission ID was used with different booking details.");
      return { storageId: _id, appointment: receipt(previous), inquiry: previous.contact, created: false };
    }

    const contact = await resolveInquiryProject(inquiry, database, session);

    const date = appointmentLocalDate(settings.timezone, startAt.getTime());
    const now = Date.now();
    const { today, lastDate } = appointmentDates(settings, now);
    const unavailable = () => new AppointmentError("slot_unavailable", "This time slot is no longer available. Please select another slot.");
    if (!settings.enabled || date < today || date > lastDate) throw unavailable();
    const reservations = await readReservations(database, date, date, session);
    const available = createSlotFinder(settings, reservations, now)(date);
    const matches = (candidate: AppointmentSlot) => candidate.startAt === slot.startAt && candidate.endAt === slot.endAt;
    if (!available.some(matches)) {
      if (createSlotFinder(settings, [], now)(date).some(matches)) {
        throw new AppointmentError("slot_taken", "This time slot has just been booked by another customer. Please select another available slot.");
      }
      throw unavailable();
    }

    const booking: AppointmentDocument = {
      _id,
      bookingId,
      requestHash,
      status: "pending",
      contact: { ...contact, consultationDate: date },
      date,
      startAt,
      endAt,
      durationMinutes: settings.durationMinutes,
      timezone: settings.timezone,
      bufferMinutes: settings.bufferMinutes,
      createdAt: new Date(now),
    };
    await bookings.insertOne(booking, { session });
    return { storageId: _id, appointment: receipt(booking), inquiry: booking.contact, created: true };
  });
}

export async function deliverAppointmentNotice(booking: BookingResult, deliver: () => Promise<boolean>) {
  const { bookings } = storage(await getDatabase());
  const now = new Date();
  const id = randomUUID();
  const claim = await bookings.updateOne({
    _id: booking.storageId,
    notifiedAt: { $exists: false },
    $or: [{ notificationClaim: { $exists: false } }, { "notificationClaim.until": { $lte: now } }],
  }, { $set: { notificationClaim: { id, until: new Date(now.getTime() + minuteMs) } } });
  if (!claim.matchedCount) return;

  let delivered = false;
  try {
    delivered = await deliver();
  } finally {
    await bookings.updateOne({ _id: booking.storageId, "notificationClaim.id": id }, {
      $unset: { notificationClaim: "" },
      ...(delivered ? { $set: { notifiedAt: new Date() } } : {}),
    });
  }
}
