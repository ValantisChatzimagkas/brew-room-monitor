import type { Hop, Yeast } from "@/lib/api/client";
import { formatYeastRange } from "./yeast";

/** One catalog entry cut to what the Library renders, for a yeast or a hop alike. */
export type LibraryEntry = {
  id: string;
  name: string;
  facts: { label: string; value: string }[];
  notes: string;
  styles: string[];
  sourceUrl: string;
  sourceLabel: string;
};

const YEAST_TYPE_LABEL: Record<Yeast["type"], string> = { ale: "Ale", lager: "Lager", wheat: "Wheat", kveik: "Kveik" };
const YEAST_FORM_LABEL: Record<Yeast["form"], string> = { dry: "Dry", liquid: "Liquid" };
const FLOCCULATION_LABEL: Record<NonNullable<Yeast["flocculation"]>, string> = {
  "very low": "Very low",
  low: "Low",
  "medium low": "Medium low",
  medium: "Medium",
  "medium high": "Medium high",
  high: "High",
  "very high": "Very high",
};
const HOP_PURPOSE_LABEL: Record<Hop["purpose"], string> = {
  bittering: "Bittering",
  aroma: "Aroma",
  dual: "Dual purpose",
};

function span(min: number, max: number, unit: string): string {
  return min === max ? `${min} ${unit}` : `${min}–${max} ${unit}`;
}

function yesNo(value: boolean | null): string | null {
  return value === null ? null : value ? "Yes" : "No";
}

/** The facts that have a value, in the order given. */
function stated(facts: [label: string, value: string | null][]): LibraryEntry["facts"] {
  return facts.flatMap(([label, value]) => (value ? [{ label, value }] : []));
}

function tolerance({ alcohol_tolerance_min_pct: min, alcohol_tolerance_max_pct: max }: Yeast): string | null {
  if (min === null) return null;
  return max === null ? `${min} % or more` : span(min, max, "%");
}

export function yeastEntry(y: Yeast): LibraryEntry {
  return {
    id: y.id,
    name: y.name,
    facts: stated([
      ["Producer", y.producer],
      ["Type", YEAST_TYPE_LABEL[y.type]],
      ["Form", YEAST_FORM_LABEL[y.form]],
      ["Temperature", formatYeastRange({ min: y.temperature_min_c, max: y.temperature_max_c })],
      ["Attenuation", span(y.attenuation_min_pct, y.attenuation_max_pct, "%")],
      ["Flocculation", y.flocculation === null ? null : FLOCCULATION_LABEL[y.flocculation]],
      ["Alcohol tolerance", tolerance(y)],
      ["POF", yesNo(y.pof)],
      ["STA1", yesNo(y.sta1)],
    ]),
    notes: y.notes,
    styles: y.best_for,
    sourceUrl: y.source_url,
    sourceLabel: y.producer,
  };
}

export function hopEntry(h: Hop): LibraryEntry {
  const { beta_acid_min_pct: betaMin, beta_acid_max_pct: betaMax } = h;
  const { total_oil_min_ml_per_100g: oilMin, total_oil_max_ml_per_100g: oilMax } = h;
  return {
    id: h.id,
    name: h.name,
    facts: stated([
      ["Origin", h.origin],
      ["Purpose", HOP_PURPOSE_LABEL[h.purpose]],
      ["Alpha acid", span(h.alpha_acid_min_pct, h.alpha_acid_max_pct, "%")],
      // The API sends both bounds of a pair or neither.
      ["Beta acid", betaMin === null || betaMax === null ? null : span(betaMin, betaMax, "%")],
      ["Total oil", oilMin === null || oilMax === null ? null : span(oilMin, oilMax, "ml/100 g")],
      ["Aroma", h.aroma_tags.join(", ")],
      ["Also known as", h.aliases.join(", ")],
      ["Substitutes", h.substitutes.join(", ")],
    ]),
    notes: h.notes,
    styles: h.best_for,
    sourceUrl: h.source_url,
    sourceLabel: new URL(h.source_url).hostname.replace(/^www\./, ""),
  };
}
