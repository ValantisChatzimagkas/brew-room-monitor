import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AutoRefresh } from "@/components/auto-refresh";
import { StatTile, StatTileSkeleton } from "@/components/stat-tile";
import { DeviceStatusBadge } from "@/components/status-badge";
import { LocalDateTime } from "@/components/local-date-time";
import { PageHeader } from "@/components/page-header";
import { RunningBatchCard } from "@/components/running-batch-card";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StartBatchLink } from "@/components/start-batch";
import { WaitingForReading } from "@/components/waiting-for-reading";
import { batchDetails, getApi, listDevices, type Device, type Reading } from "@/lib/api/client";
import { DEVICE_KIND_LABEL } from "@/lib/devices";
import { ALL_BATCHES_LIMIT, runningBatches, startableDevices } from "@/lib/history";
import { METRIC_INFO, METRIC_ORDER, splitValue } from "@/lib/metrics";
import { groupByRoom } from "@/lib/rooms";
import { deviceStatus } from "@/lib/status";
import { formatAge, sharedAge } from "@/lib/time";
import { AMBIENT_CAVEAT, byAttention, yeastStatus } from "@/lib/yeast";

export const metadata: Metadata = { title: "Dashboard" };

export default function Home() {
  return (
    <>
      <PageHeader
        title="Dashboard"
        actions={
          <Link href="/devices/new" className={buttonVariants({ variant: "outline" })}>
            Register a device
          </Link>
        }
      />
      <Suspense fallback={<RunningBatchesSkeleton />}>
        <RunningBatches />
      </Suspense>
      <Suspense fallback={<DeviceListSkeleton />}>
        <DeviceList />
      </Suspense>
      <AutoRefresh />
    </>
  );
}

function CardSkeleton({ tiles }: { tiles: number }) {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-5 w-24 rounded-full" />
      </CardHeader>
      <CardContent className="grid grid-cols-2 gap-3">
        {Array.from({ length: tiles }, (_, i) => (
          <StatTileSkeleton key={i} />
        ))}
      </CardContent>
    </Card>
  );
}

function RunningBatchesSkeleton() {
  return (
    <section className="mb-8">
      <Skeleton className="mb-3 h-7 w-40" />
      <ul className="grid gap-4 sm:grid-cols-2">
        {[0, 1].map((i) => (
          <li key={i}>
            <CardSkeleton tiles={1} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function DeviceListSkeleton() {
  return (
    <div className="grid gap-8">
      <section>
        <Skeleton className="mb-3 h-7 w-40" />
        <ul className="grid gap-4 sm:grid-cols-2">
          {[0, 1].map((i) => (
            <li key={i}>
              <CardSkeleton tiles={3} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

async function RunningBatches() {
  const api = await getApi(); // must come before new Date(): it opts the render out of prerendering
  const now = new Date();
  const [list, devices] = await Promise.all([
    api.GET("/api/v1/batches", { params: { query: { limit: ALL_BATCHES_LIMIT } } }),
    listDevices(),
  ]);
  if (list.error) throw new Error("Failed to load data from the API");
  // No devices: the device list's empty state already offers the one action that fills this section.
  if (devices.length === 0) return null;

  const devicesById = new Map(devices.map((d) => [d.id, d]));
  const details = await batchDetails(list.data.filter((b) => b.ended_at === null).map((b) => b.id));
  const rows = byAttention(details.map((batch) => ({ batch, status: yeastStatus(batch, now) })));
  const isAmbient = (deviceId: number) => devicesById.get(deviceId)?.kind === "ambient";
  const anyAmbientStatus = rows.some(({ batch, status }) => status !== null && isAmbient(batch.device_id));

  return (
    <section className="mb-8">
      <h2 className="mb-3 text-heading">Running batches</h2>
      {rows.length === 0 ? (
        <div className="flex flex-wrap items-center gap-4">
          <p className="text-muted-foreground">No batch is running.</p>
          <StartBatchLink
            startable={startableDevices(devices, list.data)}
            running={runningBatches(devices, list.data)}
          />
        </div>
      ) : (
        <>
          <ul className="grid gap-4 sm:grid-cols-2">
            {rows.map(({ batch, status }) => (
              <li key={batch.id}>
                <RunningBatchCard
                  batch={batch}
                  deviceName={devicesById.get(batch.device_id)?.name ?? `Device ${batch.device_id}`}
                  status={status}
                  ambient={isAmbient(batch.device_id)}
                  now={now}
                />
              </li>
            ))}
          </ul>
          {anyAmbientStatus && <p className="mt-2 text-label text-muted-foreground">{AMBIENT_CAVEAT}</p>}
        </>
      )}
    </section>
  );
}

async function DeviceList() {
  const api = await getApi();
  const now = new Date();
  const devices = await api.GET("/api/v1/devices");
  if (devices.error) throw new Error("Failed to load data from the API");

  if (devices.data.length === 0) {
    return (
      <p className="text-muted-foreground">
        No devices yet.{" "}
        <Link href="/devices/new" className="underline">
          Register your first device
        </Link>
        .
      </p>
    );
  }

  // Newest reading per device and metric: a quiet device must not fall out of a global "newest N" window.
  const latestPerDevice = await Promise.all(
    devices.data.map(async (device) => {
      const results = await Promise.all(
        METRIC_ORDER.map((metric) =>
          api.GET("/api/v1/readings", { params: { query: { device_id: device.id, metric, limit: 1 } } }),
        ),
      );
      const latest: Reading[] = [];
      for (const result of results) {
        if (result.error) throw new Error("Failed to load data from the API");
        if (result.data[0]) latest.push(result.data[0]);
      }
      return latest;
    }),
  );

  const entries = devices.data.map((device, i) => ({ device, latest: latestPerDevice[i], location: device.location }));

  return (
    <div className="grid gap-8">
      {groupByRoom(entries).map((group) => (
        <section key={group.room ?? "no-room"}>
          <h2 className="mb-3 text-heading">{group.room ?? "No room"}</h2>
          <ul className="grid gap-4 sm:grid-cols-2">
            {group.items.map(({ device, latest }) => (
              <DeviceCard key={device.id} device={device} latest={latest} now={now} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function DeviceCard({ device, latest, now }: { device: Device; latest: Reading[]; now: Date }) {
  const status = deviceStatus(device, latest, now);
  const shared = sharedAge(latest, now);
  const dimmed = status === "stale" || status === "revoked";
  return (
    <li>
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="min-w-0 break-words">
              <Link href={`/devices/${device.id}`} className="hover:underline">
                {device.name}
              </Link>
            </h3>
            <span className="inline-flex flex-wrap items-center gap-x-2">
              <DeviceStatusBadge status={status} />
              {device.revoked_at && (
                <span className="text-label font-normal text-muted-foreground">
                  since <LocalDateTime iso={device.revoked_at} />
                </span>
              )}
            </span>
          </CardTitle>
          <CardDescription className="flex flex-wrap gap-x-3">
            <span>{DEVICE_KIND_LABEL[device.kind]}</span>
            {shared !== null && <span>Last reading {shared}</span>}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {status === "waiting" ? (
            <WaitingForReading />
          ) : latest.length === 0 ? (
            <p className="text-label text-muted-foreground">No readings yet</p>
          ) : (
            <dl className="grid grid-cols-2 gap-3">
              {latest.map((r) => (
                <StatTile
                  key={r.metric}
                  label={METRIC_INFO[r.metric].label}
                  {...splitValue(r.metric, r.value)}
                  caption={shared === null ? formatAge(new Date(r.recorded_at), now) : undefined}
                  dimmed={dimmed}
                />
              ))}
            </dl>
          )}
        </CardContent>
      </Card>
    </li>
  );
}
