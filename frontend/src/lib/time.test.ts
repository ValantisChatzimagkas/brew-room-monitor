import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import {
  chartTickFormat,
  dayNumber,
  formatAge,
  formatDuration,
  isStale,
  localInputToUtc,
  sharedAge,
  STALE_AFTER_MS,
  toLocalInput,
} from "./time";

const now = new Date("2026-01-01T12:00:00Z");
const ago = (ms: number) => new Date(now.getTime() - ms);
const iso = (ms: number) => ago(ms).toISOString();
const S = 1000;
const MIN = 60 * S;
const H = 60 * MIN;
const D = 24 * H;

describe("dayNumber", () => {
  it.each([
    ["just started", 0, 1],
    ["23 h 59 min in", 23 * H + 59 * MIN, 1],
    ["exactly 24 h in", D, 2],
    ["10 days in", 10 * D, 11],
    ["start set ahead of now", -3 * H, 1],
  ])("%s", (_, elapsed, expected) => {
    expect(dayNumber(iso(elapsed), now)).toBe(expected);
  });
});

describe("formatAge", () => {
  it.each([
    ["now", 0, "just now"],
    ["future (device clock skew)", -3 * MIN, "just now"],
    ["59 s", 59 * S, "just now"],
    ["60 s", 60 * S, "1 min ago"],
    ["59 min 59 s", 59 * MIN + 59 * S, "59 min ago"],
    ["60 min", 60 * MIN, "1 h ago"],
    ["23 h 59 min", 23 * H + 59 * MIN, "23 h ago"],
    ["24 h", 24 * H, "1 d ago"],
    ["3 days", 3 * D, "3 d ago"],
  ])("%s", (_, ms, expected) => {
    expect(formatAge(ago(ms), now)).toBe(expected);
  });
});

describe("isStale", () => {
  it.each([
    ["29 min 59 s", [29 * MIN + 59 * S], false],
    ["exactly 30 min", [STALE_AFTER_MS], false],
    ["30 min 1 s", [STALE_AFTER_MS + S], true],
    ["5 days", [5 * D], true],
    ["no readings", [], false],
    ["newest decides: 5 days and 1 min", [5 * D, MIN], false],
    ["all older than 30 min", [5 * D, 2 * H], true],
  ])("%s", (_, ages, expected) => {
    expect(isStale(ages.map((ms) => ({ recorded_at: iso(ms) })), now)).toBe(expected);
  });
});

describe("sharedAge", () => {
  it.each([
    ["no readings", [], null],
    ["one reading", [5 * MIN], "5 min ago"],
    ["same recorded_at", [5 * MIN, 5 * MIN], "5 min ago"],
    ["timestamps differ, text equal", [5 * MIN + 10 * S, 5 * MIN + 50 * S], "5 min ago"],
    ["texts differ", [5 * MIN, 6 * MIN], null],
    ["30 s and 3 min in the future (clock skew)", [30 * S, -3 * MIN], "just now"],
  ])("%s", (_, ages, expected) => {
    expect(sharedAge(ages.map((ms) => ({ recorded_at: iso(ms) })), now)).toBe(expected);
  });
});

describe("formatDuration", () => {
  const MIN_S = 60;
  const H_S = 60 * MIN_S;
  const D_S = 24 * H_S;
  it.each([
    ["zero", 0, "0 min"],
    ["30 s", 30, "< 1 min"],
    ["60 s", MIN_S, "1 min"],
    ["59 min 59 s", H_S - 1, "59 min"],
    ["1 h", H_S, "1 h"],
    ["6.5 h", 6.5 * H_S, "6.5 h"],
    ["47 h 59 min", 47 * H_S + 59 * MIN_S, "48 h"],
    ["48 h", 48 * H_S, "2 d"],
    ["3.5 d", 3.5 * D_S, "3.5 d"],
    ["14 d", 14 * D_S, "14 d"],
  ])("%s", (_, seconds, expected) => {
    expect(formatDuration(seconds)).toBe(expected);
  });
});

describe("chartTickFormat", () => {
  const time = { hour: "2-digit", minute: "2-digit" };
  const dayAndTime = { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" };

  it.each([
    ["6 h", 6 * H, time],
    ["exactly 24 h", 24 * H, time],
    ["24 h + 1 ms", 24 * H + 1, dayAndTime],
    ["36 h", 36 * H, dayAndTime],
    ["14 days", 14 * D, dayAndTime],
  ])("%s", (_, spanMs, expected) => {
    expect(chartTickFormat(spanMs)).toEqual(expected);
  });
});

describe("local time input", () => {
  // Winter UTC+2, summer UTC+3: pins the runtime zone so the expected UTC values hold on any machine.
  beforeAll(() => {
    vi.stubEnv("TZ", "Europe/Athens");
    expect(new Date(2026, 0, 1).getTimezoneOffset()).toBe(-120);
  });
  afterAll(() => {
    vi.unstubAllEnvs();
  });

  describe("localInputToUtc", () => {
    it.each([
      ["winter", "2026-01-15T10:30", "2026-01-15T08:30:00.000Z"],
      ["summer", "2026-07-15T10:30", "2026-07-15T07:30:00.000Z"],
      ["seconds kept", "2026-01-15T10:30:15", "2026-01-15T08:30:15.000Z"],
      ["empty", "", null],
      ["date only", "2026-01-15", null],
      ["with Z", "2026-01-15T10:30Z", null],
      ["with an offset", "2026-01-15T10:30+02:00", null],
      ["not a date", "not a date", null],
    ])("%s", (_, value, expected) => {
      expect(localInputToUtc(value)).toBe(expected);
    });
  });

  describe("toLocalInput", () => {
    it.each([
      ["floored to the minute", "2026-01-15T08:30:59.900Z", "2026-01-15T10:30"],
      ["zero-padded", "2026-03-05T07:04:00Z", "2026-03-05T09:04"],
      ["summer", "2026-07-15T07:30:00Z", "2026-07-15T10:30"],
    ])("%s", (_, iso, expected) => {
      expect(toLocalInput(new Date(iso))).toBe(expected);
    });
  });
});
