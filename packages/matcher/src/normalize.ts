/** Shared text cleaning: strip accents and apostrophes, lowercase, collapse punctuation to single spaces. */
export function cleanText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/['’]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function normalizeUpc(raw: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 8) return null;
  const stripped = digits.replace(/^0+/, "");
  return stripped === "" ? null : stripped;
}

const LOT_PLACEHOLDERS = new Set([
  "NA", "NONE", "UNKNOWN", "UNK", "TBD", "NIL", "NULL", "NOLOT",
]);

export function normalizeLot(raw: string | null): string | null {
  if (!raw) return null;
  const lot = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (lot === "" || LOT_PLACEHOLDERS.has(lot)) return null;
  return lot;
}

export function normalizeBrand(raw: string | null): string | null {
  if (!raw) return null;
  const brand = cleanText(raw);
  return brand === "" ? null : brand;
}