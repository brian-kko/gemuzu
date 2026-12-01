import { describe, expect, it } from "vitest";

import {
  CLOCK_SKEW_TOLERANCE_MS,
  needsBaseGameTargetConfirmation,
  priceFreshness,
} from "../price-freshness";

const start = Date.parse("2026-12-01T12:00:00Z");
const reads = {
  offersCheckedAt: new Date(start).toISOString(),
  steamCheckedAt: new Date(start).toISOString(),
};

describe("priceFreshness", () => {
  it("expires the original upstream reads after five minutes", () => {
    expect(priceFreshness(reads, start + 299_000)).toEqual({
      live: true,
      steam: true,
      comparison: true,
    });
    expect(priceFreshness(reads, start + 301_000)).toEqual({
      live: false,
      steam: false,
      comparison: false,
    });
    expect(priceFreshness(reads, start + 300_000).live).toBe(false);
  });

  it("requires both reads for a comparison, but only offers for a live retailer price", () => {
    expect(
      priceFreshness({ ...reads, steamCheckedAt: start - 300_000 }, start),
    ).toEqual({
      live: true,
      steam: false,
      comparison: false,
    });
    expect(
      priceFreshness({ ...reads, offersCheckedAt: start - 300_000 }, start),
    ).toEqual({
      live: false,
      steam: true,
      comparison: false,
    });
  });

  it("accepts reads up to two minutes ahead of a slow device clock", () => {
    expect(priceFreshness(reads, start - 90_000)).toEqual({
      live: true,
      steam: true,
      comparison: true,
    });
    expect(priceFreshness(reads, start - 121_000).live).toBe(false);
  });

  it("fails closed on missing, invalid or far-future timestamps", () => {
    for (const invalid of [undefined, null, "invalid", start + 121_000]) {
      expect(
        priceFreshness(
          { offersCheckedAt: invalid, steamCheckedAt: invalid },
          start,
        ),
      ).toEqual({
        live: false,
        steam: false,
        comparison: false,
      });
    }
    expect(priceFreshness(undefined, start).live).toBe(false);
  });
});

it("tolerates two minutes of clock skew", () => {
  expect(CLOCK_SKEW_TOLERANCE_MS).toBe(120_000);
});

describe("needsBaseGameTargetConfirmation", () => {
  it("recognizes saved edition watches whose live title is the base game", () => {
    expect(
      needsBaseGameTargetConfirmation("Example™ Deluxe Edition", "Example"),
    ).toBe(true);
    expect(
      needsBaseGameTargetConfirmation(
        "Example Digital Deluxe Edition",
        "Example",
      ),
    ).toBe(true);
  });

  it("stops requiring confirmation once the saved title is the base title", () => {
    expect(needsBaseGameTargetConfirmation("Example", "Example")).toBe(false);
  });

  it("keeps matching editions, unrelated titles and unavailable titles unchanged", () => {
    for (const verified of [
      "Example Deluxe Edition",
      "Different Game",
      undefined,
    ]) {
      expect(
        needsBaseGameTargetConfirmation("Example Deluxe Edition", verified),
      ).toBe(false);
    }
    expect(
      needsBaseGameTargetConfirmation(
        "Ultimate Chicken Horse",
        "Ultimate Chicken Horse",
      ),
    ).toBe(false);
  });
});
