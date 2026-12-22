import type { BatchDetail, TemperatureNote, Yeast, YeastFit } from "@/lib/api/client";
import { formatValue } from "./metrics";
import { NO_RECENT_DATA } from "./status";
import { formatDuration, isStale } from "./time";

type YeastSplitItem = { label: "below" | "inside" | "above"; seconds: number; flagged: boolean; share: number };

/** Time a batch's readings spent against its yeast range, in display order; any time outside it is flagged. `share` is the fraction of the counted time. */
export function yeastSplit(fit: YeastFit): YeastSplitItem[] {
  const total = fit.below_s + fit.inside_s + fit.above_s;
  const share = (seconds: number) => (total > 0 ? seconds / total : 0);
  return [
    { label: "below", seconds: fit.below_s, flagged: fit.below_s > 0, share: share(fit.below_s) },
    { label: "inside", seconds: fit.inside_s, flagged: false, share: share(fit.inside_s) },
    { label: "above", seconds: fit.above_s, flagged: fit.above_s > 0, share: share(fit.above_s) },
  ];
}

export type YeastRange = { min: number; max: number };

export function yeastRange(
  batch: Pick<BatchDetail, "yeast_min_temperature_c" | "yeast_max_temperature_c">,
): YeastRange | null {
  // Optional in the generated type (the fields have defaults), though the API always sends them.
  const min = batch.yeast_min_temperature_c ?? null;
  const max = batch.yeast_max_temperature_c ?? null;
  return min !== null && max !== null ? { min, max } : null;
}

export function formatYeastRange(range: YeastRange): string {
  return `${formatValue("temperature_c", range.min)} – ${formatValue("temperature_c", range.max)}`;
}

/** Bounds count as inside, as in the backend's `yeast_fit`. */
export function yeastPosition(value: number, range: YeastRange): "below" | "inside" | "above" {
  if (value < range.min) return "below";
  if (value > range.max) return "above";
  return "inside";
}

export type YeastStatus = "in_range" | "too_warm" | "too_cold" | "no_recent_data";

export const YEAST_STATUS_LABEL: Record<YeastStatus, string> = {
  in_range: "In range",
  too_warm: "Too warm",
  too_cold: "Too cold",
  no_recent_data: NO_RECENT_DATA,
};

const STATUS_BY_POSITION = { below: "too_cold", inside: "in_range", above: "too_warm" } as const;

/**
 * Where a running batch's newest temperature reading sits against its yeast range; `null` for an ended batch or
 * one without a range. Bounds and staleness reuse `yeastPosition` and `isStale`, so the status agrees with the
 * batch's split and the Dashboard. A missing or stale reading wins over its position.
 */
export function yeastStatus(
  batch: Pick<BatchDetail, "ended_at" | "yeast_min_temperature_c" | "yeast_max_temperature_c" | "metrics">,
  now: Date,
): YeastStatus | null {
  if (batch.ended_at !== null) return null;
  const range = yeastRange(batch);
  if (range === null) return null;
  const temperature = batch.metrics.find((m) => m.metric === "temperature_c");
  if (temperature === undefined) return "no_recent_data";
  if (isStale([{ recorded_at: temperature.latest_recorded_at }], now)) return "no_recent_data";
  return STATUS_BY_POSITION[yeastPosition(temperature.latest_value, range)];
}

const NEEDS_ATTENTION: ReadonlySet<YeastStatus | null> = new Set(["too_warm", "too_cold", "no_recent_data"]);

/**
 * Items whose status needs attention first, then the rest, each in input order. The issue ranks no severity
 * among the attention words, so none is invented here; a `null` status (no range) never needs attention.
 */
export function byAttention<T extends { status: YeastStatus | null }>(items: readonly T[]): T[] {
  return [
    ...items.filter((item) => NEEDS_ATTENTION.has(item.status)),
    ...items.filter((item) => !NEEDS_ATTENTION.has(item.status)),
  ];
}

/**
 * The brewer-facing wording of a backend temperature note. Fault notes say "may": possibilities, not a
 * diagnosis. No threshold or day number is written here; the numbers come from the note itself.
 */
export function noteText(note: TemperatureNote, range: YeastRange): string {
  const duration = formatDuration(note.duration_s);
  const temp = (value: number) => formatValue("temperature_c", value);
  switch (note.code) {
    case "early_hot":
      return `${duration} at ${temp(range.max + requireDelta(note))} or more early in fermentation, well above the yeast's range. The beer may have strong fruity esters and "hot", solvent-like fusel alcohols; these don't fade with conditioning.`;
    case "early_warm":
      return `${duration} above ${temp(range.max)} early in fermentation. The beer may taste fruitier than intended, possibly a little "hot" (fusel alcohols); these don't fade with conditioning.`;
    case "late_cold":
      return `${duration} below ${temp(range.min)} later in fermentation. It may finish slowly or stall and leave diacetyl (a buttery note); a warm rest near the end helps.`;
    case "sharp_drop":
      return `The temperature dropped ${temp(requireDelta(note))} within ${duration}. Unless you cooled it on purpose, the yeast may go dormant: check that gravity is still falling.`;
    case "late_warm":
      return `${duration} above ${temp(range.max)} late in fermentation. Not a fault: late warmth may help the yeast clean up diacetyl.`;
    case "in_range":
      // Not "the whole time": a reading's span is capped, so a sensor gap is not covered.
      return `Every reading stayed within ${formatYeastRange(range)}.`;
    default: {
      const unknown: never = note.code;
      throw new Error(`Unknown temperature note: ${String(unknown)}`);
    }
  }
}

// The backend always sets delta_c on these codes; a null is a broken contract, not a number to make up.
function requireDelta(note: TemperatureNote): number {
  if (note.delta_c === null) throw new Error(`Temperature note ${note.code} is missing delta_c`);
  return note.delta_c;
}

export const NOTE_CAVEATS: readonly string[] = [
  "These are possibilities, not a diagnosis.",
  "Modest temperature differences often aren't detectable in blind tastings.",
  "Pitch rate, oxygen and yeast strain matter too.",
  "Gravity, not temperature, shows whether fermentation has finished.",
];

export const AMBIENT_CAVEAT =
  "These are room readings: the wort usually runs 2–5 °C warmer than the room in the first days.";

/** What the batch form needs of a catalog strain. */
export type StrainOption = Pick<Yeast, "id" | "name" | "temperature_min_c" | "temperature_max_c">;

/** The batch form's yeast inputs; `yeastId` is `""` when the yeast isn't from the catalog. */
export type YeastFields = { yeastId: string; yeastName: string; yeastMin: string; yeastMax: string };

/** A picked strain fills in the name and range; picking none keeps what is typed. */
export function pickStrain(fields: YeastFields, strain: StrainOption | undefined): YeastFields {
  if (!strain) return { ...fields, yeastId: "" };
  return {
    yeastId: strain.id,
    yeastName: strain.name,
    yeastMin: String(strain.temperature_min_c),
    yeastMax: String(strain.temperature_max_c),
  };
}

/** A renamed yeast is no longer the catalog's strain. Editing the range keeps the link. */
export function renameYeast(fields: YeastFields, yeastName: string): YeastFields {
  return { ...fields, yeastId: "", yeastName };
}

/** A stored strain id the form can select; `""` if the catalog no longer lists it, so the batch still saves. */
export function knownStrainId(strains: readonly StrainOption[], id: string | null | undefined): string {
  return strains.find((s) => s.id === id)?.id ?? "";
}
