import { describe, expect, it } from "vitest";

import { invalidProps } from "./form";

describe("invalidProps", () => {
  it.each<[string, Parameters<typeof invalidProps>, object]>([
    ["no ids", [], {}],
    ["only falsy ids", [undefined, false, null, ""], {}],
    ["one id", ["name-error"], { "aria-invalid": true, "aria-describedby": "name-error" }],
    [
      "two ids with a falsy one between",
      ["start-error", false, "start-conflict"],
      { "aria-invalid": true, "aria-describedby": "start-error start-conflict" },
    ],
  ])("%s", (_, ids, props) => {
    expect(invalidProps(...ids)).toEqual(props);
  });
});
