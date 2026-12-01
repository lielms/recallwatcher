import { describe, it, expect } from "vitest";
import { matchItemToRecall, tokenize } from "../src";
import type { MatcherItem, MatcherRecall } from "../src";

const item = (o: Partial<MatcherItem> = {}): MatcherItem => ({
  name: "Creamy Peanut Butter 16 oz",
  brand: "Jif",
  upc: null,
  lotCode: null,
  expirationDate: null,
  ...o,
});

const recall = (o: Partial<MatcherRecall> = {}): MatcherRecall => ({
  brandNames: ["Jif"],
  productTokens: tokenize("Jif Creamy Peanut Butter"),
  upcs: [],
  lotCodes: [],
  bestByDates: [],
  ...o,
});

const codes = (r: ReturnType<typeof matchItemToRecall>) =>
  r.reasons.map((x) => x.code);

describe("tokenize", () => {
  it("lowercases, strips punctuation and stopwords", () => {
    expect(tokenize("Mac & Cheese")).toEqual(["mac", "cheese"]);
  });

  it("drops sizes, units and numbers", () => {
    expect(tokenize("Frozen Pizza 12 inch 2-pack 1.5 lb")).toEqual([
      "frozen",
      "pizza",
    ]);
  });

  it("singularizes simple plurals", () => {
    expect(tokenize("Organic Almonds, 16 oz.")).toEqual(["organic", "almond"]);
  });

  it("returns unique tokens in order of appearance", () => {
    expect(tokenize("Peanut peanut Butter")).toEqual(["peanut", "butter"]);
  });
});

describe("confirmed: UPC", () => {
  it("confirms on an exact UPC match even if the name differs", () => {
    const r = matchItemToRecall(
      item({ name: "Something else entirely", brand: "Other", upc: "012345678905" }),
      recall({ upcs: ["012345678905"] }),
    );
    expect(r.tier).toBe("confirmed");
    expect(codes(r)).toContain("UPC_MATCH");
  });

  it("ignores spaces and hyphens in UPCs", () => {
    const r = matchItemToRecall(
      item({ upc: "0 12345 67890 5" }),
      recall({ upcs: ["012345-678905"] }),
    );
    expect(r.tier).toBe("confirmed");
  });

  it("treats EAN-13 with a leading zero as the same as UPC-A", () => {
    const r = matchItemToRecall(
      item({ upc: "0012345678905" }),
      recall({ upcs: ["012345678905"] }),
    );
    expect(r.tier).toBe("confirmed");
  });

  it("a UPC mismatch does not exclude a lot-confirmed match", () => {
    const r = matchItemToRecall(
      item({ upc: "999999999999", lotCode: "L23456A" }),
      recall({ upcs: ["012345678905"], lotCodes: ["L23456A"] }),
    );
    expect(r.tier).toBe("confirmed");
  });
});

describe("confirmed: brand + product + lot/date", () => {
  it("confirms on brand + product + lot match, with all reasons recorded", () => {
    const r = matchItemToRecall(
      item({ lotCode: "L23456A" }),
      recall({ lotCodes: ["L23456A", "L23457A"] }),
    );
    expect(r.tier).toBe("confirmed");
    expect(codes(r)).toEqual(
      expect.arrayContaining(["BRAND_MATCH", "PRODUCT_OVERLAP", "LOT_MATCH"]),
    );
  });

  it("normalizes lot codes (case, spaces, hyphens)", () => {
    const r = matchItemToRecall(
      item({ lotCode: "l23-456 a" }),
      recall({ lotCodes: ["L23456A"] }),
    );
    expect(r.tier).toBe("confirmed");
  });

  it("confirms on brand + product + best-by date match", () => {
    const r = matchItemToRecall(
      item({ expirationDate: "2026-12-01" }),
      recall({ bestByDates: ["2026-11-15", "2026-12-01"] }),
    );
    expect(r.tier).toBe("confirmed");
    expect(codes(r)).toContain("DATE_MATCH");
  });

  it("a lot match alone (different brand) is not an alert", () => {
    const r = matchItemToRecall(
      item({ brand: "Skippy", lotCode: "L23456A" }),
      recall({ lotCodes: ["L23456A"] }),
    );
    expect(r.tier).toBe("none");
  });

  it("matches brand ignoring case, punctuation and accents", () => {
    const r = matchItemToRecall(
      item({ brand: "ANNIE'S", name: "Organic Mac & Cheese", lotCode: "A1" }),
      recall({
        brandNames: ["Annie’s"],
        productTokens: tokenize("Annie’s Organic Mac and Cheese"),
        lotCodes: ["A1"],
      }),
    );
    expect(r.tier).toBe("confirmed");
  });

  it("matches if any one of several recall brand names matches", () => {
    const r = matchItemToRecall(
      item({ lotCode: "L23456A" }),
      recall({ brandNames: ["Acme Foods", "Jif"], lotCodes: ["L23456A"] }),
    );
    expect(r.tier).toBe("confirmed");
  });
});

describe("possible: unknown never means excluded", () => {
  it("possible when neither side has lot info", () => {
    const r = matchItemToRecall(item(), recall());
    expect(r.tier).toBe("possible");
    expect(codes(r)).toContain("LOT_UNKNOWN");
  });

  it("possible when the item has no lot but the recall lists lots", () => {
    const r = matchItemToRecall(item({ lotCode: null }), recall({ lotCodes: ["L1"] }));
    expect(r.tier).toBe("possible");
    expect(codes(r)).toContain("LOT_UNKNOWN");
  });

  it("possible when the item has a lot but the recall lists none", () => {
    const r = matchItemToRecall(item({ lotCode: "L1" }), recall({ lotCodes: [] }));
    expect(r.tier).toBe("possible");
  });

  it("an unparseable item lot (e.g. 'N/A', '???') is unknown, not a mismatch", () => {
    for (const lotCode of ["N/A", "???", "  "]) {
      const r = matchItemToRecall(item({ lotCode }), recall({ lotCodes: ["L1"] }));
      expect(r.tier).toBe("possible");
    }
  });
});

describe("same_product_lot_unlisted", () => {
  it("item lot known, recall lists lots, none match: still shown", () => {
    const r = matchItemToRecall(
      item({ lotCode: "ZZ999" }),
      recall({ lotCodes: ["L23456A"] }),
    );
    expect(r.tier).toBe("same_product_lot_unlisted");
    expect(codes(r)).toContain("LOT_NOT_LISTED");
  });
});

describe("none: no alert", () => {
  it("brand-only match", () => {
    const r = matchItemToRecall(item({ name: "Frozen Pizza" }), recall());
    expect(r.tier).toBe("none");
  });

  it("weak product-name overlap (same brand)", () => {
    const r = matchItemToRecall(
      item({ name: "Peanut Butter Pretzel Bites" }),
      recall(),
    );
    expect(r.tier).toBe("none");
  });

  it("identical product but different brand", () => {
    const r = matchItemToRecall(item({ brand: "Skippy" }), recall());
    expect(r.tier).toBe("none");
  });

  it("item with no brand and no UPC match", () => {
    const r = matchItemToRecall(item({ brand: null }), recall());
    expect(r.tier).toBe("none");
  });
  describe("evidence conflicts and reasons", () => {
    it("a date match confirms even if the item's lot isn't in the listed lots", () => {
      const r = matchItemToRecall(
        item({ lotCode: "ZZ999", expirationDate: "2026-12-01" }),
        recall({ lotCodes: ["L23456A"], bestByDates: ["2026-12-01"] }),
      );
      expect(r.tier).toBe("confirmed");
      expect(codes(r)).toContain("DATE_MATCH");
    });

    it("every reason carries a non-empty detail for the UI", () => {
      const r = matchItemToRecall(
        item({ lotCode: "L23456A" }),
        recall({ lotCodes: ["L23456A"] }),
      );
      expect(r.reasons.length).toBeGreaterThan(0);
      for (const reason of r.reasons) {
        expect(reason.detail.trim().length).toBeGreaterThan(0);
      }
    });
  });
});