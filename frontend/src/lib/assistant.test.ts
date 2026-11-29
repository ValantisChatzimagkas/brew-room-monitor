import { describe, expect, it } from "vitest";

import { askErrorText, parseAskRequest } from "./assistant";

describe("parseAskRequest", () => {
  it.each([
    ["application/json; charset=utf-8", { question: "hi" }, { question: "hi" }],
    ["text/plain", { question: "hi" }, { status: 415 }],
    ["application/x-www-form-urlencoded", { question: "hi" }, { status: 415 }],
    [null, { question: "hi" }, { status: 415 }],
    ["application/json", { question: 5 }, { status: 422 }],
    ["application/json", {}, { status: 422 }],
  ])("%s %j → %j", (contentType, body, expected) => {
    expect(parseAskRequest(contentType, body)).toEqual(expected);
  });
});

describe("askErrorText", () => {
  it("falls back to a generic text for an unlisted status", () => {
    expect(askErrorText(500)).toBe("The assistant couldn't answer. Try again.");
  });
});
