import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AskBatch } from "@/components/ask-batch";
import { AutoRefresh } from "@/components/auto-refresh";
import { BatchState } from "@/components/batch-state";
import { BatchNotes } from "@/components/batch-notes";
import { BatchSummaryTable } from "@/components/batch-summary-table";
import { BatchYeast } from "@/components/batch-yeast";
import { EndBatchForm } from "@/components/end-batch-form";
import { GranularitySelect } from "@/components/granularity-select";
import { LocalDateTime } from "@/components/local-date-time";
import { MetricChart } from "@/components/metric-chart";
import { PageHeader, PageHeaderSkeleton } from "@/components/page-header";
import { StatTileSkeleton } from "@/components/stat-tile";
import { ToggleLink } from "@/components/toggle-link";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { findDevice, getApi, listYeasts, loadBatch } from "@/lib/api/client";
import {
  autoBucket,
  BATCH_PERIODS,
  type BatchPeriod,
  batchWindow,
  breakGaps,
  DEFAULT_GRANULARITY,
  DEFAULT_PERIOD,
  GRANULARITIES,
  type Granularity,
  granularityNote,
  isAvailable,
  parseId,
  parseRange,
  pickBucket,
  toBucketPoints,
} from "@/lib/history";
import { inMetricOrder, METRIC_INFO } from "@/lib/metrics";
import { yeastRange } from "@/lib/yeast";

export async function generateMetadata({ params }: PageProps<"/batches/[id]">): Promise<Metadata> {
  const id = parseId((await params).id);
  const batch = id === null ? undefined : await loadBatch(id);
  if (!batch) notFound();
  return { title: batch.name };
}

export default function BatchPage({ params, searchParams }: PageProps<"/batches/[id]">) {
  return (
    <>
      <Suspense fallback={<BatchDetailSkeleton />}>
        <BatchDetailView params={params} searchParams={searchParams} />
      </Suspense>
      <AutoRefresh />
    </>
  );
}

/** The page's layout in placeholder bars: header, state card, controls row, one chart frame. */
function BatchDetailSkeleton() {
  return (
    <>
      <PageHeaderSkeleton />
      <Card className="mb-6">
        <CardContent className="grid gap-6 lg:grid-cols-2 lg:items-center">
          <div className="flex flex-col gap-3">
            <Skeleton className="h-5 w-40" />
            <StatTileSkeleton />
          </div>
          <Skeleton className="h-12 w-full" />
        </CardContent>
      </Card>
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-7 w-48" />
      </div>
      <Card>
        <CardHeader>
          <Skeleton className="h-6 w-32" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-64 w-full" />
        </CardContent>
      </Card>
    </>
  );
}

async function BatchDetailView({
  params,
  searchParams,
}: Pick<PageProps<"/batches/[id]">, "params" | "searchParams">) {
  const { id: rawId } = await params;
  const id = parseId(rawId);
  if (id === null) notFound();

  const query = await searchParams;
  const period = parseRange(query.period, BATCH_PERIODS, DEFAULT_PERIOD);
  const requested = parseRange(query.granularity, GRANULARITIES, DEFAULT_GRANULARITY);

  const api = await getApi(); // must come before new Date(): it opts the render out of prerendering
  const now = new Date();
  const batch = await loadBatch(id);
  if (!batch) notFound();
  const { from, to } = batchWindow(batch, period, now);
  const bucket = pickBucket(requested, to - from);
  // A manual size over the API's cap falls back to Auto, and the nav says so.
  const granularity: Granularity = isAvailable(requested, to - from) ? requested : "auto";
  const note = granularityNote(to - from);
  const since = period === "whole" ? undefined : new Date(from).toISOString();
  const href = (p: BatchPeriod, g: Granularity) => `/batches/${id}?period=${p}&granularity=${g}`;
  const [device, strain, results] = await Promise.all([
    findDevice(batch.device_id),
    // An id the catalog no longer lists shows like a typed yeast.
    batch.yeast_id ? listYeasts().then((all) => all.find((s) => s.id === batch.yeast_id)) : undefined,
    Promise.all(
      inMetricOrder(batch.metrics).map(async ({ metric }) => {
        const buckets = await api.GET("/api/v1/readings/buckets", {
          params: { query: { batch_id: id, metric, bucket, since } },
        });
        if (buckets.error) throw new Error("Failed to load data from the API");
        return { metric, rows: buckets.data };
      }),
    ),
  ]);
  // Every metric keeps its frame, so an empty period reads as empty, not as a missing chart.
  const charts =
    results.length > 0
      ? results.map((r) => ({ ...r, emptyMessage: undefined }))
      : [
          {
            metric: "temperature_c" as const,
            rows: [],
            emptyMessage:
              batch.ended_at === null ? "Appears once the device sends a reading" : "No readings in this batch's window",
          },
        ];
  const range = yeastRange(batch) ?? undefined;

  return (
    <>
      <PageHeader
        title={batch.name}
        back={{ href: "/batches", label: "Batches" }}
        meta={
          <>
            Started <LocalDateTime iso={batch.started_at} />
            {batch.ended_at === null ? (
              " · Running"
            ) : (
              <>
                {" · Ended "}
                <LocalDateTime iso={batch.ended_at} />
              </>
            )}
            {" · "}
            <Link href={`/devices/${batch.device_id}`} className="hover:underline">
              {device?.name ?? `Device ${batch.device_id}`}
            </Link>
          </>
        }
        actions={
          <>
            <Link href={`/batches/${batch.id}/edit`} className={buttonVariants({ variant: "outline", size: "sm" })}>
              Edit
            </Link>
            {batch.ended_at === null && <EndBatchForm batchId={batch.id} />}
            {batch.ask_available && <AskBatch key={batch.id} batchId={batch.id} />}
          </>
        }
      />
      <BatchState batch={batch} ambient={device?.kind === "ambient"} now={now} />
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <nav aria-label="Period" className="flex flex-wrap gap-2">
          {BATCH_PERIODS.map((p) => (
            <ToggleLink key={p} href={href(p, granularity)} active={p === period} size="default">
              {p === "whole" ? "Whole batch" : p}
            </ToggleLink>
          ))}
        </nav>
        <GranularitySelect
          value={granularity}
          options={GRANULARITIES.map((g) => {
            const available = isAvailable(g, to - from);
            const size = g === "auto" ? `Auto (${autoBucket(to - from)})` : g;
            return {
              value: g,
              label: available ? size : `${size} · too fine for this period`,
              disabled: !available,
              href: href(period, g),
            };
          })}
        />
        {note !== null && <p className="w-full text-label text-muted-foreground">{note}</p>}
      </div>
      <div className="grid gap-6">
        {charts.map(({ metric, rows, emptyMessage }) => (
          <Card key={metric}>
            <CardHeader>
              <CardTitle>
                {METRIC_INFO[metric].label} ({METRIC_INFO[metric].unit})
              </CardTitle>
            </CardHeader>
            <CardContent>
              <MetricChart
                metric={metric}
                points={breakGaps(toBucketPoints(rows))}
                from={from}
                to={to}
                yeastRange={metric === "temperature_c" ? range : undefined}
                emptyMessage={emptyMessage}
                legendBeside
              />
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="mt-6">
        <BatchYeast batch={batch} strain={strain} />
        {range && <BatchNotes notes={batch.notes} range={range} ambient={device?.kind === "ambient"} />}
      </div>
      {batch.metrics.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-heading">Summary</h2>
          <BatchSummaryTable metrics={batch.metrics} now={now} />
        </section>
      )}
    </>
  );
}
