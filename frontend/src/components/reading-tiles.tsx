import { StatTile } from "@/components/stat-tile";
import type { Reading } from "@/lib/api/client";
import { METRIC_INFO, splitValue } from "@/lib/metrics";
import type { DeviceStatus } from "@/lib/status";
import { formatAge, sharedAge } from "@/lib/time";

/**
 * A device's latest readings as stat tiles, dimmed when the device is silent or revoked. Each tile carries its own
 * age unless every reading shows the same one (the page then says it once).
 */
export function ReadingTiles({
  latest,
  status,
  now,
  className,
}: {
  latest: readonly Reading[];
  status: DeviceStatus;
  now: Date;
  className: string;
}) {
  const shared = sharedAge(latest, now);
  return (
    <dl className={className}>
      {latest.map((r) => (
        <StatTile
          key={r.metric}
          label={METRIC_INFO[r.metric].label}
          {...splitValue(r.metric, r.value)}
          caption={shared === null ? formatAge(new Date(r.recorded_at), now) : undefined}
          dimmed={status === "stale" || status === "revoked"}
        />
      ))}
    </dl>
  );
}
