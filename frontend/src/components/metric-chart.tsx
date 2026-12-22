"use client";

import { Area, CartesianGrid, ComposedChart, Dot, Line, ReferenceArea, XAxis, YAxis } from "recharts";

import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import type { Metric } from "@/lib/api/client";
import { type BucketPoint, type ChartGap, type ChartPoint, isIsolated } from "@/lib/history";
import { formatValue, METRIC_INFO } from "@/lib/metrics";
import { chartTickFormat } from "@/lib/time";
import { yeastPosition, type YeastRange } from "@/lib/yeast";

const MARKER_SIZE = 5;
const OUT_OF_RANGE_LABEL = { above: "Above yeast range", below: "Below yeast range" } as const;

function ChartLegend({
  label,
  hasRange,
  yeastRange,
  beside,
}: {
  label: string;
  hasRange: boolean;
  yeastRange?: YeastRange;
  beside: boolean;
}) {
  return (
    <ul
      className={`flex flex-wrap gap-x-4 gap-y-1 text-label text-muted-foreground ${beside ? "lg:w-40 lg:flex-none lg:flex-col" : ""}`}
    >
      <li className="flex items-center gap-2">
        <span aria-hidden className="h-0.5 w-4 shrink-0 bg-series" />
        {label}
      </li>
      {hasRange && (
        <li className="flex items-center gap-2">
          <span aria-hidden className="h-2 w-4 shrink-0 bg-series/15" />
          Min–max
        </li>
      )}
      {yeastRange && (
        <>
          <li className="flex items-center gap-2">
            <span aria-hidden className="h-2 w-4 shrink-0 bg-yeast-range" />
            Yeast range
          </li>
          <li className="flex items-center gap-2 text-out-of-range">
            <span aria-hidden>▲</span>
            {OUT_OF_RANGE_LABEL.above}
          </li>
          <li className="flex items-center gap-2 text-out-of-range">
            <span aria-hidden>▼</span>
            {OUT_OF_RANGE_LABEL.below}
          </li>
        </>
      )}
    </ul>
  );
}

/** Times are formatted here, in the browser, so the server's timezone never reaches the HTML. */
export function MetricChart({
  metric,
  points,
  from,
  to,
  yeastRange,
  legendBeside = false,
  emptyMessage = "No readings in this period",
}: {
  metric: Metric;
  points: (ChartPoint | BucketPoint | ChartGap)[];
  from: number;
  to: number;
  yeastRange?: YeastRange;
  /** Legend in a column right of the chart from `lg`; below it otherwise. */
  legendBeside?: boolean;
  emptyMessage?: string;
}) {
  const { label } = METRIC_INFO[metric];
  const config: ChartConfig = {
    value: { label, color: "var(--color-series)" },
    range: { label: "Min–max", color: "var(--color-series)" },
  };
  // Bucketed points carry their min-max; raw readings don't, and get no envelope.
  const hasRange = points.some((p) => "range" in p);
  const position = (value: number) => (yeastRange ? yeastPosition(value, yeastRange) : "inside");

  if (points.length === 0) {
    return (
      <div className="flex h-64 w-full items-center justify-center text-muted-foreground">{emptyMessage}</div>
    );
  }

  return (
    <div className={legendBeside ? "flex flex-col gap-2 lg:flex-row lg:items-start lg:gap-4" : "flex flex-col gap-2"}>
      <ChartContainer config={config} className={`aspect-auto h-64 w-full min-w-0 ${legendBeside ? "lg:flex-1" : ""}`}>
        <ComposedChart data={points} margin={{ left: 8, right: 8 }}>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="time"
            type="number"
            scale="time"
            domain={[from, to]}
            tickFormatter={(t: number) => new Date(t).toLocaleString([], chartTickFormat(to - from))}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            domain={["auto", "auto"]}
            tickFormatter={(v: number) => formatValue(metric, v)}
            tickLine={false}
            axisLine={false}
            width="auto"
          />
          {yeastRange && (
            // extendDomain: the whole band stays visible even when every reading sits inside it.
            <ReferenceArea
              y1={yeastRange.min}
              y2={yeastRange.max}
              ifOverflow="extendDomain"
              fill="var(--color-yeast-range)"
            />
          )}
          <ChartTooltip
            content={
              <ChartTooltipContent
                indicator="line"
                labelFormatter={(_, payload) => {
                  const time: unknown = payload[0]?.payload?.time;
                  return typeof time === "number" ? new Date(time).toLocaleString() : null;
                }}
                formatter={(value) => {
                  if (Array.isArray(value)) {
                    const [low, high]: unknown[] = value;
                    if (typeof low !== "number" || typeof high !== "number") return String(value);
                    return (
                      <span className="text-muted-foreground">
                        Range {formatValue(metric, low)} – {formatValue(metric, high)}
                      </span>
                    );
                  }
                  if (typeof value !== "number") return String(value);
                  const where = position(value);
                  return (
                    <span>
                      {formatValue(metric, value)}
                      {where !== "inside" && <span className="text-out-of-range"> · {OUT_OF_RANGE_LABEL[where]}</span>}
                    </span>
                  );
                }}
              />
            }
          />
          {hasRange && (
            <Area
              dataKey="range"
              type="monotone"
              stroke="none"
              fill="var(--color-range)"
              fillOpacity={0.15}
              isAnimationActive={false}
            />
          )}
          <Line
            dataKey="value"
            name={label}
            type="monotone"
            stroke="var(--color-value)"
            strokeWidth={2}
            dot={({ cx, cy, r, fill, stroke, strokeWidth, value, index }) => {
              if (cx === undefined || cy === undefined || typeof value !== "number") return null;
              const where = position(value);
              if (where !== "inside") {
                // A shape, not only a colour, marks the reading: ▲ above the range, ▼ below it.
                const tip = where === "above" ? cy - MARKER_SIZE : cy + MARKER_SIZE;
                const base = where === "above" ? cy + MARKER_SIZE : cy - MARKER_SIZE;
                return (
                  <path
                    d={`M ${cx} ${tip} L ${cx + MARKER_SIZE} ${base} L ${cx - MARKER_SIZE} ${base} Z`}
                    fill="var(--color-out-of-range)"
                  />
                );
              }
              if (!isIsolated(points, index)) return null;
              return <Dot cx={cx} cy={cy} r={r} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />;
            }}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ChartContainer>
      <ChartLegend label={label} hasRange={hasRange} yeastRange={yeastRange} beside={legendBeside} />
    </div>
  );
}
