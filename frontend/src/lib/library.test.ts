import { describe, expect, it } from "vitest";

import type { Hop, Yeast } from "./api/client";
import { filterEntries, hopEntry, yeastEntry } from "./library";
import { formatYeastRange } from "./yeast";

const hop: Hop = {
  id: "lab-hop",
  name: "Lab Hop",
  aliases: ["LH 1", "Labby"],
  origin: "Germany",
  purpose: "dual",
  alpha_acid_min_pct: 11,
  alpha_acid_max_pct: 13,
  beta_acid_min_pct: 3.5,
  beta_acid_max_pct: 4.5,
  total_oil_min_ml_per_100g: 2.2,
  total_oil_max_ml_per_100g: 2.8,
  aroma_tags: ["citrus", "pine"],
  best_for: ["American IPA"],
  notes: "Bright.",
  substitutes: ["Other Hop"],
  source_url: "https://www.example.com/hop",
  source_checked_on: "2026-12-19",
};

const yeast: Yeast = {
  id: "lab-s1",
  producer: "Lab",
  product_id: "S1",
  name: "Lab Strain",
  type: "ale",
  form: "dry",
  temperature_min_c: 18,
  temperature_max_c: 22,
  attenuation_min_pct: 70,
  attenuation_max_pct: 75,
  flocculation: "medium low",
  alcohol_tolerance_min_pct: 15,
  alcohol_tolerance_max_pct: null,
  pof: false,
  sta1: true,
  notes: "Clean.",
  best_for: ["Pale Ale"],
  source_url: "https://example.com/strain",
  source_checked_on: "2026-11-29",
};

const facts = (entry: { facts: { label: string; value: string }[] }) =>
  entry.facts.map((f) => [f.label, f.value]);

describe("hopEntry", () => {
  it("lists a hop's numbers in order and names the source by its host", () => {
    const entry = hopEntry(hop);
    expect(facts(entry)).toEqual([
      ["Origin", "Germany"],
      ["Purpose", "Dual purpose"],
      ["Alpha acid", "11–13 %"],
      ["Beta acid", "3.5–4.5 %"],
      ["Total oil", "2.2–2.8 ml/100 g"],
      ["Aroma", "citrus, pine"],
      ["Also known as", "LH 1, Labby"],
      ["Substitutes", "Other Hop"],
    ]);
    expect(entry).toMatchObject({
      id: "lab-hop",
      name: "Lab Hop",
      notes: "Bright.",
      styles: ["American IPA"],
      sourceUrl: "https://www.example.com/hop",
      sourceLabel: "example.com",
    });
  });

  it("collapses a single value and leaves out what the source does not give", () => {
    const entry = hopEntry({
      ...hop,
      alpha_acid_max_pct: 11,
      beta_acid_min_pct: null,
      beta_acid_max_pct: null,
      total_oil_min_ml_per_100g: null,
      total_oil_max_ml_per_100g: null,
      aliases: [],
      substitutes: [],
    });
    expect(facts(entry)).toEqual([
      ["Origin", "Germany"],
      ["Purpose", "Dual purpose"],
      ["Alpha acid", "11 %"],
      ["Aroma", "citrus, pine"],
    ]);
  });
});

describe("yeastEntry", () => {
  it("lists a strain's numbers with labels, not raw values", () => {
    const entry = yeastEntry(yeast);
    expect(facts(entry)).toEqual([
      ["Producer", "Lab"],
      ["Type", "Ale"],
      ["Form", "Dry"],
      ["Temperature", formatYeastRange({ min: 18, max: 22 })],
      ["Attenuation", "70–75 %"],
      ["Flocculation", "Medium low"],
      ["Alcohol tolerance", "15 % or more"],
      ["POF", "No"],
      ["STA1", "Yes"],
    ]);
    expect(entry).toMatchObject({ styles: ["Pale Ale"], sourceLabel: "Lab" });
  });

  it("leaves out what the producer does not state", () => {
    const entry = yeastEntry({
      ...yeast,
      flocculation: null,
      alcohol_tolerance_min_pct: null,
      pof: null,
      sta1: null,
    });
    expect(entry.facts.map((f) => f.label)).toEqual(["Producer", "Type", "Form", "Temperature", "Attenuation"]);
  });
});

describe("filterEntries", () => {
  const entries = [
    hopEntry({ ...hop, id: "citra", name: "Citra", aliases: ["HBC 394"], best_for: ["American IPA"] }),
    hopEntry({ ...hop, id: "saaz", name: "Saaz", aliases: [], aroma_tags: ["spice"], best_for: ["Märzen"] }),
    yeastEntry({ ...yeast, id: "k-97", product_id: "TF-6", name: "SafAle K-97", best_for: ["Kölsch"] }),
  ];

  it.each([
    ["a blank query", "  ", ["citra", "saaz", "k-97"]],
    ["a name", "saa", ["saaz"]],
    ["a hop's alias", "hbc 394", ["citra"]],
    ["a yeast's product id", "tf-6", ["k-97"]],
    ["a style", "ipa", ["citra"]],
    ["an aroma tag", "pine", ["citra"]],
    ["an accented style typed plain", "kolsch", ["k-97"]],
    ["capitals and no accent", "MARZEN", ["saaz"]],
    ["spaces around the query", "  citra ", ["citra"]],
    ["no match", "zzz", []],
  ])("narrows by %s", (_, query, ids) => {
    expect(filterEntries(entries, query).map((e) => e.id)).toEqual(ids);
  });
});
