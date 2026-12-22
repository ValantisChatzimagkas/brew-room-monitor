import Link from "next/link";

import { CurrentTemperature } from "@/components/current-temperature";
import { YeastSplitBar } from "@/components/yeast-split-bar";
import { YeastStatusBadge } from "@/components/status-badge";
import { Card, CardContent } from "@/components/ui/card";
import type { BatchDetail } from "@/lib/api/client";
import { dayNumber } from "@/lib/time";
import { yeastStatus } from "@/lib/yeast";

/** The top of the batch page: where a running batch stands now, beside how long it has spent in the yeast's range. */
export function BatchState({ batch, ambient, now }: { batch: BatchDetail; ambient: boolean; now: Date }) {
  const running = batch.ended_at === null;
  const status = running ? yeastStatus(batch, now) : null;
  return (
    <Card className="mb-6">
      <CardContent className={`grid gap-6 lg:items-center ${running ? "lg:grid-cols-2" : ""}`}>
        {running && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-label text-muted-foreground">
              {status !== null && (
                <YeastStatusBadge status={status} lastReadingAt={null} ambient={ambient} now={now} />
              )}
              <span>Day {dayNumber(batch.started_at, now)}</span>
            </div>
            <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
              <CurrentTemperature batch={batch} now={now} />
            </div>
          </div>
        )}
        {batch.yeast_fit !== null ? (
          <YeastSplitBar fit={batch.yeast_fit} ended={!running} />
        ) : (
          <p className="text-label text-muted-foreground">
            Set a yeast range to see how long this batch spent in it.{" "}
            <Link href={`/batches/${batch.id}/edit`} className="underline">
              Edit
            </Link>
          </p>
        )}
      </CardContent>
    </Card>
  );
}
