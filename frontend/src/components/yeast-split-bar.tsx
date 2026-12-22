import type { YeastFit } from "@/lib/api/client";
import { formatDuration } from "@/lib/time";
import { yeastSplit } from "@/lib/yeast";

const SEGMENT_CLASS = { below: "bg-out-of-range", inside: "bg-yeast-range", above: "bg-out-of-range" } as const;

/**
 * Time below / inside / above the yeast range as one proportional bar. The meaning is in the labelled
 * durations under it, never in colour alone. Covers the whole batch: `yeast_fit` ignores the chart's period.
 */
export function YeastSplitBar({ fit, ended }: { fit: YeastFit; ended: boolean }) {
  const items = yeastSplit(fit);
  if (items.every((item) => item.seconds === 0)) {
    return (
      <p className="text-label text-muted-foreground">
        {ended ? "Not enough temperature readings in this batch to measure" : "Appears as the device sends more readings"}
      </p>
    );
  }
  return (
    <div>
      <p className="mb-1 text-label text-muted-foreground">Whole batch</p>
      <div aria-hidden className="flex h-3 overflow-hidden rounded-full bg-muted">
        {items.map((item) => (
          <div key={item.label} className={SEGMENT_CLASS[item.label]} style={{ width: `${item.share * 100}%` }} />
        ))}
      </div>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-label tabular-nums">
        {items.map((item) => (
          <span key={item.label} className={item.flagged ? "font-medium text-out-of-range" : undefined}>
            {formatDuration(item.seconds)} {item.label}
          </span>
        ))}
      </p>
    </div>
  );
}
