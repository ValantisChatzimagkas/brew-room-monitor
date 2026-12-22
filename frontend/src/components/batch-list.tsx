import { LinkItem } from "@/components/item-list";
import { YeastStatusBadge } from "@/components/status-badge";
import { ItemGroup } from "@/components/ui/item";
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
            <LinkItem
              key={b.id}
              href={`/batches/${b.id}`}
              title={b.name}
              description={
                <>
                  {showDevice && (
                    <span className="min-w-0 truncate text-label">
                      {devices.get(b.device_id)?.name ?? `Device ${b.device_id}`}
                    </span>
                  )}
                  <span className="text-label">Started {formatAge(new Date(b.started_at), now)}</span>
                </>
              }
              actions={
                b.ended_at !== null ? (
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
                )
              }
            />
          );
        })}
      </ItemGroup>
      {anyAmbientStatus && <p className="mt-2 text-label text-muted-foreground">{AMBIENT_CAVEAT}</p>}
    </>
  );
}
