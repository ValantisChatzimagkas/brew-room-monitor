import type { Metadata } from "next";
import { Suspense } from "react";

import { ItemListSkeleton, LinkItem } from "@/components/item-list";
import { PageHeader } from "@/components/page-header";
import { ItemGroup } from "@/components/ui/item";
import { CannotStartBatch } from "@/components/start-batch";
import { getApi, listDevices } from "@/lib/api/client";
import { ALL_BATCHES_LIMIT, runningBatches, startableDevices } from "@/lib/history";

export const metadata: Metadata = { title: "Start a batch" };

export default function ChooseDevicePage() {
  return (
    <>
      <PageHeader title="Start a batch" back={{ href: "/batches", label: "Batches" }} />
      <Suspense fallback={<ItemListSkeleton rows={3} />}>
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
      <ItemGroup className="gap-2">
        {startable.map((d) => (
          <LinkItem key={d.id} href={`/devices/${d.id}/batches/new`} title={d.name} />
        ))}
      </ItemGroup>
    </>
  );
}
