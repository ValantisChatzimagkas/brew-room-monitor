import { describe, expect, it } from "vitest";

import { fermentableFacts, formatAmount, formatInput, formatRecipeNumbers, hopFacts } from "./recipe";

describe("formatRecipeNumbers", () => {
  it("rounds each number the way a brewer reads it, in brewing order", () => {
    const numbers = { original_gravity: 1.05249, final_gravity: 1.01261, abv_pct: 5.2361, ibu: 31.6, color_srm: 4.26 };
    expect(formatRecipeNumbers(numbers)).toEqual([
      { label: "OG", value: "1.052 SG" },
      { label: "FG", value: "1.013 SG" },
      { label: "ABV", value: "5.2 %" },
      { label: "IBU", value: "32" },
      { label: "Colour", value: "4.3 SRM" },
    ]);
  });
});

describe("formatAmount", () => {
  it.each([
    [14.17, "14.2 g"],
    [999, "999 g"],
    [999.96, "1.00 kg"],
    [1000, "1.00 kg"],
    [2721.55, "2.72 kg"],
  ])("%d g", (amount_g, shown) => {
    expect(formatAmount(amount_g)).toBe(shown);
  });
});

describe("formatInput", () => {
  it.each([
    [20, "20"],
    [18.92705892, "18.93"],
    [86.95652173913044, "86.96"],
  ])("%d", (value, shown) => {
    expect(formatInput(value)).toBe(shown);
  });
});

describe("ingredient facts", () => {
  it("labels every value of a fermentable, in reading order", () => {
    expect(
      fermentableFacts({ name: "Pale", type: "grain", amount_g: 4500, color_lovibond: 3.456, yield_pct: 80.123 }),
    ).toEqual([
      { label: "Type", value: "Grain" },
      { label: "Amount", value: "4.50 kg" },
      { label: "Colour", value: "3.46 °L" },
      { label: "Yield", value: "80.12 %" },
    ]);
  });

  it("labels every value of a hop addition, in reading order", () => {
    expect(hopFacts({ name: "Goldings", amount_g: 28.35, alpha_acid_pct: 5.5, boil_time_min: 60 })).toEqual([
      { label: "Amount", value: "28.4 g" },
      { label: "Alpha acid", value: "5.5 %" },
      { label: "Boil time", value: "60 min" },
    ]);
  });
});
