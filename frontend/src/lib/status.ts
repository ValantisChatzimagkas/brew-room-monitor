import { formatAge, isStale, newestRecordedAt } from "./time";

/** A device or batch whose newest reading is stale, or that has none: the same words everywhere. */
export const NO_RECENT_DATA = "No recent data";

export type DeviceStatus = "revoked" | "waiting" | "stale" | "ok";

/** One word per device status, shown by `DeviceStatusBadge`. */
export const DEVICE_STATUS_LABEL: Record<DeviceStatus, string> = {
  ok: "Reporting",
  stale: NO_RECENT_DATA,
  waiting: "Waiting",
  revoked: "Revoked",
};

/**
 * Revoked wins over waiting and stale: a revoked device is silent by design (and can't send its first
 * reading), so showing either would hide that it was cut off on purpose. `latest` empty means it never sent one.
 */
export function deviceStatus(
  device: { revoked_at: string | null },
  latest: readonly { recorded_at: string }[],
  now: Date,
): DeviceStatus {
  if (device.revoked_at) return "revoked";
  if (latest.length === 0) return "waiting";
  return isStale(latest, now) ? "stale" : "ok";
}

/** "Last reading 2 h ago" from the newest of `latest` (as `isStale` decides); `null` when there are none. */
export function lastReadingText(latest: readonly { recorded_at: string }[], now: Date): string | null {
  if (latest.length === 0) return null;
  return `Last reading ${formatAge(new Date(newestRecordedAt(latest)), now)}`;
}
