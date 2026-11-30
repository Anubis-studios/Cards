import { describe, expect, it } from "vitest";
import { getSafeInternalPath } from "./navigation";

describe("safe internal redirect paths", () => {
  const origin = "https://cards-marketplace-staging.onrender.com";

  it("accepts same-origin paths and preserves query/hash", () => {
    expect(getSafeInternalPath("/orders?tab=open#latest", origin)).toBe("/orders?tab=open#latest");
  });

  it.each([
    "https://attacker.example",
    "//attacker.example/path",
    "///attacker.example/path",
    "/\\\\attacker.example/path",
    "",
    null,
  ])("rejects unsafe destination %s", (destination) => {
    expect(getSafeInternalPath(destination, origin)).toBeNull();
  });

  it("rejects malformed base origins", () => {
    expect(getSafeInternalPath("/shop", "not a URL")).toBeNull();
  });
});
