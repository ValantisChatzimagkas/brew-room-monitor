import Link from "next/link";

import { CurrentTemperature } from "@/components/current-temperature";
import { YeastStatusBadge } from "@/components/status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { BatchDetail } from "@/lib/api/client";
import { dayNumber } from "@/lib/time";
import type { YeastStatus } from "@/lib/yeast";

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
        <CurrentTemperature batch={batch} now={now} />
      </CardContent>
    </Card>
  );
}
