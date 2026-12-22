// Parses the free-text fields of an openFDA enforcement record into structured identifiers.
// Conservative by design: only labelled lot codes, exact calendar days, and UPC-like numbers.
// Anything ambiguous (date ranges, "and prior", month/year only, unlabelled codes) is left out;
// the caller keeps the raw text so nothing is lost and the matcher treats it as unknown.

export interface ParsedCodes {
  upcs: string[];
  lotCodes: string[];
  bestByDates: string[]; // ISO yyyy-mm-dd, exact days only
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

// M/D/YYYY or M/D/YY.
const NUM_DATE = String.raw`\d{1,2}\/\d{1,2}\/(?:\d{4}|\d{2})`;
// "Nov 1, 2016", "July 14 2028" (whitelisted month words, so "Market 12, 2026" is not a date).
const NAME_DATE =
  String.raw`\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+\d{1,2},?\s+\d{4}`;
// One date, not glued to other digits or slashes.
const DATE = String.raw`(?<![\d/])(?:${NUM_DATE}|${NAME_DATE})(?![\d/])`;

// Ranges and open-ended phrases: these name many days, so we must not list their endpoints as exact dates.
const RANGE_PATTERNS = [
  new RegExp(String.raw`between\s+${DATE}\s+(?:and|to|through|thru)\s+${DATE}`, "gi"),
  new RegExp(String.raw`${DATE}\s*(?:to|through|thru|until|–|—|-)\s*${DATE}`, "gi"),
  new RegExp(String.raw`${DATE}\s+(?:and|or)\s+(?:prior|earlier|before|later|after)\b`, "gi"),
];

// Builds an ISO day from parts; null if it isn't a real calendar day in 2000-2099.
function toIsoDay(year: number, month: number, day: number): string | null {
  if (year < 2000 || year > 2099) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  const valid =
    d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
  return valid ? d.toISOString().slice(0, 10) : null;
}

// Parses one matched date string; null if it isn't a real calendar day.
function parseDate(raw: string): string | null {
  const num = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);
  if (num) {
    const year = num[3].length === 2 ? 2000 + Number(num[3]) : Number(num[3]);
    return toIsoDay(year, Number(num[1]), Number(num[2]));
  }
  const named = raw.match(/^([a-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})$/i);
  if (named) {
    const month = MONTHS[named[1].slice(0, 3).toLowerCase()];
    return month ? toIsoDay(Number(named[3]), month, Number(named[2])) : null;
  }
  return null;
}

// Exact days mentioned in the text, with ranges removed first.
function extractDates(text: string): string[] {
  let rest = text;
  for (const pattern of RANGE_PATTERNS) rest = rest.replace(pattern, " ");
  const found = [...rest.matchAll(new RegExp(DATE, "gi"))]
    .map((m) => parseDate(m[0]))
    .filter((d): d is string => d !== null);
  return [...new Set(found)];
}

// UPC / GTIN / EAN numbers: labelled 8-14 digit numbers, plus any bare 12-14 digit number.
function extractUpcs(text: string): string[] {
  const labelled = [
    ...text.matchAll(
      /\b(?:UPC|GTIN|EAN)\b[\s:#.\-]*(?:No\b\.?|Number\b|Code\b)?[\s:#.\-]*(\d{8,14})(?![\dA-Za-z])/gi,
    ),
  ].map((m) => m[1]);
  const bare = [...text.matchAll(/(?<![\dA-Za-z])(\d{12,14})(?![\dA-Za-z])/g)].map((m) => m[1]);
  return [...new Set([...labelled, ...bare])];
}

// Where a lot value ends: separators, or the next labelled field.
const LOT_STOP =
  /[;\n]|\.(?:\s|$)|\b(?:best|exp\w*|use|bb|sell|customer|internal|lots?|upc|gtin|item|mfg|manufactur\w*|packed|produced|dated|and|or)\b/i;
const LOT_LABEL = /\blots?\b(?:\s*(?:no\b\.?|number\b|codes?\b|#))?\s*[:#]?/gi;

// Lot codes that follow a "Lot ..." label. Date-like values are dates, not lots.
function extractLots(text: string): string[] {
  const lots: string[] = [];
  for (const m of text.matchAll(LOT_LABEL)) {
    const after = text.slice((m.index ?? 0) + m[0].length).replace(/^[\s:#/\-.]+/, "");
    const stop = after.search(LOT_STOP);
    const value = stop === -1 ? after : after.slice(0, stop);
    for (const piece of value.split(",")) {
      const lot = piece.trim().replace(/^["'(]+|["').]+$/g, "");
      if (lot && lot.length <= 40 && /\d/.test(lot) && !/\d{1,2}\/\d{1,2}\/\d{2,4}/.test(lot)) {
        lots.push(lot);
      }
    }
  }
  return [...new Set(lots)];
}

/** Extracts UPCs, lot codes and exact best-by dates from an openFDA record's text fields. */
export function parseRecallCodes(
  productDescription: string,
  codeInfo: string,
  moreCodeInfo = "",
): ParsedCodes {
  const codes = `${codeInfo}\n${moreCodeInfo}`;
  return {
    upcs: extractUpcs(`${productDescription}\n${codes}`),
    lotCodes: extractLots(codes),
    bestByDates: extractDates(codes),
  };
}