import { describe, it, expect } from "vitest";
import { matchItemToRecall, tokenize } from "../src";
import type { MatcherItem, MatcherRecall, MatchResult } from "../src";

const ANNOUNCED = "2026-11-20";

// ISO date n days after (negative: before) the announcement date.
const daysAfter = (n: number) =>
  new Date(Date.UTC(2026, 10, 20 + n)).toISOString().slice(0, 10);

// Peanut butter item bought on the announcement day unless overridden.
const item = (o: Partial<MatcherItem> = {}): MatcherItem => ({
  name: "Creamy Peanut Butter 16 oz",
  brand: "Jif",
  upc: null,
  lotCode: null,
  expirationDate: null,
  purchaseDate: daysAfter(0),
  ...o,
});

// Matching recall announced on ANNOUNCED unless overridden.
const recall = (o: Partial<MatcherRecall> = {}): MatcherRecall => ({
  brandNames: ["Jif"],
  productTokens: tokenize("Jif Creamy Peanut Butter"),
  upcs: [],
  lotCodes: [],
  bestByDates: [],
  announcedAt: ANNOUNCED,
  ...o,
});

const codes = (r: MatchResult) => r.reasons.map((x) => x.code);

describe("purchase timing", () => {
  // Buying before the announcement is the normal at-risk case: no change.
  it("leaves a purchase before the announcement alone", () => {
    const r = matchItemToRecall(item({ purchaseDate: daysAfter(-5) }), recall());
    expect(r.tier).toBe("possible");
    expect(codes(r)).not.toContain("PURCHASED_AFTER_RECALL");
  });

  // 19 days after is still below the threshold.
  it("leaves a purchase 19 days after alone", () => {
    const r = matchItemToRecall(item({ purchaseDate: daysAfter(19) }), recall());
    expect(r.tier).toBe("possible");
  });

  // 20 days after drops a possible match to the lowest tier, with an explanation.
  it("lowers a possible match bought 20 days after", () => {
    const r = matchItemToRecall(item({ purchaseDate: daysAfter(20) }), recall());
    expect(r.tier).toBe("unlikely");
    expect(codes(r)).toContain("PURCHASED_AFTER_RECALL");
  });

  // 29 days is the last day it is lowered rather than hidden.
  it("lowers a possible match bought 29 days after", () => {
    const r = matchItemToRecall(item({ purchaseDate: daysAfter(29) }), recall());
    expect(r.tier).toBe("unlikely");
  });

  // 30 days after: no alert at all.
  it("hides a possible match bought 30 days after", () => {
    const r = matchItemToRecall(item({ purchaseDate: daysAfter(30) }), recall());
    expect(r).toEqual({ tier: "none", reasons: [] });
  });

  // The rule also applies to the "lot not listed" tier.
  it("lowers or hides a lot-unlisted match the same way", () => {
    const base = { lotCode: "ZZ999" };
    const r25 = matchItemToRecall(
      item({ ...base, purchaseDate: daysAfter(25) }),
      recall({ lotCodes: ["L100"] }),
    );
    const r30 = matchItemToRecall(
      item({ ...base, purchaseDate: daysAfter(30) }),
      recall({ lotCodes: ["L100"] }),
    );
    expect(r25.tier).toBe("unlikely");
    expect(r30.tier).toBe("none");
  });

  // A lot match is never hidden or lowered by timing, only annotated.
  it("keeps a lot-confirmed match even when bought 45 days after", () => {
    const r = matchItemToRecall(
      item({ lotCode: "L100", purchaseDate: daysAfter(45) }),
      recall({ lotCodes: ["L100"] }),
    );
    expect(r.tier).toBe("confirmed");
    expect(codes(r)).toEqual(expect.arrayContaining(["LOT_MATCH", "PURCHASED_AFTER_RECALL"]));
  });

  // Same for a UPC match.
  it("keeps a UPC-confirmed match even when bought 45 days after", () => {
    const r = matchItemToRecall(
      item({ upc: "051500255162", purchaseDate: daysAfter(45) }),
      recall({ upcs: ["051500255162"] }),
    );
    expect(r.tier).toBe("confirmed");
  });

  // Missing dates mean "unknown", never "exclude".
  it("does nothing when either date is missing", () => {
    expect(matchItemToRecall(item({ purchaseDate: null }), recall()).tier).toBe("possible");
    expect(matchItemToRecall(item(), recall({ announcedAt: null })).tier).toBe("possible");
    expect(matchItemToRecall(item({ purchaseDate: undefined }), recall()).tier).toBe("possible");
  });

  // The explanation states how many days it was, for the UI.
  it("mentions the number of days in the reason", () => {
    const r = matchItemToRecall(item({ purchaseDate: daysAfter(24) }), recall());
    const reason = r.reasons.find((x) => x.code === "PURCHASED_AFTER_RECALL");
    expect(reason?.detail).toContain("24 days");
  });
});