import { describe, expect, it } from "vitest";

import {
  baseTitle,
  editionAliasKey,
  isExactEditionMatch,
  isSteamMatchFresh,
  normalizeEditionTitle,
  normalizeSteamPackageTitle,
  SteamDealMatchSchema,
  SteamEditionLookupSchema,
  SteamLookupStatusSchema,
  SteamMatchSchema,
  SteamQuoteSchema,
} from "../edition-match";

describe("Steam lookup states", () => {
  it.each(["matched", "pending", "failed", "none"])("accepts %s", (status) => {
    expect(SteamLookupStatusSchema.parse(status)).toBe(status);
  });

  it("rejects unknown states", () => {
    expect(SteamLookupStatusSchema.safeParse("timeout").success).toBe(false);
    expect(SteamLookupStatusSchema.safeParse(null).success).toBe(false);
  });

  it.each(["pending", "failed", "none"])(
    "keeps an identity-free %s response",
    (status) => {
      expect(
        SteamEditionLookupSchema.parse({ steamLookupStatus: status }),
      ).toEqual({ steamLookupStatus: status });
    },
  );

  it("preserves a matched package and requires a lookup status", () => {
    const result = {
      steamLookupStatus: "matched",
      steamMatch: {
        matchedBy: "edition-package",
        steamAppId: 730,
        packageId: 1001,
        baseTitle: "Base game",
      },
    };
    expect(SteamEditionLookupSchema.parse(result)).toEqual(result);
    expect(
      SteamEditionLookupSchema.safeParse({ steamMatch: result.steamMatch })
        .success,
    ).toBe(false);
  });
});

describe("normalizeEditionTitle", () => {
  it("strips punctuation, trademarks and standalone articles", () => {
    expect(
      normalizeEditionTitle(
        "  The   Witcher® 3:Wild Hunt™ — Complete Edition ",
      ),
    ).toBe("witcher 3 wild hunt complete edition");
    expect(normalizeEditionTitle("Baldur’s Gate™ 3")).toBe("baldurs gate 3");
    expect(normalizeEditionTitle("Theater of the Night")).toBe(
      "theater of night",
    );
  });

  it.each(["Deluxe", "Gold", "Ultimate", "Definitive", "Complete", "GOTY"])(
    "retains the %s edition label",
    (edition) => {
      expect(normalizeEditionTitle(`Example (${edition})`)).toBe(
        `example ${edition.toLowerCase()}`,
      );
    },
  );

  it("retains the full Game of the Year label after article removal", () => {
    expect(normalizeEditionTitle("Example: Game of the Year Edition")).toBe(
      "example game of year edition",
    );
  });
});

describe("baseTitle", () => {
  it.each([
    "deluxe edition",
    "gold",
    "ultimate edition",
    "definitive edition",
    "complete",
    "game of year edition",
    "goty",
    "premium edition",
    "legendary",
    "standard edition",
    "digital deluxe edition",
    "edition",
  ])("removes the trailing %s label", (label) => {
    expect(baseTitle(`need for speed heat ${label}`)).toBe(
      "need for speed heat",
    );
  });

  it("preserves words within the base title", () => {
    expect(baseTitle("ultimate chicken horse deluxe edition")).toBe(
      "ultimate chicken horse",
    );
    expect(baseTitle("ultimate chicken horse")).toBe("ultimate chicken horse");
  });
});

describe("normalizeSteamPackageTitle", () => {
  it("removes a trailing USD price and ignores trademarks", () => {
    expect(
      normalizeSteamPackageTitle(
        "Need for Speed™ Heat Deluxe Edition - $69.99",
      ),
    ).toBe("need for speed heat deluxe edition");
    expect(normalizeSteamPackageTitle("Example® Edition - $1,299.99")).toBe(
      "example edition",
    );
    expect(normalizeSteamPackageTitle("Example - $5.00 Bonus Edition")).toBe(
      "example 5 00 bonus edition",
    );
  });

  it.each(["Deluxe", "Standard", "Ultimate"])(
    "matches a %s package only to the same edition",
    (edition) => {
      const packageTitle = normalizeSteamPackageTitle(
        `Need for Speed™ Heat ${edition} Edition - $69.99`,
      );
      expect(
        ["Deluxe", "Standard", "Ultimate"].filter(
          (offerEdition) =>
            normalizeEditionTitle(
              `Need for Speed Heat ${offerEdition} Edition`,
            ) === packageTitle,
        ),
      ).toEqual([edition]);
    },
  );
});

describe("isExactEditionMatch", () => {
  it("accepts the same edition with different punctuation and case", () => {
    expect(
      isExactEditionMatch("The Example™: Deluxe", "EXAMPLE – Deluxe"),
    ).toBe(true);
  });

  it("requires all edition words to match", () => {
    expect(isExactEditionMatch("Example", "Example Deluxe")).toBe(false);
    expect(isExactEditionMatch("Example Deluxe", "Example Gold")).toBe(false);
    expect(
      isExactEditionMatch("Example GOTY", "Example Game of the Year"),
    ).toBe(false);
  });

  it("rejects titles with no words left", () => {
    expect(isExactEditionMatch("The®", "™")).toBe(false);
  });
});

describe("SteamMatchSchema", () => {
  it("accepts a title match with a confirmed free price", () => {
    expect(
      SteamMatchSchema.safeParse({
        steamAppId: 730,
        price: 0,
        matchedBy: "title",
      }).success,
    ).toBe(true);
  });

  it("preserves the package identity and USD price of an edition match", () => {
    const match = {
      steamAppId: 1222680,
      packageId: 432906,
      price: 69.99,
      matchedBy: "edition-package",
    };
    expect(SteamMatchSchema.parse(match)).toEqual(match);
  });

  it("rejects an unknown price or match method", () => {
    expect(
      SteamMatchSchema.safeParse({
        steamAppId: 730,
        price: null,
        matchedBy: "title",
      }).success,
    ).toBe(false);
    expect(
      SteamMatchSchema.safeParse({
        steamAppId: 730,
        price: 10,
        matchedBy: "fuzzy",
      }).success,
    ).toBe(false);
  });
});

describe("isSteamMatchFresh", () => {
  const now = 1_000_000_000;
  it("accepts a match checked within 15 minutes", () => {
    expect(isSteamMatchFresh({ checkedAt: now - 15 * 60_000 }, now)).toBe(true);
  });
  it("rejects an older or undated match", () => {
    expect(isSteamMatchFresh({ checkedAt: now - 15 * 60_000 - 1 }, now)).toBe(
      false,
    );
    expect(isSteamMatchFresh({}, now)).toBe(false);
    expect(isSteamMatchFresh(undefined, now)).toBe(false);
  });
});

describe("SteamQuoteSchema", () => {
  it.each([
    { status: "ok", price: 0, checkedAt: 1234 },
    { status: "no-price", checkedAt: 1234 },
    { status: "unavailable", checkedAt: 1234 },
  ])("keeps the upstream check time for $status", (quote) => {
    expect(SteamQuoteSchema.parse(quote)).toEqual(quote);
  });

  it("requires a read time and a price for successful quotes", () => {
    expect(
      SteamQuoteSchema.safeParse({ status: "ok", price: 10 }).success,
    ).toBe(false);
    expect(
      SteamQuoteSchema.safeParse({ status: "ok", checkedAt: 1234 }).success,
    ).toBe(false);
  });
});

describe("SteamDealMatchSchema", () => {
  it("requires the base title for package matches before or after the price arrives", () => {
    const mapping = {
      matchedBy: "edition-package",
      steamAppId: 730,
      packageId: 432906,
    };
    expect(SteamDealMatchSchema.safeParse(mapping).success).toBe(false);
    expect(
      SteamDealMatchSchema.parse({ ...mapping, baseTitle: "Base game" }),
    ).toEqual({
      ...mapping,
      baseTitle: "Base game",
    });
    const match = {
      ...mapping,
      baseTitle: "Base game",
      quote: { status: "unavailable", checkedAt: 1234 },
    };
    expect(SteamDealMatchSchema.parse(match)).toEqual(match);
  });
});

describe("editionAliasKey", () => {
  it("treats Deluxe, Deluxe Edition and Digital Deluxe Edition as one", () => {
    const keys = [
      "Hogwarts Legacy: Deluxe Edition",
      "Hogwarts Legacy Digital Deluxe Edition",
      "Hogwarts Legacy Deluxe",
    ].map((title) => editionAliasKey(normalizeEditionTitle(title)));
    expect(new Set(keys).size).toBe(1);
  });
  it("keeps different editions apart", () => {
    expect(
      editionAliasKey(normalizeEditionTitle("Back 4 Blood: Ultimate Edition")),
    ).not.toBe(
      editionAliasKey(normalizeEditionTitle("Back 4 Blood: Deluxe Edition")),
    );
  });
});
