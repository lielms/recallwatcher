export type MatchTier =
  | "confirmed"
  | "possible"
  | "same_product_lot_unlisted"
  | "none"
  | "unlikely";

export type ReasonCode =
  | "UPC_MATCH"
  | "BRAND_MATCH"
  | "PRODUCT_OVERLAP"
  | "LOT_MATCH"
  | "DATE_MATCH"
  | "LOT_UNKNOWN"
  | "LOT_NOT_LISTED"
  | "PURCHASED_AFTER_RECALL";

export interface MatchReason {
  code: ReasonCode;
  detail: string; // human-readable, shown in the UI
}

export interface MatchResult {
  tier: MatchTier;
  reasons: MatchReason[];
}

export interface MatcherItem {
  name: string;
  brand: string | null;
  upc: string | null;
  lotCode: string | null;
  expirationDate: string | null // ISO yyyy-mm-dd
  purchaseDate?: string | null; // ISO yyyy-mm-dd; missing means unknown
}

export interface MatcherRecall {
  brandNames: string[];
  productTokens: string[]; // produced by tokenize()
  upcs: string[];
  lotCodes: string[];
  bestByDates: string[]; // ISO yyyy-mm-dd
  announcedAt?: string | null; // ISO date or timestamp; missing means unknown
}