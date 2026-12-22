import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { PageHeader } from "@/components/page-header";
import { CannotStartBatch } from "@/components/start-batch";
import { getApi, listDevices } from "@/lib/api/client";
import { ALL_BATCHES_LIMIT, runningBatches, startableDevices } from "@/lib/history";

export const metadata: Metadata = { title: "Start a batch" };

export default function ChooseDevicePage() {
  return (
    <>
      <PageHeader title="Start a batch" back={{ href: "/batches", label: "Batches" }} />
      <Suspense fallback={<p className="text-muted-foreground">Loading devices…</p>}>
        <DeviceChoice />
      </Suspense>
    </>
  );
}

async function DeviceChoice() {
  const api = await getApi();
  const [list, devices] = await Promise.all([
    api.GET("/api/v1/batches", { params: { query: { limit: ALL_BATCHES_LIMIT } } }),
    listDevices(),
  ]);
  if (list.error) throw new Error("Failed to load data from the API");
  const startable = startableDevices(devices, list.data);

  if (startable.length === 0) return <CannotStartBatch running={runningBatches(devices, list.data)} />;

  return (
    <>
      <p className="mb-3 text-muted-foreground">Pick the device that brews it.</p>
      <ul className="grid gap-2">
        {startable.map((d) => (
          <li key={d.id}>
            <Link href={`/devices/${d.id}/batches/new`} className="underline">
              {d.name}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
