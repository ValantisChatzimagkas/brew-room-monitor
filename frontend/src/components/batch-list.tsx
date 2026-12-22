import Link from "next/link";

import { YeastStatusBadge } from "@/components/status-badge";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import type { Batch, BatchYeastStatus, Device } from "@/lib/api/client";
import { formatAge } from "@/lib/time";
import { AMBIENT_CAVEAT } from "@/lib/yeast";

/** One stacked row per batch, each linking to its batch page; `statuses` from `yeastStatuses`. */
export function BatchList({
  batches,
  statuses,
  devices,
  showDevice,
  now,
}: {
  batches: readonly Batch[];
  statuses: ReadonlyMap<number, BatchYeastStatus>;
  devices: ReadonlyMap<number, Pick<Device, "name" | "kind">>;
  showDevice: boolean;
  now: Date;
}) {
  const isAmbient = (deviceId: number) => devices.get(deviceId)?.kind === "ambient";
  const anyAmbientStatus = batches.some((b) => statuses.has(b.id) && isAmbient(b.device_id));

  return (
    <>
      <ItemGroup className="gap-2">
        {batches.map((b) => {
          const status = statuses.get(b.id);
          return (
            <Item key={b.id} variant="outline" role="listitem" className="relative hover:bg-muted">
              <ItemContent className="min-w-0">
                <ItemTitle className="max-w-full">
                  <Link href={`/batches/${b.id}`} className="min-w-0 truncate after:absolute after:inset-0">
                    {b.name}
                  </Link>
                </ItemTitle>
                <ItemDescription className="flex flex-wrap gap-x-3">
                  {showDevice && (
                    <span className="min-w-0 truncate text-label">
                      {devices.get(b.device_id)?.name ?? `Device ${b.device_id}`}
                    </span>
                  )}
                  <span className="text-label">Started {formatAge(new Date(b.started_at), now)}</span>
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                {b.ended_at !== null ? (
                  <span className="text-label text-muted-foreground">Ended {formatAge(new Date(b.ended_at), now)}</span>
                ) : status !== undefined ? (
                  <YeastStatusBadge
                    status={status.status}
                    lastReadingAt={status.lastReadingAt}
                    ambient={isAmbient(b.device_id)}
                    now={now}
                  />
                ) : (
                  <span className="text-label text-muted-foreground">Running</span>
                )}
              </ItemActions>
            </Item>
          );
        })}
      </ItemGroup>
      {anyAmbientStatus && <p className="mt-2 text-label text-muted-foreground">{AMBIENT_CAVEAT}</p>}
    </>
  );
}
