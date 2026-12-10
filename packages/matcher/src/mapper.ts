import type { MatcherRecall } from "./types";

/** The subset of a NormalizedRecall row the matcher needs (a Prisma row satisfies this). */
export interface NormalizedRecallRow {
  brandNames: string[];
  productTokens: string[];
  upcs: string[];
  lotCodes: string[];
  bestByDates: Date[];
  announcedAt: Date;
}

// Maps a row to matcher input: copies lists, converts dates to ISO strings, drops invalid dates.
export function toMatcherRecall(row: NormalizedRecallRow): MatcherRecall {
  return {
    brandNames: [...row.brandNames],
    productTokens: [...row.productTokens],
    upcs: [...row.upcs],
    lotCodes: [...row.lotCodes],
    bestByDates: row.bestByDates
      .filter((d) => !Number.isNaN(d.getTime()))
      .map((d) => d.toISOString().slice(0, 10)),
    announcedAt: Number.isNaN(row.announcedAt.getTime())
      ? null
      : row.announcedAt.toISOString(),
  };
}