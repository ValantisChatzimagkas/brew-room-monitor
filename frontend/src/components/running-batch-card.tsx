import Link from "next/link";

import { StatTile } from "@/components/stat-tile";
import { YeastStatusBadge } from "@/components/status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { BatchDetail } from "@/lib/api/client";
import { METRIC_INFO, splitValue } from "@/lib/metrics";
import { dayNumber, formatAge } from "@/lib/time";
import { formatYeastRange, yeastRange, type YeastStatus } from "@/lib/yeast";

/** A running batch at a glance: name, device and day, yeast status, and the newest temperature beside the yeast range. */
export function RunningBatchCard({
  batch,
  deviceName,
  status,
  ambient,
  now,
}: {
  batch: BatchDetail;
  deviceName: string;
  status: YeastStatus | null;
  ambient: boolean;
  now: Date;
}) {
  const temperature = batch.metrics.find((m) => m.metric === "temperature_c");
  const range = yeastRange(batch);
  return (
    <Card>
      <CardHeader className="grid-cols-1">
        <CardTitle className="min-w-0 truncate">
          <Link href={`/batches/${batch.id}`} className="hover:underline">
            {batch.name}
          </Link>
        </CardTitle>
        <CardDescription className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="min-w-0 truncate">{deviceName}</span>
          <span>Day {dayNumber(batch.started_at, now)}</span>
          {status !== null && <YeastStatusBadge status={status} lastReadingAt={null} ambient={ambient} now={now} />}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-end gap-x-4 gap-y-1">
        {temperature === undefined ? (
          <p className="text-label text-muted-foreground">No temperature reading yet</p>
        ) : (
          <dl>
            <StatTile
              label={METRIC_INFO.temperature_c.label}
              {...splitValue("temperature_c", temperature.latest_value)}
              caption={formatAge(new Date(temperature.latest_recorded_at), now)}
            />
          </dl>
        )}
        {range !== null && (
          <p className="text-label text-muted-foreground">Yeast range {formatYeastRange(range)}</p>
        )}
      </CardContent>
    </Card>
  );
}
