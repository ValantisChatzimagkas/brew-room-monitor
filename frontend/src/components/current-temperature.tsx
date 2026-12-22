import { StatTile } from "@/components/stat-tile";
import type { BatchDetail } from "@/lib/api/client";
import { METRIC_INFO, splitValue } from "@/lib/metrics";
import { formatAge } from "@/lib/time";
import { formatYeastRange, yeastRange } from "@/lib/yeast";

/** A batch's newest temperature with its age, beside the yeast range. Renders as siblings, for the caller's flex row. */
export function CurrentTemperature({ batch, now }: { batch: BatchDetail; now: Date }) {
  const temperature = batch.metrics.find((m) => m.metric === "temperature_c");
  const range = yeastRange(batch);
  return (
    <>
      {temperature === undefined ? (
        <p className="text-label text-muted-foreground">No temperature reading yet</p>
      ) : (
        <dl>
          <StatTile
            label={METRIC_INFO.temperature_c.label}
            {...splitValue("temperature_c", temperature.latest_value)}
            caption={formatAge(new Date(temperature.latest_recorded_at), now)}
          />
        </dl>
      )}
      {range !== null && <p className="text-label text-muted-foreground">Yeast range {formatYeastRange(range)}</p>}
    </>
  );
}
