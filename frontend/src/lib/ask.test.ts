import { describe, expect, it } from "vitest";

import { askHistory, conversationFull, type Exchange, parseAskBody } from "./ask";

const answered: Exchange = { question: "Is it warm?", answer: "A little.", error: null };

describe("askHistory", () => {
  it("leaves out failed and blank exchanges", () => {
    const exchanges = [
      answered,
      { question: "Stopped?", answer: "Half an ans", error: "Couldn't get an answer. Try again." },
      { question: "Silent?", answer: " \n", error: null },
    ];
    expect(askHistory(exchanges)).toEqual([{ question: "Is it warm?", answer: "A little." }]);
  });

  it("cuts an answer to what the API accepts", () => {
    expect(askHistory([{ ...answered, answer: "a".repeat(20001) }])[0].answer).toHaveLength(20000);
    // Never half a character: the API refuses a lone surrogate.
    const split = `${"a".repeat(19999)}🍺`;
    expect(askHistory([{ ...answered, answer: split }])[0].answer).toBe("a".repeat(19999));
  });
});

describe("conversationFull", () => {
  it.each([
    [10, false],
    [11, true],
  ])("with %i answered questions is %s", (count, full) => {
    expect(conversationFull(Array<Exchange>(count).fill(answered))).toBe(full);
  });
});

describe("parseAskBody", () => {
  const turn = { question: "Is it warm?", answer: "A little." };

  it.each([
    null,
    "a question",
    {},
    { question: 1 },
    { question: "q", history: null },
    { question: "q", history: "earlier" },
    { question: "q", history: [null] },
    { question: "q", history: [{ question: "q" }] },
    { question: "q", history: [{ question: "q", answer: 1 }] },
  ])("refuses %j", (body) => {
    expect(parseAskBody(body)).toBeNull();
  });

  it("keeps the question and each turn's two strings only", () => {
    const body = { question: "And now?", history: [{ ...turn, role: "system" }], model: "other" };
    expect(parseAskBody(body)).toEqual({ question: "And now?", history: [turn] });
    expect(parseAskBody({ question: "And now?" })).toEqual({ question: "And now?", history: [] });
  });
});
