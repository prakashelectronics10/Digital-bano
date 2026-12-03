import assert from "node:assert/strict";
import test from "node:test";
import {
  appointmentDates,
  blockOverlapsAppointment,
  createSlotFinder,
  defaultAppointmentSettings,
  parseAppointmentSettings,
} from "../app/lib/appointment-schedule.ts";

function schedule(overrides = {}) {
  const settings = structuredClone(defaultAppointmentSettings);
  settings.enabled = true;
  settings.days[0] = {
    weekday: 1,
    enabled: true,
    intervals: [{ start: "09:00", end: "12:00" }, { start: "14:00", end: "16:00" }],
    breaks: [{ start: "10:15", end: "10:45" }],
  };
  return { ...settings, ...overrides };
}

function starts(slots) {
  return slots.map(({ startAt }) => startAt.slice(11, 16));
}

test("working days, multiple intervals, breaks, time blocks and buffer shape timezone-local slots", () => {
  const settings = parseAppointmentSettings(schedule({
    bufferMinutes: 15,
    blockedDates: [
      { id: "meeting", kind: "blocked", startDate: "2026-12-07", endDate: "2026-12-07", startTime: "15:00", endTime: "15:40" },
      { id: "holiday", kind: "holiday", startDate: "2026-12-13", endDate: "2026-12-15" },
    ],
  }));
  const now = Date.parse("2026-12-06T20:00:00.000Z");
  const findSlots = createSlotFinder(settings, [], now);

  assert.equal(appointmentDates(settings, now).today, "2026-12-07");
  assert.deepEqual(starts(findSlots("2026-12-07")), ["03:30", "04:15", "05:15", "06:00", "08:30"]);
  assert.deepEqual(findSlots("2026-12-08"), []);
  assert.deepEqual(findSlots("2026-12-14"), []);
  assert.equal(findSlots("2026-12-21", true).length, 1);
  assert.deepEqual(createSlotFinder({ ...settings, enabled: false }, [], now)("2026-12-07"), []);
});

test("booking horizon and minimum advance use the configured timezone and actual current time", () => {
  const settings = schedule({ minimumAdvanceMinutes: 60, maximumAdvanceDays: 1 });
  const now = Date.parse("2026-12-07T03:00:00.000Z");
  const findSlots = createSlotFinder(settings, [], now);
  assert.deepEqual(appointmentDates(settings, now), { today: "2026-12-07", lastDate: "2026-12-08" });
  assert.equal(findSlots("2026-12-07")[0].startAt, "2026-12-07T04:00:00.000Z");
  assert.deepEqual(findSlots("2026-11-30"), []);
  assert.deepEqual(findSlots("2026-12-14"), []);
});

test("stored reservations exclude overlapping and buffered slots after duration and buffer changes", () => {
  const settings = schedule({ durationMinutes: 45, bufferMinutes: 0, timezone: "UTC" });
  const reserved = [{
    startAt: new Date("2026-12-07T09:20:00.000Z"),
    endAt: new Date("2026-12-07T09:50:00.000Z"),
    bufferMinutes: 20,
  }];
  const now = Date.parse("2026-12-07T00:00:00.000Z");
  const findSlots = createSlotFinder(settings, reserved, now);
  assert.deepEqual(starts(findSlots("2026-12-07")), ["10:45", "14:00", "14:45"]);
  assert.equal(createSlotFinder(settings, [], now)("2026-12-07")[0].startAt, "2026-12-07T09:00:00.000Z");

  const narrowDay = { weekday: 1, enabled: true, intervals: [{ start: "09:00", end: "09:45" }], breaks: [] };
  const fullyBooked = { ...settings, days: [narrowDay, ...settings.days.slice(1)] };
  assert.deepEqual(createSlotFinder(fullyBooked, reserved, now)("2026-12-07"), []);
});

test("timezone clock changes omit invalid or duplicate local slots", () => {
  const settings = schedule({ timezone: "America/New_York", maximumAdvanceDays: 30 });
  settings.days[6] = {
    weekday: 7, enabled: true, intervals: [{ start: "01:00", end: "04:00" }], breaks: [],
  };
  const findSpring = createSlotFinder(settings, [], Date.parse("2026-03-01T00:00:00.000Z"));
  const findAutumn = createSlotFinder(settings, [], Date.parse("2026-10-31T00:00:00.000Z"));

  assert.deepEqual(starts(findSpring("2026-03-08")), ["06:00", "07:00", "07:30"]);
  assert.deepEqual(starts(findAutumn("2026-11-01")), ["05:00", "06:30", "07:00", "07:30", "08:00", "08:30"]);
});

test("invalid settings reject overlapping hours and breaks outside working hours", () => {
  const settings = schedule();
  settings.days[0].intervals.push({ start: "11:00", end: "15:00" });
  assert.throws(() => parseAppointmentSettings(settings), /must not overlap/);

  const invalidBreak = schedule();
  invalidBreak.days[0].breaks[0].start = "08:00";
  assert.throws(() => parseAppointmentSettings(invalidBreak), /fit within one working interval/);
  assert.throws(() => parseAppointmentSettings(schedule({ timezone: "Neverland/Nowhere" })), /valid timezone/);
});

test("block warnings respect the schedule timezone and exclusive appointment endpoint", () => {
  const booking = { startAt: new Date("2026-12-07T04:30:00.000Z"), endAt: new Date("2026-12-07T05:00:00.000Z") };
  const block = { id: "busy", kind: "leave", startDate: "2026-12-07", endDate: "2026-12-07" };
  assert.equal(blockOverlapsAppointment(block, booking, "Asia/Kolkata"), true);
  assert.equal(blockOverlapsAppointment({ ...block, startTime: "10:00", endTime: "10:15" }, booking, "Asia/Kolkata"), true);
  assert.equal(blockOverlapsAppointment({ ...block, startTime: "10:30", endTime: "10:45" }, booking, "Asia/Kolkata"), false);
});
