const STOPWORDS = new Set([
  "a", "an", "and", "the", "of", "with", "in", "for", "to", "by", "from", "or",
]);

const UNITS = new Set([
  "oz", "ounce", "lb", "lbs", "pound", "g", "gram", "kg", "mg", "ml", "l",
  "liter", "fl", "gal", "qt", "pt", "ct", "pk", "pack", "count", "inch",
]);

// Digits alone ("16", "12"), or digits glued to a unit ("16oz", "12ct")
const NUMERIC = /^\d+(oz|lb|lbs|g|kg|mg|ml|l|ct|pk|pack|count|inch|fl)?$/;

function singularize(token: string): string {
  if (
    token.length > 3 &&
    token.endsWith("s") &&
    !token.endsWith("ss") &&
    !token.endsWith("us") &&
    !token.endsWith("is")
  ) {
    return token.slice(0, -1);
  }
  return token;
}

export function tokenize(text: string): string[] {
  const cleaned = text
    .normalize("NFD")
    .replace(/\p{M}/gu, "") // strip accents
    .replace(/['’]/g, "") // "Annie's" -> "annies", not "annie" + "s"
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of cleaned.split(" ")) {
    if (!raw || STOPWORDS.has(raw) || UNITS.has(raw) || NUMERIC.test(raw)) {
      continue;
    }
    const token = singularize(raw);
    if (!seen.has(token)) {
      seen.add(token);
      result.push(token);
    }
  }
  return result;
}