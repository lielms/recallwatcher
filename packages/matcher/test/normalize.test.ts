import { describe, it, expect } from "vitest";
import { normalizeUpc, normalizeLot, normalizeBrand } from "../src/normalize";

describe("normalizeUpc", () => {
  it("strips spaces and hyphens", () => {
    expect(normalizeUpc("0 12345 67890 5")).toBe("12345678905");
    expect(normalizeUpc("012345-678905")).toBe("12345678905");
  });

  it("strips leading zeros so EAN-13 and UPC-A compare equal", () => {
    expect(normalizeUpc("0012345678905")).toBe(normalizeUpc("012345678905"));
  });

  it("returns null for empty, non-numeric, too short, or all-zero values", () => {
    for (const bad of ["", "   ", "abc", "123", "1234567", "000000000000"]) {
      expect(normalizeUpc(bad)).toBeNull();
    }
  });

  it("returns null for null", () => {
    expect(normalizeUpc(null)).toBeNull();
  });
});

describe("normalizeLot", () => {
  it("uppercases and strips separators", () => {
    expect(normalizeLot("l23-456 a")).toBe("L23456A");
  });

  it("treats placeholders and junk as unknown (null)", () => {
    for (const bad of ["N/A", "n.a.", "none", "Unknown", "TBD", "No lot", "???", "  ", ""]) {
      expect(normalizeLot(bad)).toBeNull();
    }
  });

  it("keeps a real lot that merely starts like a placeholder", () => {
    expect(normalizeLot("NA123")).toBe("NA123");
  });

  it("returns null for null", () => {
    expect(normalizeLot(null)).toBeNull();
  });
});

describe("normalizeBrand", () => {
  it("ignores case, apostrophes and curly apostrophes", () => {
    expect(normalizeBrand("ANNIE'S")).toBe("annies");
    expect(normalizeBrand("Annie’s")).toBe("annies");
  });

  it("strips accents and turns hyphens into spaces", () => {
    expect(normalizeBrand("Häagen-Dazs")).toBe("haagen dazs");
  });

  it("returns null for empty or null", () => {
    expect(normalizeBrand("  ")).toBeNull();
    expect(normalizeBrand(null)).toBeNull();
  });
});