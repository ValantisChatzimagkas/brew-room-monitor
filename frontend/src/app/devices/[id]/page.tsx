import { Settings } from "lucide-react";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AutoRefresh } from "@/components/auto-refresh";
import { BatchTable } from "@/components/batch-table";
import { LocalDateTime } from "@/components/local-date-time";
import { MetricChart } from "@/components/metric-chart";
import { PageHeader } from "@/components/page-header";
import { PartialNotice } from "@/components/partial-notice";
import { StatTile, StatTileSkeleton } from "@/components/stat-tile";
import { DeviceStatusBadge } from "@/components/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleLink } from "@/components/toggle-link";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { WaitingForReading } from "@/components/waiting-for-reading";
import { type Batch, type Device, findDevice, getApi, yeastStatuses } from "@/lib/api/client";
import {
  blockingBatch,
  breakGaps,
  DEFAULT_RANGE,
  parseId,
  parseRange,
  RANGES,
  rangeSince,
  READINGS_LIMIT,
  toPoints,
} from "@/lib/history";
import { DEVICE_KIND_LABEL } from "@/lib/devices";
import { METRIC_INFO, METRIC_ORDER, splitValue } from "@/lib/metrics";
import { deviceStatus, lastReadingText } from "@/lib/status";
import { formatAge, sharedAge } from "@/lib/time";

const BATCHES_LIMIT = 10;

export async function generateMetadata({ params }: PageProps<"/devices/[id]">): Promise<Metadata> {
  const id = parseId((await params).id);
  const device = id === null ? undefined : await findDevice(id);
  if (!device) notFound();
  return { title: device.name };
}

export default function DevicePage({ params, searchParams }: PageProps<"/devices/[id]">) {
  return (
    <>
      <Suspense fallback={<DeviceDetailSkeleton />}>
        <DeviceDetail params={params} searchParams={searchParams} />
      </Suspense>
      <AutoRefresh />
    </>
  );
}

function DeviceDetailSkeleton() {
  return (
    <>
      <header className="mb-8">
        <Skeleton className="mb-2 h-5 w-24" />
        <Skeleton className="h-10 w-56" />
        <Skeleton className="mt-1 h-5 w-40" />
      </header>
      <section className="mb-6">
        <Skeleton className="mb-3 h-5 w-48" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {Array.from({ length: 5 }, (_, i) => (
            <StatTileSkeleton key={i} />
          ))}
        </div>
      </section>
      <Skeleton className="mb-4 h-7 w-28" />
      <div className="grid gap-6 md:grid-cols-2">
        {[0, 1].map((i) => (
          <Card key={i}>
            <CardHeader>
              <Skeleton className="h-6 w-32" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-64 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}

function BatchesSkeleton() {
  return (
    <div className="grid gap-2">
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-10 w-full" />
      ))}
    </div>
  );
}

async function DeviceDetail({
  params,
  searchParams,
}: Pick<PageProps<"/devices/[id]">, "params" | "searchParams">) {
  const { id: rawId } = await params;
  const id = parseId(rawId);
  if (id === null) notFound();

  const range = parseRange((await searchParams).range, RANGES, DEFAULT_RANGE);

  const api = await getApi(); // must come before new Date(): it opts the render out of prerendering
  const now = new Date();
  const since = rangeSince(range, now);
  const device = await findDevice(id);
  if (!device) notFound();

  const [results, batchList] = await Promise.all([
    Promise.all(
      METRIC_ORDER.map(async (metric) => {
        const result = await api.GET("/api/v1/readings", {
          params: { query: { device_id: id, metric, since: since.toISOString(), limit: READINGS_LIMIT } },
        });
        if (result.error) throw new Error("Failed to load data from the API");
        return { metric, rows: result.data };
      }),
    ),
    api.GET("/api/v1/batches", { params: { query: { device_id: id, limit: BATCHES_LIMIT } } }),
  ]);
  if (batchList.error) throw new Error("Failed to load data from the API");
  const canStart = device.revoked_at === null && blockingBatch(batchList.data)?.ended_at !== null;
  const withRows = results.filter(({ rows }) => rows.length > 0);

  // Newest reading per metric (`/readings` is newest first). An empty range can still hide older readings:
  // only a device with none at all is waiting for its first.
  let latest = withRows.map(({ rows }) => rows[0]);
  if (withRows.length === 0) {
    const newest = await api.GET("/api/v1/readings", { params: { query: { device_id: id, limit: 1 } } });
    if (newest.error) throw new Error("Failed to load data from the API");
    latest = newest.data;
  }
  const status = deviceStatus(device, latest, now);
  const waiting = status === "waiting";
  const shared = sharedAge(latest, now);
  const lastReading = lastReadingText(latest, now);

  return (
    <>
      <PageHeader
        title={device.name}
        back={{ href: "/", label: "Dashboard" }}
        meta={
          <span className="inline-flex flex-wrap gap-x-3">
            <span>{DEVICE_KIND_LABEL[device.kind]}</span>
            <span>{device.location?.name ?? "No room"}</span>
          </span>
        }
        actions={
          <>
            {canStart && (
              <Link href={`/devices/${id}/batches/new`} className={buttonVariants()}>
                Start batch
              </Link>
            )}
            <Link href={`/devices/${id}/settings`} className={buttonVariants({ variant: "outline" })}>
              <Settings aria-hidden="true" />
              Settings
            </Link>
          </>
        }
      />
      <section className="mb-6">
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
          <DeviceStatusBadge status={status} />
          {lastReading !== null && <span className="text-label text-muted-foreground">{lastReading}</span>}
          {device.revoked_at !== null && (
            <span className="text-label text-muted-foreground">
              since <LocalDateTime iso={device.revoked_at} />
            </span>
          )}
        </div>
        {latest.length > 0 && (
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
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
        )}
      </section>
      <nav aria-label="Time range" className="mb-4 flex gap-2">
        {RANGES.map((r) => (
          <ToggleLink key={r} href={`/devices/${id}?range=${r}`} active={r === range}>
            {r}
          </ToggleLink>
        ))}
      </nav>
      {waiting ? (
        <WaitingForReading />
      ) : withRows.length === 0 ? (
        <p className="text-muted-foreground">No readings in the last {range}.</p>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {withRows.map(({ metric, rows }) => (
            <Card key={metric}>
              <CardHeader>
                <CardTitle>
                  {METRIC_INFO[metric].label} ({METRIC_INFO[metric].unit})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <PartialNotice count={rows.length} where="in this range" />
                <MetricChart metric={metric} points={breakGaps(toPoints(rows))} from={since.getTime()} to={now.getTime()} />
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      <section className="mt-8">
        <h2 className="mb-3 text-heading">Batches</h2>
        <Suspense fallback={<BatchesSkeleton />}>
          <DeviceBatches device={device} batches={batchList.data} canStart={canStart} now={now} />
        </Suspense>
      </section>
    </>
  );
}

async function DeviceBatches({
  device,
  batches,
  canStart,
  now,
}: {
  device: Pick<Device, "id" | "name" | "kind">;
  batches: readonly Batch[];
  canStart: boolean;
  now: Date;
}) {
  const statuses = await yeastStatuses(batches, now);

  if (batches.length === 0) {
    return (
      <p className="text-muted-foreground">
        No batches yet.
        {canStart && (
          <>
            {" "}
            <Link href={`/devices/${device.id}/batches/new`} className="underline">
              Start the first batch
            </Link>
            .
          </>
        )}
      </p>
    );
  }

  return (
    <>
      {batches.length === BATCHES_LIMIT && (
        <p className="mb-2 text-label text-muted-foreground">Showing the newest {BATCHES_LIMIT} batches.</p>
      )}
      <BatchTable
        batches={batches}
        statuses={statuses}
        devices={new Map([[device.id, { name: device.name, kind: device.kind }]])}
        showDevice={false}
        now={now}
      />
    </>
  );
}
