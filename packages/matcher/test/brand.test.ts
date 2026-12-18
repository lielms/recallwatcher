import { describe, it, expect } from "vitest";
import { matchItemToRecall, tokenize } from "../src";
import type { MatcherItem, MatcherRecall } from "../src";

// A mooncake item; the brand lives in the recall's description, not its brand list.
const item = (o: Partial<MatcherItem> = {}): MatcherItem => ({
  name: "Mini Moon Cake",
  brand: "Koi Palace",
  upc: null,
  lotCode: null,
  expirationDate: null,
  ...o,
});

// Shaped like a real openFDA record: the "brand" is the recalling firm, not the product brand.
const recall = (o: Partial<MatcherRecall> = {}): MatcherRecall => ({
  brandNames: ["Magic Gourmet Trading Inc"],
  productTokens: tokenize("Koi Palace Mini Moon Cake: Single Box - Mini Oolong Tea Paste"),
  upcs: [],
  lotCodes: [],
  bestByDates: [],
  ...o,
});

describe("brand named in the product description", () => {
  // The common openFDA case: the brand only appears in the description text.
  it("matches when all the brand's tokens appear in the description", () => {
    const r = matchItemToRecall(item(), recall());
    expect(r.tier).toBe("possible");
    const brandReason = r.reasons.find((x) => x.code === "BRAND_MATCH");
    expect(brandReason?.detail).toContain("description");
  });

  // A partial brand mention is not enough.
  it("needs every token of a multi-word brand", () => {
    const r = matchItemToRecall(item({ brand: "Koi Garden" }), recall());
    expect(r.tier).toBe("none");
  });

  // A brand that tokenizes to nothing (like "365") must not match everything.
  it("never matches on an empty set of brand tokens", () => {
    const r = matchItemToRecall(
      item({ name: "Creamy Peanut Butter 16 oz", brand: "365" }),
      recall({
        brandNames: ["Whole Foods Market"],
        productTokens: tokenize("365 Creamy Peanut Butter"),
      }),
    );
    expect(r.tier).toBe("none");
  });
});