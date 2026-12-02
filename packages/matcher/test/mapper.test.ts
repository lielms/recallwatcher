import { describe, it, expect } from "vitest";
import { toMatcherRecall, matchItemToRecall, tokenize } from "../src";

const row = (o = {}) => ({
  brandNames: ["Jif"],
  productTokens: tokenize("Jif Creamy Peanut Butter"),
  upcs: ["051500255162"],
  lotCodes: ["L23456A"],
  bestByDates: [new Date("2026-12-01"), new Date("2026-12-15")],
  ...o,
});

describe("toMatcherRecall", () => {
  it("converts Date values to ISO yyyy-mm-dd strings", () => {
    expect(toMatcherRecall(row()).bestByDates).toEqual(["2026-12-01", "2026-12-15"]);
  });

  it("copies lists instead of aliasing the row's arrays", () => {
    const r = row();
    const mapped = toMatcherRecall(r);
    expect(mapped.brandNames).toEqual(r.brandNames);
    expect(mapped.brandNames).not.toBe(r.brandNames);
    expect(mapped.lotCodes).not.toBe(r.lotCodes);
  });

  it("drops invalid dates instead of throwing", () => {
    const mapped = toMatcherRecall(
      row({ bestByDates: [new Date("not a date"), new Date("2026-12-01")] }),
    );
    expect(mapped.bestByDates).toEqual(["2026-12-01"]);
  });

  it("returns only the fields the matcher needs", () => {
    const fullRow = { ...row(), rawPayload: { big: "blob" }, id: "x" };
    const mapped = toMatcherRecall(fullRow);
    expect(Object.keys(mapped).sort()).toEqual([
      "bestByDates",
      "brandNames",
      "lotCodes",
      "productTokens",
      "upcs",
    ]);
  });

  it("produces input the matcher accepts end to end", () => {
    const result = matchItemToRecall(
      {
        name: "Creamy Peanut Butter 16 oz",
        brand: "Jif",
        upc: null,
        lotCode: null,
        expirationDate: "2026-12-15",
      },
      toMatcherRecall(row()),
    );
    expect(result.tier).toBe("confirmed");
  });
});