import { createHash, randomUUID } from "node:crypto";
import { MongoServerError, type Db, type MongoClient } from "mongodb";
import { authCollections, credentialIsActive, getAdminAccount, type AdminSession } from "./admin-auth";
import { appointmentStatus, appointmentStatusFilter, type StoredAppointmentStatus } from "./appointment-lifecycle";
import { firebaseDeliveryClient, NotificationDeliveryError } from "./appointment-notification-fcm";
import {
  appointmentBookedPlan, defaultPreferences, maximumMinutes, minuteMs, notificationPayload, scheduledAppointmentPlans, reminderPreference,
  type NotificationPlan, type NoticeAppointment, type Preferences,
} from "./appointment-notification-plan";
import { PortfolioError } from "./http-response";
import { getDatabase } from "./mongodb";

type Job = NotificationPlan & {
  state: "pending" | "sent" | "cancelled" | "failed" | "expired" | "skipped";
  retryAt: Date;
  purgeAt: Date;
  plannedAt?: Date;
};
type Booking = NoticeAppointment & { status: StoredAppointmentStatus; endAt: Date };
type Device = { _id: string; accountId: string; sessionId: string; token: string; audience: string; expiresAt: Date; registeredAt?: Date };
type Delivery = { _id: string; jobId: string; status: "sending" | "sent" | "failed" | "retry"; attempts: number; purgeAt: Date; reason?: string; retryAt?: Date };
type Lease = { _id: "dispatch"; owner: string; expiresAt: Date };
type PlanningCursor = Pick<Booking, "bookingId" | "startAt">;
type StoredPreferences = Preferences & { _id: string; plannedRevision?: number; planningAfter?: PlanningCursor };
type MessageSender = Awaited<ReturnType<typeof firebaseDeliveryClient>>;

const retainedMs = 7 * 24 * 60 * minuteMs;
const leaseMs = minuteMs;
const maximumAttempts = 5;
const planningBatchSize = 45;
const workerBudgetMs = 24_000;

const ready = new WeakMap<MongoClient, Map<string, Promise<unknown>>>();
const durability = { readPreference: "primary", writeConcern: { w: "majority" } } as const;

function collections(db: Db) {
  return {
    prefs: db.collection<StoredPreferences>("admin_notification_preferences", durability),
    devices: db.collection<Device>("admin_notification_devices", durability),
    jobs: db.collection<Job>("notification_jobs", durability),
    deliveries: db.collection<Delivery>("notification_delivery_logs", durability),
    leases: db.collection<Lease>("notification_worker_leases", durability),
    bookings: db.collection<Booking>("appointments", durability),
  };
}

async function indexed(db: Db) {
  const records = collections(db);
  let databases = ready.get(db.client);
  if (!databases) {
    databases = new Map();
    ready.set(db.client, databases);
  }
  let pending = databases.get(db.databaseName);
  if (!pending) {
    pending = Promise.all([
      records.jobs.createIndex({ state: 1, retryAt: 1 }),
      records.jobs.createIndex({ kind: 1, state: 1, expiresAt: 1 }),
      records.jobs.createIndex({ bookingId: 1, expiresAt: 1 }),
      records.jobs.createIndex({ purgeAt: 1 }, { expireAfterSeconds: 0 }),
      records.deliveries.createIndex({ jobId: 1, status: 1 }),
      records.deliveries.createIndex({ purgeAt: 1 }, { expireAfterSeconds: 0 }),
      records.devices.createIndex({ accountId: 1, sessionId: 1 }),
      records.devices.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      records.bookings.createIndex({ status: 1, startAt: 1, bookingId: 1 }, { name: "notification_appointment_planning" }),
    ]).catch((error: unknown) => {
      databases.delete(db.databaseName);
      throw error;
    });
    databases.set(db.databaseName, pending);
  }
  await pending;
  return records;
}

function duplicate(error: unknown) {
  return error instanceof MongoServerError && error.code === 11000;
}

function visiblePreferences(prefs: Preferences) {
  const reminder = reminderPreference(prefs);
  return {
    revision: prefs.revision,
    reminderEnabled: reminder.enabled,
    reminderMinutes: reminder.minutes,
    reminderSeconds: prefs.reminderSeconds ?? [reminder.minutes * 60],
    startEnabled: prefs.startEnabled !== false,
    // Keep already-installed clients functional through the single advance-alert controls.
    countdownEnabled: false,
    countdownMinutes: Math.min(reminder.minutes, 24 * 60),
    advanceEnabled: reminder.enabled,
    advanceMinutes: reminder.minutes,
  };
}

export async function getNotificationPreferences(session: AdminSession) {
  const record = await collections(session.db).prefs.findOne({ _id: session.account._id });
  return visiblePreferences(record ?? defaultPreferences);
}

function preferenceInput(input: Record<string, unknown>) {
  const { revision } = input;
  const { enabled, minutes } = "reminderEnabled" in input || "reminderMinutes" in input
    ? { enabled: input.reminderEnabled, minutes: input.reminderMinutes }
    : legacyPreferenceInput(input);
  if (typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 0 ||
      typeof enabled !== "boolean" || !validReminderMinutes(minutes)) {
    throw new PortfolioError(422, "Enter a valid reminder duration and preference revision.");
  }
  const seconds = input.reminderSeconds;
  const startEnabled = input.startEnabled;
  if (startEnabled !== undefined && typeof startEnabled !== "boolean") {
    throw new PortfolioError(422, "Choose whether to receive an appointment start alert.");
  }
  if (seconds === undefined) return { revision, enabled, minutes, startEnabled };
  if (!Array.isArray(seconds) || seconds.length < 1 || seconds.length > 12 ||
      !seconds.every((value) => Number.isSafeInteger(value) && value >= 1 && value <= maximumMinutes * 60)) {
    throw new PortfolioError(422, "Set 1 to 12 reminder times between one second and seven days.");
  }
  const reminderSeconds = [...seconds].sort((a, b) => a - b) as number[];
  if (reminderSeconds.some((value, index) => index > 0 && value - reminderSeconds[index - 1] < 600)) {
    throw new PortfolioError(422, "Keep at least 10 minutes between reminder times.");
  }
  return { revision, enabled, minutes: Math.ceil(reminderSeconds[0] / 60), reminderSeconds, startEnabled };
}

function validReminderMinutes(minutes: unknown, maximum = maximumMinutes): minutes is number {
  return typeof minutes === "number" && Number.isInteger(minutes) && minutes >= 1 && minutes <= maximum;
}

function legacyPreferenceInput(input: Record<string, unknown>) {
  const { countdownEnabled, countdownMinutes, advanceEnabled, advanceMinutes } = input;
  if (typeof countdownEnabled !== "boolean" || typeof advanceEnabled !== "boolean" ||
      !validReminderMinutes(countdownMinutes, 24 * 60) || !validReminderMinutes(advanceMinutes)) {
    throw new PortfolioError(422, "Enter a valid reminder duration and preference revision.");
  }
  return {
    enabled: advanceEnabled || countdownEnabled,
    minutes: countdownEnabled && !advanceEnabled ? countdownMinutes : advanceMinutes,
  };
}

export async function saveNotificationPreferences(session: AdminSession, input: Record<string, unknown>) {
  const next = preferenceInput(input);
  const records = await indexed(session.db);
  const _id = session.account._id;
  const stored = await records.prefs.findOne({ _id });
  const previous = stored ?? defaultPreferences;
  const conflict = () => new PortfolioError(409, "Notification preferences changed. Reload them before saving.");
  if (previous.revision !== next.revision) throw conflict();
  const before = reminderPreference(previous);
  const reminderSeconds = next.reminderSeconds ?? (before.minutes === next.minutes ? previous.reminderSeconds : undefined);
  const startEnabled = next.startEnabled ?? previous.startEnabled;
  if (before.enabled === next.enabled && before.minutes === next.minutes &&
      JSON.stringify(previous.reminderSeconds) === JSON.stringify(reminderSeconds) &&
      previous.startEnabled === startEnabled) return visiblePreferences(previous);

  const revision = previous.revision + 1;
  const reminder = { enabled: next.enabled, minutes: next.minutes, changedAt: new Date() };
  const updated = { _id, revision, reminder, ...(reminderSeconds ? { reminderSeconds } : {}), ...(startEnabled === undefined ? {} : { startEnabled }) };
  try {
    const result = await records.prefs.replaceOne({ _id, revision: previous.revision }, updated, { upsert: !stored });
    if (stored && !result.matchedCount) throw conflict();
  } catch (error) {
    if (duplicate(error)) throw conflict();
    throw error;
  }
  return visiblePreferences(updated);
}

function eligible(booking: Booking | null, now: Date): booking is Booking {
  return !!booking && appointmentStatus(booking, +now) === "upcoming";
}

function canSendScheduled(booking: Booking | null, plan: NotificationPlan, now: Date): booking is Booking {
  return plan.kind === "start"
    ? !!booking && booking.status === "confirmed" && booking.endAt > now && +booking.startAt === +plan.startAt
    : eligible(booking, now);
}

export async function readDeviceSchedule(session: AdminSession) {
  const now = new Date();
  const { bookings, prefs } = collections(session.db);
  const [upcoming, saved] = await Promise.all([
    bookings.find({ status: "confirmed", startAt: { $gt: now, $lte: new Date(+now + 30 * 24 * 60 * minuteMs) } })
      .sort({ startAt: 1 }).limit(64).toArray(),
    prefs.findOne({ _id: session.account._id }),
  ]);
  return upcoming.flatMap((booking) => scheduledAppointmentPlans(booking, saved ?? defaultPreferences))
    .filter((plan) => plan.dueAt > now && plan.dueAt < session.expiresAt)
    .sort((a, b) => +a.dueAt - +b.dueAt)
    .slice(0, 256)
    .map((plan) => ({ ...notificationPayload(plan), dueAt: String(+plan.dueAt) }));
}

async function persistPlan(records: ReturnType<typeof collections>, plan: NotificationPlan) {
  try {
    await records.jobs.updateOne({ _id: plan._id }, {
      $setOnInsert: {
        ...plan,
        state: "pending",
        retryAt: plan.dueAt,
        plannedAt: new Date(),
        purgeAt: new Date(+plan.expiresAt + retainedMs),
      },
    }, { upsert: true });
  } catch (error) {
    if (!duplicate(error)) throw error;
  }
}

async function cancelObsolete(records: ReturnType<typeof collections>, bookingId: string, plans: NotificationPlan[], prefs: Preferences, now: Date) {
  const pending = records.jobs.find({
    bookingId,
    kind: { $in: ["reminder", "start", "countdown"] },
    state: { $in: ["pending", "sent", "failed", "expired", "skipped"] },
    _id: { $nin: plans.map((plan) => plan._id) },
    startAt: { $gt: now },
    $and: [
      { $or: [
        { preferenceGeneration: { $lte: prefs.revision } },
        { preferenceGeneration: { $exists: false } },
      ] },
      { $or: [{ plannedAt: { $lte: now } }, { plannedAt: { $exists: false } }] },
    ],
  });
  for await (const job of pending) {
    const { _id, startAt, timezone } = job;
    await persistPlan(records, { _id: `cancel:${_id}`, bookingId, startAt, timezone, expiresAt: startAt, cancelsId: _id, kind: "cancel", dueAt: now });
    await records.jobs.updateOne({ _id: job._id, state: job.state }, { $set: { state: "cancelled" } });
  }
}

async function reconcile(records: ReturnType<typeof collections>, bookingId: string, booking: Booking | null, prefs: Preferences, now: Date, onlyInsert = false) {
  const desired = booking ? scheduledAppointmentPlans(booking, prefs).filter((plan) => canSendScheduled(booking, plan, now)) : [];
  for (const plan of desired) {
    if (+plan.expiresAt > +now) await persistPlan(records, plan);
  }
  // A booking callback can add a current plan without invalidating a concurrent preference revision.
  if (!onlyInsert || !desired.length) await cancelObsolete(records, bookingId, desired, prefs, now);
}

export async function reconcileAppointmentNotifications(bookingId: string, database?: Db) {
  const db = database ?? await getDatabase();
  const records = await indexed(db);
  const account = await getAdminAccount(db);
  const now = new Date();
  const [booking, prefs] = await Promise.all([
    records.bookings.findOne({ bookingId }),
    records.prefs.findOne({ _id: account._id }),
  ]);
  await reconcile(records, bookingId, booking, prefs ?? defaultPreferences, now, eligible(booking, now));
  if (booking?.status === "cancelled") {
    const plan: NotificationPlan = {
      _id: bookingId + ":cancel_appointment:" + +booking.startAt,
      bookingId, kind: "cancel_appointment", startAt: booking.startAt, timezone: booking.timezone,
      dueAt: now, expiresAt: new Date(Math.max(+now + 15 * minuteMs, +booking.startAt + 5 * minuteMs)),
    };
    await persistPlan(records, plan);
    const job = await records.jobs.findOne({ _id: plan._id, state: "pending", retryAt: { $lte: now } });
    if (!job) return;
    const devices = await activeDevices(db, records, account, now);
    if (devices.length) await sendJob(db, records, job, devices, firebaseDeliveryClient, +now + 15_000);
  }
}

export async function notifyAdminOfAppointmentBooking(
  bookingId: string,
  database?: Db,
  senderFactory = firebaseDeliveryClient,
  started = Date.now(),
) {
  const db = database ?? await getDatabase();
  const records = await indexed(db);
  const account = await getAdminAccount(db);
  const booking = await records.bookings.findOne({ bookingId });
  if (!booking || +booking.startAt <= started) return { queued: false, processed: 0 };

  const plan = appointmentBookedPlan({
    bookingId: booking.bookingId,
    startAt: booking.startAt,
    timezone: booking.timezone,
    createdAt: booking.createdAt,
  });
  if (+plan.expiresAt <= started) return { queued: false, processed: 0 };
  await persistPlan(records, plan);

  const job = await records.jobs.findOne({ _id: plan._id, state: "pending", expiresAt: { $gt: new Date(started) } });
  if (!job) return { queued: true, processed: 0 };
  const devices = await activeDevices(db, records, account, new Date(started));
  if (!devices.length) return { queued: true, processed: 0 };

  let pendingSender: Promise<MessageSender> | undefined;
  const sender = () => pendingSender ??= senderFactory();
  await sendJob(db, records, job, devices, sender, started + workerBudgetMs);
  return { queued: true, processed: 1 };
}

function deviceIdentity(input: Record<string, unknown>) {
  const { deviceId, audience } = input;
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  if (typeof deviceId !== "string" || !uuid.test(deviceId) || typeof audience !== "string" || !uuid.test(audience)) {
    throw new PortfolioError(422, "The notification device identity is invalid.");
  }
  return { _id: deviceId, audience };
}

export async function attachNotificationDevice(session: AdminSession, input: Record<string, unknown>) {
  const { _id, audience } = deviceIdentity(input);
  const token = input.token;
  if (typeof token !== "string" || !/^[\w:.-]{20,512}$/.test(token)) {
    throw new PortfolioError(422, "The notification device token is invalid.");
  }
  const records = await indexed(session.db);
  await records.devices.replaceOne({ _id }, {
    audience, token,
    accountId: session.account._id, sessionId: session._id,
    expiresAt: session.expiresAt, registeredAt: new Date(),
  }, { upsert: true });

  return { activeCountdowns: [] };
}

export async function detachNotificationDevice(session: AdminSession, input: Record<string, unknown>) {
  const identity = deviceIdentity(input);
  await collections(session.db).devices.deleteOne({ ...identity, accountId: session.account._id, sessionId: session._id });
}

async function activeDevices(db: Db, records: ReturnType<typeof collections>, account: AdminSession["account"], now: Date) {
  const { sessions, biometrics } = await authCollections(db);
  const devices = await records.devices.find({ accountId: account._id, expiresAt: { $gt: now } })
    .sort({ registeredAt: -1 }).toArray();
  if (!devices.length) return [];
  const current = await sessions.find({ _id: { $in: devices.map((device) => device.sessionId) }, expiresAt: { $gt: now } }).toArray();
  const keyIds = current.flatMap((session) => session.biometricId ? [session.biometricId] : []);
  const activeKeys = keyIds.length ? await biometrics.find({ _id: { $in: keyIds }, expiresAt: { $gt: now } }).toArray() : [];
  const authorizedKeys = new Set(activeKeys.filter((key) => credentialIsActive(key, account)).map((key) => key._id));
  const authorized = new Set(current.filter((session) => credentialIsActive(session, account) &&
    (!session.biometricId || authorizedKeys.has(session.biometricId))).map((session) => session._id));
  const invalid = devices.filter((device) => !authorized.has(device.sessionId));
  if (invalid.length) await records.devices.bulkWrite(invalid.map(({ _id, sessionId }) => ({ deleteOne: { filter: { _id, sessionId } } })));
  const seen = new Set<string>();
  return devices.filter((device) => {
    if (!authorized.has(device.sessionId) || seen.has(device.token)) return false;
    seen.add(device.token);
    return true;
  });
}

function deliveryId(identity: string, deviceId: string) {
  return createHash("sha256").update(`${identity}:${deviceId}`).digest("hex");
}

async function claimDelivery(records: ReturnType<typeof collections>, previous: Delivery | null, delivery: Delivery) {
  const claim: Delivery = { ...delivery, status: "sending" };
  if (previous) {
    const result = await records.deliveries.replaceOne({ _id: delivery._id, status: "retry", attempts: previous.attempts }, claim);
    return result.matchedCount > 0;
  }
  try {
    await records.deliveries.insertOne(claim);
    return true;
  } catch (error) {
    if (duplicate(error)) return false;
    throw error;
  }
}

async function sendJob(db: Db, records: ReturnType<typeof collections>, job: Job, devices: Device[], sender: () => Promise<MessageSender>, deadline: number) {
  const { accounts, sessions, biometrics } = await authCollections(db);
  let identity = job._id;
  if (job.kind === "reminder") {
    const occurrence = `${job.bookingId}:reminder:${+job.startAt}`;
    identity = job.leadSeconds === undefined ? occurrence : `${occurrence}:${job.leadSeconds}`;
  } else if (job.kind === "start") identity = `${job.bookingId}:start:${+job.startAt}`;
  const legacyCountdowns = job.kind === "reminder" && job.leadSeconds === undefined ? await records.jobs.find({
    bookingId: job.bookingId, startAt: job.startAt, kind: "countdown",
  }).project<{ _id: string }>({ _id: 1 }).toArray() : [];
  let retryAt: Date | undefined;
  let failures = false;
  let hasDelivery = false;
  function setRetry(value: Date) {
    if (!retryAt || value < retryAt) retryAt = value;
  }
  for (const device of devices) {
    const now = new Date();
    if (+now + 5_500 > deadline || now >= job.expiresAt) return;
    const _id = deliveryId(identity, device._id);
    const previous = await records.deliveries.findOne({ _id });
    if (previous?.status === "sent") {
      hasDelivery = true;
      continue;
    }
    if (previous?.status === "failed" || previous?.status === "sending") {
      failures = true;
      continue;
    }
    if (previous?.retryAt && previous.retryAt > now) {
      setRetry(previous.retryAt);
      continue;
    }
    if (legacyCountdowns.length && await records.deliveries.findOne({
      _id: { $in: legacyCountdowns.map((legacy) => deliveryId(legacy._id, device._id)) }, status: "sent",
    })) {
      hasDelivery = true;
      continue;
    }
    const attempts = (previous?.attempts ?? 0) + 1;
    const delivery: Delivery = { _id, jobId: job._id, status: "sent", attempts, purgeAt: job.purgeAt };
    let claimed = false;
    try {
      const [current, session, account] = await Promise.all([
        records.devices.findOne({ _id: device._id, sessionId: device.sessionId, audience: device.audience, token: device.token }),
        sessions.findOne({ _id: device.sessionId, expiresAt: { $gt: now } }),
        accounts.findOne({ _id: "admin" }),
      ]);
      if (!current || !session || !account || !credentialIsActive(session, account)) continue;
      if (session.biometricId) {
        const key = await biometrics.findOne({ _id: session.biometricId, expiresAt: { $gt: now } });
        if (!key || !credentialIsActive(key, account)) continue;
      }
      const deliver = await sender();
      const queued = await records.jobs.findOne({ _id: job._id, state: "pending", expiresAt: { $gt: new Date() } });
      if (!queued || Date.now() + 5_500 > deadline) return;
      if (job.kind === "reminder" || job.kind === "start") {
        const [booking, latestPrefs] = await Promise.all([
          records.bookings.findOne({ bookingId: job.bookingId }), records.prefs.findOne({ _id: account._id }),
        ]);
        if (!canSendScheduled(booking, job, new Date()) || !scheduledAppointmentPlans(booking, latestPrefs ?? defaultPreferences).some((plan) => plan._id === job._id)) return;
      }
      if (Date.now() + 5_500 > deadline) return;
      claimed = await claimDelivery(records, previous, delivery);
      if (!claimed) return;
      await deliver(job, current.token, current.audience);
      hasDelivery = true;
    } catch (error) {
      const known = error instanceof NotificationDeliveryError ? error : undefined;
      if (known?.invalidToken) await records.devices.deleteOne({ _id: device._id, token: device.token });
      // An interrupted send has unknown acceptance. Retrying it can alert the device twice.
      delivery.reason = known?.reason ?? (claimed ? "delivery_acceptance_unknown" : "network_unavailable");
      delivery.status = (known?.retryable ?? !claimed) && attempts < maximumAttempts ? "retry" : "failed";
      if (delivery.status === "retry") {
        delivery.retryAt = new Date(Date.now() + Math.max(2 ** (attempts - 1) * minuteMs, known?.retryAfterMs ?? 0));
        setRetry(delivery.retryAt);
      }
      failures ||= delivery.status === "failed";
    }
    await records.deliveries.replaceOne(claimed ? { _id, status: "sending", attempts } : { _id }, delivery, { upsert: !claimed });
  }
  await records.jobs.updateOne({ _id: job._id, state: "pending" }, {
    $set: retryAt
      ? { retryAt }
      : { state: failures ? "failed" : hasDelivery ? "sent" : "skipped" },
  });
}

async function sweep(records: ReturnType<typeof collections>, prefs: Preferences, now: Date, deadline: number) {
  const reminder = reminderPreference(prefs);
  const lead = reminder.enabled ? Math.max(reminder.minutes, ...(prefs.reminderSeconds ?? []).map((seconds) => seconds / 60)) : 0;
  const startsBefore = new Date(+now + lead * minuteMs);
  const active = records.jobs.aggregate<{ _id: string }>([
    { $match: {
      $or: [
        { kind: "booking", state: "pending" },
        { kind: { $in: ["countdown", "reminder"] }, state: { $in: ["pending", "failed", "skipped"] } },
        { kind: { $in: ["countdown", "reminder"] }, state: "sent", startAt: { $gt: now } },
      ],
      dueAt: { $lte: now },
      expiresAt: { $gt: now },
    } },
    { $group: { _id: "$bookingId" } },
  ]);
  const covered = new Set<string>();
  // Process notifications that can already be visible before filling plans for new windows.
  for await (const { _id: bookingId } of active) {
    if (Date.now() > deadline) return;
    const booking = await records.bookings.findOne({ bookingId });
    await reconcile(records, bookingId, booking, prefs, now);
    covered.add(bookingId);
  }
  const upcoming = records.bookings.find({
    status: "confirmed", endAt: { $gt: now }, startAt: { $gt: new Date(+now - 5 * minuteMs), $lte: startsBefore },
  }).sort({ startAt: 1 });
  for await (const booking of upcoming) {
    if (Date.now() > deadline) return;
    if (!covered.has(booking.bookingId)) await reconcile(records, booking.bookingId, booking, prefs, now);
  }
}

async function planFutureAppointments(records: ReturnType<typeof collections>, accountId: string, deadline: number) {
  if (Date.now() >= deadline) return;
  const now = new Date();
  const prefs = await records.prefs.findOne({ _id: accountId });
  if (!prefs || prefs.plannedRevision === prefs.revision) return;
  const after = prefs.planningAfter;
  const upcoming = records.bookings.find({
    ...appointmentStatusFilter(["upcoming"], now),
    ...(after ? { $or: [
      { startAt: { $gt: after.startAt } },
      { startAt: after.startAt, bookingId: { $gt: after.bookingId } },
    ] } : {}),
  }).sort({ startAt: 1, bookingId: 1 }).limit(planningBatchSize);
  let cursor: PlanningCursor | undefined;
  let count = 0;
  let finished = true;
  for await (const booking of upcoming) {
    if (Date.now() >= deadline) {
      finished = false;
      break;
    }
    await reconcile(records, booking.bookingId, booking, prefs, now);
    cursor = { bookingId: booking.bookingId, startAt: booking.startAt };
    count++;
  }
  const current = { _id: accountId, revision: prefs.revision };
  if (finished && count < planningBatchSize) {
    await records.prefs.updateOne(current, { $set: { plannedRevision: prefs.revision }, $unset: { planningAfter: "" } });
  } else if (cursor) {
    await records.prefs.updateOne(current, { $set: { planningAfter: cursor } });
  }
}

export async function processNotificationQueue(db: Db, senderFactory = firebaseDeliveryClient, started = Date.now()) {
  const deadline = started + workerBudgetMs;
  const records = await indexed(db);
  const owner = randomUUID();
  const now = new Date(started);
  try {
    const lease = await records.leases.findOneAndUpdate({ _id: "dispatch", expiresAt: { $lte: now } }, {
      $set: { owner, expiresAt: new Date(started + leaseMs) },
    }, { returnDocument: "after", upsert: true });
    if (!lease || lease.owner !== owner) return { running: true, processed: 0 };
  } catch (error) {
    if (duplicate(error)) return { running: true, processed: 0 };
    throw error;
  }

  try {
    const account = await getAdminAccount(db);
    const prefs = await records.prefs.findOne({ _id: account._id }) ?? defaultPreferences;
    await records.jobs.updateMany({ state: "pending", expiresAt: { $lte: now } }, { $set: { state: "expired" } });
    await sweep(records, prefs, now, Math.min(Date.now() + 5_000, deadline - 9_000));
    const devices = await activeDevices(db, records, account, now);
    const queue = records.jobs.find({ state: "pending", retryAt: { $lte: now }, dueAt: { $lte: now }, expiresAt: { $gt: now } })
      .sort({ retryAt: 1 }).limit(30);
    let processed = 0;
    let pendingSender: Promise<MessageSender> | undefined;
    let deliveryUnavailable = false;
    const sender = () => pendingSender ??= senderFactory().catch((error: unknown) => {
      deliveryUnavailable = true;
      throw error;
    });
    for await (const job of queue) {
      if (Date.now() + 7_000 > deadline) break;
      if (job.kind === "booking") {
        const booking = await records.bookings.findOne({ bookingId: job.bookingId });
        const currentStatus = booking ? appointmentStatus(booking, Date.now()) : null;
        if (!booking || (currentStatus !== "upcoming" && currentStatus !== "pending")) {
          await records.jobs.updateOne({ _id: job._id, state: "pending" }, { $set: { state: "skipped" } });
          continue;
        }
      } else if (job.kind !== "cancel" && job.kind !== "cancel_appointment") {
        const observedAt = new Date();
        const [booking, latestPrefs] = await Promise.all([
          records.bookings.findOne({ bookingId: job.bookingId }),
          records.prefs.findOne({ _id: account._id }),
        ]);
        if (!canSendScheduled(booking, job, new Date()) || !scheduledAppointmentPlans(booking, latestPrefs ?? defaultPreferences).some((plan) => plan._id === job._id)) {
          await reconcile(records, job.bookingId, booking, latestPrefs ?? defaultPreferences, observedAt);
          continue;
        }
      }
      if (devices.length) {
        await sendJob(db, records, job, devices, sender, deadline - 1_000);
      } else if (job.kind !== "booking") {
        await records.jobs.updateOne({ _id: job._id, state: "pending" }, { $set: { state: "skipped" } });
      }
      processed += 1;
    }
    await planFutureAppointments(records, account._id, deadline - 750);
    return { running: false, processed, deliveryUnavailable };
  } finally {
    await records.leases.deleteOne({ _id: "dispatch", owner });
  }
}
