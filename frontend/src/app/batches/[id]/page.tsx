import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AskBatch } from "@/components/ask-batch";
import { AutoRefresh } from "@/components/auto-refresh";
import { BatchCurrentState } from "@/components/batch-current-state";
import { BatchNotes } from "@/components/batch-notes";
import { BatchSummaryTable } from "@/components/batch-summary-table";
import { BatchYeast } from "@/components/batch-yeast";
import { EndBatchForm } from "@/components/end-batch-form";
import { LocalDateTime } from "@/components/local-date-time";
import { MetricChart } from "@/components/metric-chart";
import { ToggleLink } from "@/components/toggle-link";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { findDevice, getApi, listYeasts } from "@/lib/api/client";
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
import { yeastRange, yeastStatus } from "@/lib/yeast";

export default function BatchPage({ params, searchParams }: PageProps<"/batches/[id]">) {
  return (
    <main className="mx-auto w-full max-w-4xl p-6">
      <Link href="/batches" className="mb-4 inline-block text-sm text-muted-foreground hover:underline">
        ← Batches
      </Link>
      <Suspense fallback={<p className="text-muted-foreground">Loading batch…</p>}>
        <BatchDetailView params={params} searchParams={searchParams} />
      </Suspense>
      <AutoRefresh />
    </main>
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
  // A foreign batch answers 404 like a missing one.
  const result = await api.GET("/api/v1/batches/{batch_id}", { params: { path: { batch_id: id } } });
  if (result.response.status === 404) notFound();
  if (result.error) throw new Error("Failed to load data from the API");
  const batch = result.data;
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
  const withRows = results.filter(({ rows }) => rows.length > 0);
  const range = yeastRange(batch) ?? undefined;
  const temperature = batch.metrics.find((m) => m.metric === "temperature_c");

  return (
    <>
      <header className="mb-6">
        <h1 className="text-2xl font-semibold">{batch.name}</h1>
        <p className="text-muted-foreground">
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
        </p>
        <div className="mt-3 flex flex-wrap items-start gap-2">
          <Link href={`/batches/${batch.id}/edit`} className={buttonVariants({ variant: "outline", size: "sm" })}>
            Edit
          </Link>
          {batch.ended_at === null && <EndBatchForm batchId={batch.id} />}
          {batch.ask_available && <AskBatch key={batch.id} batchId={batch.id} />}
        </div>
      </header>
      {batch.ended_at === null && (
        <div className="mb-6">
          <BatchCurrentState
            status={yeastStatus(batch, now)}
            temperature={
              temperature === undefined
                ? null
                : { value: temperature.latest_value, recordedAt: temperature.latest_recorded_at }
            }
            range={yeastRange(batch)}
            ambient={device?.kind === "ambient"}
            now={now}
          />
        </div>
      )}
      <div className="mb-4 flex flex-wrap gap-x-6 gap-y-2">
        <nav aria-label="Period" className="flex gap-2">
          {BATCH_PERIODS.map((p) => (
            <ToggleLink key={p} href={href(p, granularity)} active={p === period}>
              {p === "whole" ? "Whole batch" : p}
            </ToggleLink>
          ))}
        </nav>
        <nav aria-label="Granularity" className="flex gap-2">
          {GRANULARITIES.map((g) =>
            isAvailable(g, to - from) ? (
              <ToggleLink key={g} href={href(period, g)} active={g === granularity}>
                {g === "auto" ? `Auto (${autoBucket(to - from)})` : g}
              </ToggleLink>
            ) : (
              <Button key={g} variant="ghost" size="sm" className="text-muted-foreground" disabled>
                {g}
              </Button>
            ),
          )}
        </nav>
        {note !== null && <p className="w-full text-sm text-muted-foreground">{note}</p>}
      </div>
      {batch.metrics.length === 0 ? (
        <p className="text-muted-foreground">No readings in this batch&apos;s window.</p>
      ) : (
        <>
          {withRows.length === 0 && <p className="text-muted-foreground">No readings in the selected period.</p>}
          <div className="grid gap-6">
            {withRows.map(({ metric, rows }) => (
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
                  />
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      )}
      <div className="mt-6">
        <BatchYeast batch={batch} strain={strain} />
        {range && <BatchNotes notes={batch.notes} range={range} ambient={device?.kind === "ambient"} />}
      </div>
      {batch.metrics.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-lg font-medium">Summary</h2>
          <BatchSummaryTable metrics={batch.metrics} now={now} />
        </section>
      )}
    </>
  );
}
