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

/** Bought this many days (or more) after the announcement: lowered / hidden. */
export const LOWER_AFTER_DAYS = 20;
export const HIDE_AFTER_DAYS = 30;

function compact<T>(values: (T | null)[]): T[] {
  return values.filter((v): v is T => v !== null);
}

// Whole days from announcement to purchase (negative = bought before); null if either is unknown.
function daysBoughtAfter(
  purchaseDate: string | null | undefined,
  announcedAt: string | null | undefined,
): number | null {
  if (!purchaseDate || !announcedAt) return null;
  const bought = Date.parse(purchaseDate.slice(0, 10));
  const announced = Date.parse(announcedAt.slice(0, 10));
  if (Number.isNaN(bought) || Number.isNaN(announced)) return null;
  return Math.round((bought - announced) / 86_400_000);
}

// Applies the purchase-timing rule to a classified match. Confirmed matches are only annotated.
function applyTiming(result: MatchResult, daysAfter: number | null): MatchResult {
  if (result.tier === "none" || daysAfter === null || daysAfter < LOWER_AFTER_DAYS) {
    return result;
  }

  if (result.tier === "confirmed") {
    return {
      ...result,
      reasons: [
        ...result.reasons,
        {
          code: "PURCHASED_AFTER_RECALL",
          detail: `You bought this ${daysAfter} days after this recall was announced, but your item matches an identifier in the recall, so check the package.`,
        },
      ],
    };
  }

  if (daysAfter >= HIDE_AFTER_DAYS) return { tier: "none", reasons: [] };

  return {
    tier: "unlikely",
    reasons: [
      ...result.reasons,
      {
        code: "PURCHASED_AFTER_RECALL",
        detail: `You bought this ${daysAfter} days after this recall was announced. Recalled stock is normally removed from shelves by then, so this is unlikely to be affected, but check the package if you're unsure.`,
      },
    ],
  };
}

// How the item's brand matched: a listed brand name, or a mention in the product description
// (openFDA has no brand field, so the description is where brands live). Null means no match.
function matchBrand(
  item: MatcherItem,
  recall: MatcherRecall,
): "listed" | "description" | null {
  const itemBrand = normalizeBrand(item.brand);
  if (!itemBrand) return null;
  if (compact(recall.brandNames.map(normalizeBrand)).includes(itemBrand)) return "listed";

  const brandTokens = tokenize(item.brand ?? "");
  const recallTokens = new Set(recall.productTokens);
  if (brandTokens.length > 0 && brandTokens.every((t) => recallTokens.has(t))) {
    return "description";
  }
  return null;
}

// Matches by UPC, brand, product overlap and lot/date, ignoring purchase timing.
function classify(item: MatcherItem, recall: MatcherRecall): MatchResult {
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

  // 2. Everything else requires the brand to match (listed, or named in the description).
  const brandMatch = matchBrand(item, recall);
  if (!brandMatch) return none();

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
        {
      code: "BRAND_MATCH",
      detail:
        brandMatch === "listed"
          ? `Brand matches "${item.brand}".`
          : `Brand "${item.brand}" appears in the recalled product's description.`,
    },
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

/** Matches one grocery item against one recall, then applies the purchase-timing rule. */
export function matchItemToRecall(
  item: MatcherItem,
  recall: MatcherRecall,
): MatchResult {
  return applyTiming(
    classify(item, recall),
    daysBoughtAfter(item.purchaseDate, recall.announcedAt),
  );
}