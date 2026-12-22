import { describe, it, expect } from "vitest";
import { parseRecallCodes } from "../src/ingest/parseRecallCodes";

const empty = { upcs: [], lotCodes: [], bestByDates: [] };

// Strings are taken from real openFDA food enforcement records.
describe("parseRecallCodes", () => {
  // The UPC lives in the description; the date range in code_info is not exact days.
  it("takes the UPC from the description and ignores a date range", () => {
    expect(
      parseRecallCodes(
        "Fresh Location Edible Peanut Butter Cookie Dough Bites, 4.75 oz cup UPC 850036694694",
        "Fresh by Dates between 11/13/26 to 12/31/26",
      ),
    ).toEqual({ ...empty, upcs: ["850036694694"] });
  });

  // Labelled internal lots, then a comma-separated list of dates.
  it("reads internal lots and a list of best-by dates", () => {
    expect(
      parseRecallCodes(
        "x",
        "Internal Lots: WO0287126S10, WO0292195S10 Customer Lots/Best By: 11/14/2026, 02/13/2027",
      ),
    ).toEqual({
      upcs: [],
      lotCodes: ["WO0287126S10", "WO0292195S10"],
      bestByDates: ["2026-11-14", "2027-02-13"],
    });
  });

  // Some firms print dates as their "lot codes"; they count as dates.
  it("treats a list of dates labelled as lot codes as dates", () => {
    expect(parseRecallCodes("x", "Lot Code:  04/16/2026, 05/11/2026, 05/27/2026.")).toEqual({
      upcs: [],
      lotCodes: [],
      bestByDates: ["2026-04-16", "2026-05-11", "2026-05-27"],
    });
  });

  // Dates separated only by spaces.
  it("reads space-separated dates", () => {
    expect(parseRecallCodes("x", "01/16/2026  02/26/2026  05/08/2026").bestByDates).toEqual([
      "2026-01-16",
      "2026-02-26",
      "2026-05-08",
    ]);
  });

  // A lot with spaces is kept whole, and nothing in it is mistaken for a date.
  it("keeps a lot with spaces and finds no date in it", () => {
    expect(parseRecallCodes("x", "Lot: 977 OCT 17 25 01")).toEqual({
      ...empty,
      lotCodes: ["977 OCT 17 25 01"],
    });
  });

  // "and prior" names a whole range of lots, which we can't list, so we record nothing.
  it("does not turn 'all lots dated X and prior' into exact data", () => {
    expect(
      parseRecallCodes(
        "x",
        "a.) All lot codes dated 10/16/27 and prior  b.) All lot codes dated 10/16/27 and prior",
      ),
    ).toEqual(empty);
  });

  // The simplest labelled lot.
  it("reads a plain lot", () => {
    expect(parseRecallCodes("x", "Lot 55R40")).toEqual({ ...empty, lotCodes: ["55R40"] });
  });

  // Two-digit years are read as 20xx.
  it("reads a lot and a two-digit-year date", () => {
    expect(parseRecallCodes("x", "Lot: C7250047 Best By: 01/31/28")).toEqual({
      ...empty,
      lotCodes: ["C7250047"],
      bestByDates: ["2028-01-31"],
    });
  });

  // A month-only date can't match a specific day, so it is skipped.
  it("ignores month/year-only dates", () => {
    expect(parseRecallCodes("x", "Lot: NFI26265ODP Best By: 09/28")).toEqual({
      ...empty,
      lotCodes: ["NFI26265ODP"],
    });
    expect(parseRecallCodes("x", "Lot 25M12F, expiration date 09/2027")).toEqual({
      ...empty,
      lotCodes: ["25M12F"],
    });
  });

  // "No Code" means there is nothing to extract.
  it("returns nothing for 'No Code'", () => {
    expect(parseRecallCodes("x", "No Code")).toEqual(empty);
  });

  // Month names with a spelled-out date.
  it("reads a lot and a month-name date", () => {
    expect(parseRecallCodes("x", "Lot code 07142026; Best If Used By Jul 14 2028")).toEqual({
      ...empty,
      lotCodes: ["07142026"],
      bestByDates: ["2028-07-14"],
    });
  });

  // A range names many days, so its endpoints must not be listed as exact dates.
  it("ignores best-by ranges", () => {
    expect(parseRecallCodes("x", "Best by: 10/30/2026 to 8/26/2027")).toEqual(empty);
  });

  // An unlabelled code could be anything, so we don't guess.
  it("does not guess at unlabelled lot codes", () => {
    expect(parseRecallCodes("x", "26-259")).toEqual(empty);
  });

  // GTIN counts as a UPC; the unlabelled leading code is not taken as a lot.
  it("reads a GTIN and a date but not the unlabelled lot", () => {
    expect(
      parseRecallCodes(
        "Priano Protein Carbonara Tortelloni, 9 oz. plastic unit GTIN 4069366427872",
        "T9101926 Best if Used By 12/18/2026",
      ),
    ).toEqual({ upcs: ["4069366427872"], lotCodes: [], bestByDates: ["2026-12-18"] });
  });

  // "No lot number" must not produce a lot, while the expiry date still counts.
  it("handles 'No lot number' with an expiry", () => {
    expect(
      parseRecallCodes("ilum Sex Chocolate, UPC 1002448578911", "No lot number, Expires: 12/25/2027"),
    ).toEqual({ upcs: ["1002448578911"], lotCodes: [], bestByDates: ["2027-12-25"] });
  });

  // From the first sample: UPC and lot in code_info, a month/year expiry.
  it("reads UPC and lot from code_info and skips a month/year expiry", () => {
    expect(
      parseRecallCodes("CytoDetox, 1 oz.", "UPC No. 632687615989; Lot No. 30661601, Exp. Date 05/2018."),
    ).toEqual({ upcs: ["632687615989"], lotCodes: ["30661601"], bestByDates: [] });
  });

  // Month name, day, comma, year.
  it("reads a 'Best by Nov 1, 2016' date", () => {
    expect(parseRecallCodes("x", "FG-M1MOT-UW  Best by Nov 1, 2016.").bestByDates).toEqual([
      "2016-11-01",
    ]);
  });

  // A production window written with "through" is a range.
  it("ignores a production window written as a range", () => {
    expect(
      parseRecallCodes(
        "x",
        "The recalled frozen biscuits were produced at C.H. Guenther s Dallas, TX facility between November 1, 2025 through October 31, 2026.",
      ),
    ).toEqual(empty);
  });

  // Impossible dates and look-alike words are rejected.
  it("skips impossible dates and non-month words", () => {
    expect(parseRecallCodes("x", "13/45/2026 02/30/2026 Market 12, 2026").bestByDates).toEqual([]);
  });

  // "UPC 5 bars/carton" is not a UPC, but the 12-digit numbers after it are (constructed example).
  it("keeps bare 12-digit numbers but not 'UPC 5 bars'", () => {
    expect(
      parseRecallCodes("Tractor Wheels UPC 5 bars/carton: 850012345678 10 bars/carton: 850012345685", "").upcs,
    ).toEqual(["850012345678", "850012345685"]);
  });

  // Empty strings are fine.
  it("handles empty input", () => {
    expect(parseRecallCodes("", "")).toEqual(empty);
  });
});