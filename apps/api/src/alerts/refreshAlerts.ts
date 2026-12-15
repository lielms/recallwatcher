import { isDeepStrictEqual } from "node:util";
import type { AlertTier, Prisma, PrismaClient } from "@prisma/client";
import {
  matchItemToRecall,
  toMatcherRecall,
  type MatchTier,
} from "@recallwatcher/matcher";

// Matcher tier -> DB enum ("none" never becomes an alert).
const TIER_MAP: Record<Exclude<MatchTier, "none">, AlertTier> = {
  confirmed: "CONFIRMED",
  possible: "POSSIBLE",
  same_product_lot_unlisted: "SAME_PRODUCT_LOT_UNLISTED",
  unlikely: "UNLIKELY",
};

// Higher number = stronger evidence. An increase re-notifies the user.
const SEVERITY: Record<AlertTier, number> = {
  CONFIRMED: 3,
  POSSIBLE: 2,
  SAME_PRODUCT_LOT_UNLISTED: 1,
  UNLIKELY: 0,
};

export interface RefreshSummary {
  created: number;
  updated: number;
  unchanged: number;
  removed: number;
}

/**
 * Re-evaluates one user's monitored items against all stored recalls and
 * brings that user's alerts in line: create new matches, update changed
 * tiers/reasons, delete alerts that no longer match. Safe to run repeatedly.
 */
export async function refreshAlertsForUser(
  db: PrismaClient,
  userId: string,
): Promise<RefreshSummary> {
  const [items, recalls, existing] = await Promise.all([
    db.groceryItem.findMany({ where: { userId, status: "MONITORING" } }),
    db.normalizedRecall.findMany(),
    db.alert.findMany({ where: { userId } }),
  ]);

  const existingByKey = new Map(
    existing.map((a) => [`${a.groceryItemId}:${a.recallId}`, a]),
  );
  const matcherRecalls = recalls.map((r) => ({ id: r.id, input: toMatcherRecall(r) }));
  const summary: RefreshSummary = { created: 0, updated: 0, unchanged: 0, removed: 0 };

  for (const item of items) {
    const matcherItem = {
      name: item.name,
      brand: item.brand,
      upc: item.upc,
      lotCode: item.lotCode,
      expirationDate: item.expirationDate
        ? item.expirationDate.toISOString().slice(0, 10)
        : null,
      // Needed for the purchase-timing rule (lowered at 20+ days, hidden at 30+).
      purchaseDate: item.purchaseDate
        ? item.purchaseDate.toISOString().slice(0, 10)
        : null,
    };

    for (const recall of matcherRecalls) {
      const current = existingByKey.get(`${item.id}:${recall.id}`);
      const result = matchItemToRecall(matcherItem, recall.input);

      // No match: drop any stale alert for this pair.
      if (result.tier === "none") {
        if (current) {
          await db.alert.delete({ where: { id: current.id } });
          summary.removed++;
        }
        continue;
      }

      const tier = TIER_MAP[result.tier];
      const reasons = result.reasons as unknown as Prisma.InputJsonValue;

      if (!current) {
        await db.alert.create({
          data: { userId, groceryItemId: item.id, recallId: recall.id, tier, reasons },
        });
        summary.created++;
      } else if (
        current.tier === tier &&
        isDeepStrictEqual(current.reasons, result.reasons)
      ) {
        summary.unchanged++;
      } else {
        // Only a stronger tier marks the alert unread again.
        const upgraded = SEVERITY[tier] > SEVERITY[current.tier];
        await db.alert.update({
          where: { id: current.id },
          data: { tier, reasons, ...(upgraded ? { readAt: null } : {}) },
        });
        summary.updated++;
      }
    }
  }

  return summary;
}