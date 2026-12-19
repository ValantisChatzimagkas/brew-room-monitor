import type { FermentableType, RecipeDetail } from "@/lib/api/client";
import { formatValue } from "./metrics";

export const FERMENTABLE_TYPE_LABEL: Record<FermentableType, string> = {
  "dry extract": "Dry extract",
  extract: "Extract",
  grain: "Grain",
  sugar: "Sugar",
  fruit: "Fruit",
  juice: "Juice",
  honey: "Honey",
  other: "Other",
};

/** A recipe's computed numbers as shown, in the order brewers read them. */
export function formatRecipeNumbers(numbers: RecipeDetail["numbers"]): { label: string; value: string }[] {
  return [
    { label: "OG", value: formatValue("specific_gravity", numbers.original_gravity) },
    { label: "FG", value: formatValue("specific_gravity", numbers.final_gravity) },
    { label: "ABV", value: `${numbers.abv_pct.toFixed(1)} %` },
    { label: "IBU", value: numbers.ibu.toFixed(0) },
    { label: "Colour", value: `${numbers.color_srm.toFixed(1)} SRM` },
  ];
}

/** A recipe's own value, to at most 2 decimals: a converted one (5 gal in L) has many more. */
export function formatInput(value: number): string {
  return String(Math.round(value * 100) / 100);
}

/** An ingredient's weight: grams to one decimal below 1 kg, else kilograms. */
export function formatAmount(amount_g: number): string {
  const grams = Math.round(amount_g * 10) / 10; // rounded first: 999.96 g is 1 kg
  if (grams < 1000) return `${grams} g`;
  return `${(amount_g / 1000).toFixed(2)} kg`;
}
