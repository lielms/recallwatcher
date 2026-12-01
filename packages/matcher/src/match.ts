import type { MatcherItem, MatcherRecall, MatchResult } from "./types";

export function tokenize(_text: string): string[] {
  return [];
}

export function matchItemToRecall(
  _item: MatcherItem,
  _recall: MatcherRecall,
): MatchResult {
  return { tier: "none", reasons: [] };
}