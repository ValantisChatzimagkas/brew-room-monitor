import type { Metadata } from "next";
import { Suspense } from "react";

import { AutoRefresh } from "@/components/auto-refresh";
import { BatchList } from "@/components/batch-list";
import { EmptyState } from "@/components/empty-state";
import { ItemListSkeleton } from "@/components/item-list";
import { PageHeader } from "@/components/page-header";
import { StartBatchLink } from "@/components/start-batch";
import { getApi, listDevices, yeastStatuses } from "@/lib/api/client";
import { ALL_BATCHES_LIMIT, runningBatches, startableDevices } from "@/lib/history";

export const metadata: Metadata = { title: "Batches" };

export default function BatchesPage() {
  return (
    <>
      <PageHeader title="Batches" />
      <Suspense fallback={<ItemListSkeleton rows={4} />}>
        <AllBatches />
      </Suspense>
      <AutoRefresh />
    </>
  );
}

async function AllBatches() {
  const api = await getApi(); // must come before new Date(): it opts the render out of prerendering
  const now = new Date();
  const [list, devices] = await Promise.all([
    api.GET("/api/v1/batches", { params: { query: { limit: ALL_BATCHES_LIMIT } } }),
    listDevices(),
  ]);
  if (list.error) throw new Error("Failed to load data from the API");
  const devicesById = new Map(devices.map((d) => [d.id, d]));
  const statuses = await yeastStatuses(list.data, now);

  const startBatch = (
    <StartBatchLink startable={startableDevices(devices, list.data)} running={runningBatches(devices, list.data)} />
  );

  if (list.data.length === 0) {
    return (
      <EmptyState title="No batches yet" description="Batches you start appear here, running ones first.">
        {startBatch}
      </EmptyState>
    );
  }

  const running = list.data.filter((b) => b.ended_at === null);
  const ended = list.data.filter((b) => b.ended_at !== null);

  return (
    <>
      <div className="mb-4 flex justify-end text-right">{startBatch}</div>
      {list.data.length === ALL_BATCHES_LIMIT && (
        <p className="mb-2 text-label text-muted-foreground">
          Showing {ALL_BATCHES_LIMIT} batches: running ones first, then the newest.
        </p>
      )}
      {running.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-3 text-heading">Running</h2>
          <BatchList batches={running} statuses={statuses} devices={devicesById} showDevice now={now} />
        </section>
      )}
      {ended.length > 0 && (
        <section>
          <h2 className="mb-3 text-heading">Ended</h2>
          <BatchList batches={ended} statuses={statuses} devices={devicesById} showDevice now={now} />
        </section>
      )}
    </>
  );
}
