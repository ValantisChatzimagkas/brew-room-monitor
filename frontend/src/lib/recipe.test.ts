import { describe, expect, it } from "vitest";

import { formatAmount, formatInput, formatRecipeNumbers } from "./recipe";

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
