import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AutoRefresh } from "@/components/auto-refresh";
import { BatchCurrentState } from "@/components/batch-current-state";
import { LocalDateTime } from "@/components/local-date-time";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StartBatchLink } from "@/components/start-batch";
import { WaitingForReading } from "@/components/waiting-for-reading";
import { batchDetails, getApi, listDevices, type Device, type Reading } from "@/lib/api/client";
import { DEVICE_KIND_LABEL } from "@/lib/devices";
import { ALL_BATCHES_LIMIT, runningBatches, startableDevices } from "@/lib/history";
import { formatValue, METRIC_INFO, METRIC_ORDER } from "@/lib/metrics";
import { groupByRoom } from "@/lib/rooms";
import { deviceStatus, noRecentDataText } from "@/lib/status";
import { formatAge, sharedAge } from "@/lib/time";
import { AMBIENT_CAVEAT, byAttention, yeastRange, yeastStatus } from "@/lib/yeast";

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
      <Suspense fallback={<p className="text-muted-foreground">Loading batches…</p>}>
        <RunningBatches />
      </Suspense>
      <Suspense fallback={<p className="text-muted-foreground">Loading sensors…</p>}>
        <DeviceList />
      </Suspense>
      <AutoRefresh />
    </>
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
          <ul className="grid gap-3">
            {rows.map(({ batch, status }) => {
              const temperature = batch.metrics.find((m) => m.metric === "temperature_c");
              return (
                <li key={batch.id}>
                  <p>
                    <Link href={`/batches/${batch.id}`} className="font-medium hover:underline">
                      {batch.name}
                    </Link>{" "}
                    <span className="text-muted-foreground">
                      {devicesById.get(batch.device_id)?.name ?? `Device ${batch.device_id}`}
                    </span>
                  </p>
                  <BatchCurrentState
                    status={status}
                    temperature={
                      temperature === undefined
                        ? null
                        : { value: temperature.latest_value, recordedAt: temperature.latest_recorded_at }
                    }
                    range={yeastRange(batch)}
                    ambient={isAmbient(batch.device_id)}
                    now={now}
                  />
                </li>
              );
            })}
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
  return (
    <li>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between gap-2">
            <h3>
              <Link href={`/devices/${device.id}`} className="hover:underline">
                {device.name}
              </Link>
            </h3>
            {status === "stale" && (
              <span className="text-label font-normal text-stale">{noRecentDataText(latest, now)}</span>
            )}
            {device.revoked_at && (
              <span className="text-label font-normal text-muted-foreground">
                Revoked <LocalDateTime iso={device.revoked_at} />
              </span>
            )}
          </CardTitle>
          <CardDescription>
            {DEVICE_KIND_LABEL[device.kind]}
            {/* A stale header already says "last reading X". */}
            {shared !== null && status !== "stale" && ` · last reading ${shared}`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {status === "waiting" ? (
            <WaitingForReading />
          ) : latest.length === 0 ? (
            <p className="text-label text-muted-foreground">No readings yet</p>
          ) : (
            <dl className={`grid ${shared === null ? "grid-cols-3" : "grid-cols-2"} gap-x-3 gap-y-1 text-label`}>
              {latest.map((r) => (
                <div key={r.metric} className="contents">
                  <dt className="text-muted-foreground">{METRIC_INFO[r.metric].label}</dt>
                  <dd className="text-stat tabular-nums">{formatValue(r.metric, r.value)}</dd>
                  {shared === null && (
                    <dd className="text-muted-foreground">
                      {formatAge(new Date(r.recorded_at), now)}
                    </dd>
                  )}
                </div>
              ))}
            </dl>
          )}
        </CardContent>
      </Card>
    </li>
  );
}
