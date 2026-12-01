import type { MatcherItem, MatcherRecall, MatchResult } from "./types";

export function matchItemToRecall(
  _item: MatcherItem,
  _recall: MatcherRecall,
): MatchResult {
  return { tier: "none", reasons: [] };
}