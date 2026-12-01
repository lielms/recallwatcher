import { normalizeBrand, normalizeLot, normalizeUpc } from "./normalize";
import { tokenize } from "./tokenize";
import type {
  MatcherItem,
  MatcherRecall,
  MatchReason,
  MatchResult,
} from "./types";

/** "Strong" product overlap: enough shared tokens, covering most of the item's name. */
export const MIN_SHARED_TOKENS = 2;
export const MIN_TOKEN_COVERAGE = 0.6;

function compact<T>(values: (T | null)[]): T[] {
  return values.filter((v): v is T => v !== null);
}

export function matchItemToRecall(
  item: MatcherItem,
  recall: MatcherRecall,
): MatchResult {
  const none = (): MatchResult => ({ tier: "none", reasons: [] });

  // 1. A UPC match confirms on its own.
  const itemUpc = normalizeUpc(item.upc);
  if (itemUpc && compact(recall.upcs.map(normalizeUpc)).includes(itemUpc)) {
    return {
      tier: "confirmed",
      reasons: [
        { code: "UPC_MATCH", detail: `UPC ${item.upc} is listed in this recall.` },
      ],
    };
  }

  // 2. Everything else requires the brand to match.
  const itemBrand = normalizeBrand(item.brand);
  const recallBrands = compact(recall.brandNames.map(normalizeBrand));
  if (!itemBrand || !recallBrands.includes(itemBrand)) return none();

  // 3. ...and strong product-name overlap.
  const itemTokens = tokenize(item.name);
  const recallTokens = new Set(recall.productTokens);
  const shared = itemTokens.filter((t) => recallTokens.has(t));
  if (
    shared.length < MIN_SHARED_TOKENS ||
    shared.length / itemTokens.length < MIN_TOKEN_COVERAGE
  ) {
    return none();
  }

  const reasons: MatchReason[] = [
    { code: "BRAND_MATCH", detail: `Brand matches "${item.brand}".` },
    {
      code: "PRODUCT_OVERLAP",
      detail: `Product name shares: ${shared.join(", ")}.`,
    },
  ];

  // 4. Identifiers decide the tier. Unknown never means excluded.
  const itemLot = normalizeLot(item.lotCode);
  const recallLots = compact(recall.lotCodes.map(normalizeLot));
  const lotMatches = itemLot !== null && recallLots.includes(itemLot);
  const dateMatches =
    item.expirationDate !== null &&
    recall.bestByDates.includes(item.expirationDate);

  if (lotMatches) {
    reasons.push({
      code: "LOT_MATCH",
      detail: `Lot ${item.lotCode} is listed in this recall.`,
    });
  }
  if (dateMatches) {
    reasons.push({
      code: "DATE_MATCH",
      detail: `Date ${item.expirationDate} is listed in this recall.`,
    });
  }
  if (lotMatches || dateMatches) return { tier: "confirmed", reasons };

  if (itemLot !== null && recallLots.length > 0) {
    reasons.push({
      code: "LOT_NOT_LISTED",
      detail: `Lot ${item.lotCode} isn't among the lots listed in this recall.`,
    });
    return { tier: "same_product_lot_unlisted", reasons };
  }

  reasons.push({
    code: "LOT_UNKNOWN",
    detail:
      itemLot === null
        ? "Your item has no usable lot code, so this recall can't be ruled out."
        : "This recall doesn't list lot codes, so it can't be ruled out.",
  });
  return { tier: "possible", reasons };
}