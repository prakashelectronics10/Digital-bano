export type DeliveryKind = "cancel_appointment" | "start" | "booking" | "countdown" | "reminder" | "cancel";

export type ReminderPreference = { enabled: boolean; minutes: number; changedAt: Date };

export type Preferences = {
  revision: number;
  reminderSeconds?: number[];
  startEnabled?: boolean;
  reminder?: ReminderPreference;
  countdown?: ReminderPreference;
  advance?: ReminderPreference;
};

export const minuteMs = 60_000;
export const maximumMinutes = 7 * 24 * 60;
const defaultReminder = { enabled: true, minutes: 30, changedAt: new Date(0) };

export const defaultPreferences: Preferences = { revision: 0, reminder: defaultReminder };

export function reminderPreference(prefs: Preferences): ReminderPreference {
  if (prefs.reminder) return prefs.reminder;
  // The single reminder adopts an enabled legacy advance alert first, then the legacy countdown.
  return (prefs.advance?.enabled ? prefs.advance : prefs.countdown ?? prefs.advance) ?? defaultReminder;
}

export type NoticeAppointment = {
  bookingId: string;
  startAt: Date;
  timezone: string;
  createdAt: Date;
};

export function appointmentBookedPlan(appointment: NoticeAppointment): NotificationPlan {
  const dueAt = appointment.createdAt;
  return {
    _id: `${appointment.bookingId}:booking:${+appointment.createdAt}`,
    bookingId: appointment.bookingId,
    kind: "booking",
    startAt: appointment.startAt,
    dueAt,
    // Preserve a briefly retryable outbox item if FCM is temporarily unavailable.
    expiresAt: new Date(Math.min(+appointment.startAt, +dueAt + 24 * 60 * minuteMs)),
    timezone: appointment.timezone,
  };
}

export type NotificationPlan = {
  _id: string;
  bookingId: string;
  kind: DeliveryKind;
  startAt: Date;
  dueAt: Date;
  expiresAt: Date;
  timezone: string;
  cancelsId?: string;
  preferenceGeneration?: number;
  leadSeconds?: number;
};

export function notificationPlans(appointment: NoticeAppointment, prefs: Preferences): NotificationPlan[] {
  const { bookingId, startAt, timezone, createdAt } = appointment;
  const reminder = reminderPreference(prefs);
  if (!reminder.enabled) return [];
  if (prefs.reminderSeconds) return prefs.reminderSeconds.flatMap((leadSeconds) => {
    const dueAt = new Date(+startAt - leadSeconds * 1000);
    if (+dueAt < Math.max(+reminder.changedAt, +createdAt)) return [];
    return [{
      _id: `${bookingId}:reminder:${+startAt}:${leadSeconds}:${prefs.revision}`,
      bookingId, kind: "reminder", startAt, dueAt, leadSeconds, timezone,
      expiresAt: new Date(Math.min(+startAt, +dueAt + 5 * minuteMs)),
      preferenceGeneration: prefs.revision,
    }];
  });
  const dueAt = new Date(Math.max(+startAt - reminder.minutes * minuteMs, +createdAt));
  if (+dueAt < +reminder.changedAt || +dueAt >= +startAt) return [];
  return [{
    _id: `${bookingId}:reminder:${+startAt}:single:${prefs.revision}`,
    bookingId,
    kind: "reminder",
    startAt,
    dueAt,
    expiresAt: new Date(Math.min(+startAt, +dueAt + 15 * minuteMs)),
    timezone,
    preferenceGeneration: prefs.revision,
  }];
}

export function scheduledAppointmentPlans(appointment: NoticeAppointment, prefs: Preferences): NotificationPlan[] {
  const plans = notificationPlans(appointment, prefs);
  const { bookingId, startAt, timezone } = appointment;
  if (prefs.startEnabled !== false) plans.push({
    _id: `${bookingId}:start:${+startAt}:${prefs.revision}`,
    bookingId, kind: "start", startAt, dueAt: startAt, timezone,
    expiresAt: new Date(+startAt + 5 * minuteMs),
    preferenceGeneration: prefs.revision,
  });
  return plans;
}

export function notificationPayload(plan: NotificationPlan) {
  return {
    notificationId: plan.cancelsId ?? plan._id,
    appointmentId: plan.bookingId,
    kind: plan.kind,
    startAt: String(+plan.startAt),
    expiresAt: String(+plan.expiresAt),
    timezone: plan.timezone,
    ...(plan.leadSeconds === undefined ? {} : { leadSeconds: String(plan.leadSeconds) }),
  };
}
