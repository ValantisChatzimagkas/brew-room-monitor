import { describe, expect, it } from "vitest";

import { deviceStatus, lastReadingText } from "./status";

const now = new Date("2026-01-01T12:00:00Z");
const iso = (ms: number) => new Date(now.getTime() - ms).toISOString();
const MIN = 60_000;
const D = 24 * 60 * MIN;

describe("deviceStatus", () => {
  it.each([
    ["active, reading 5 min old", null, [5 * MIN], "ok"],
    ["active, reading 31 min old", null, [31 * MIN], "stale"],
    ["active, never sent a reading", null, [], "waiting"],
    ["revoked, reading 5 min old", iso(MIN), [5 * MIN], "revoked"],
    ["revoked, reading 3 days old: supersedes stale", iso(D), [3 * D], "revoked"],
    ["revoked, no readings", iso(D), [], "revoked"],
  ])("%s", (_, revokedAt, ages, expected) => {
    const latest = ages.map((ms) => ({ recorded_at: iso(ms) }));
    expect(deviceStatus({ revoked_at: revokedAt }, latest, now)).toBe(expected);
  });
});

describe("lastReadingText", () => {
  it.each([
    ["no reading", [], null],
    ["one reading 2 h old", [2 * 60 * MIN], "Last reading 2 h ago"],
    ["newest of several decides", [3 * D, 45 * MIN], "Last reading 45 min ago"],
  ])("%s", (_, ages, expected) => {
    const latest = ages.map((ms) => ({ recorded_at: iso(ms) }));
    expect(lastReadingText(latest, now)).toBe(expected);
  });
});
