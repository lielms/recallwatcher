import { describe, it, expect, afterAll } from "vitest";
import { prisma } from "../src/db";
import { refreshAlertsForUser } from "../src/alerts/refreshAlerts";
import {
  cleanupTestData,
  createItem,
  createRecall,
  createUser,
  uniqueBrand,
} from "./fixtures";

// Lists a user's alerts straight from the DB.
const alertsFor = (userId: string) => prisma.alert.findMany({ where: { userId } });

afterAll(cleanupTestData);

describe("refreshAlertsForUser", () => {
  // A lot match on the right brand and product is a confirmed alert with stored reasons.
  it("creates a confirmed alert on a lot match", async () => {
    const brand = uniqueBrand();
    const user = await createUser();
    await createItem(user.id, brand, { lotCode: "L100" });
    await createRecall(brand, { lotCodes: ["L100"] });

    const summary = await refreshAlertsForUser(prisma, user.id);

    expect(summary).toEqual({ created: 1, updated: 0, unchanged: 0, removed: 0 });
    const [alert] = await alertsFor(user.id);
    expect(alert.tier).toBe("CONFIRMED");
    expect(JSON.stringify(alert.reasons)).toContain("LOT_MATCH");
  });

  // No lot on the item means the recall can't be ruled out: possible, not excluded.
  it("creates a possible alert when the item has no lot", async () => {
    const brand = uniqueBrand();
    const user = await createUser();
    await createItem(user.id, brand);
    await createRecall(brand, { lotCodes: ["L100"] });

    await refreshAlertsForUser(prisma, user.id);

    const [alert] = await alertsFor(user.id);
    expect(alert.tier).toBe("POSSIBLE");
  });

  // A known lot that isn't in the recall's list is still shown, at the lower tier.
  it("creates a lot-unlisted alert when the item's lot isn't listed", async () => {
    const brand = uniqueBrand();
    const user = await createUser();
    await createItem(user.id, brand, { lotCode: "ZZ999" });
    await createRecall(brand, { lotCodes: ["L100"] });

    await refreshAlertsForUser(prisma, user.id);

    const [alert] = await alertsFor(user.id);
    expect(alert.tier).toBe("SAME_PRODUCT_LOT_UNLISTED");
  });

  // Unrelated recalls produce no alerts at all.
  it("creates nothing when no recall matches", async () => {
    const user = await createUser();
    await createItem(user.id, uniqueBrand());
    await createRecall(uniqueBrand());

    const summary = await refreshAlertsForUser(prisma, user.id);

    expect(summary).toEqual({ created: 0, updated: 0, unchanged: 0, removed: 0 });
    expect(await alertsFor(user.id)).toHaveLength(0);
  });

  // Re-running is safe: no duplicates, and a read alert stays read.
  it("is idempotent and preserves readAt", async () => {
    const brand = uniqueBrand();
    const user = await createUser();
    await createItem(user.id, brand);
    await createRecall(brand);

    await refreshAlertsForUser(prisma, user.id);
    const [first] = await alertsFor(user.id);
    await prisma.alert.update({ where: { id: first.id }, data: { readAt: new Date() } });

    const summary = await refreshAlertsForUser(prisma, user.id);

    expect(summary).toEqual({ created: 0, updated: 0, unchanged: 1, removed: 0 });
    const alerts = await alertsFor(user.id);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].readAt).not.toBeNull();
  });

  // New evidence that raises the tier updates the alert and marks it unread again.
  it("upgrades the tier and resets readAt", async () => {
    const brand = uniqueBrand();
    const user = await createUser();
    const item = await createItem(user.id, brand);
    await createRecall(brand, { lotCodes: ["L100"] });

    await refreshAlertsForUser(prisma, user.id); // POSSIBLE
    const [first] = await alertsFor(user.id);
    await prisma.alert.update({ where: { id: first.id }, data: { readAt: new Date() } });

    await prisma.groceryItem.update({ where: { id: item.id }, data: { lotCode: "L100" } });
    const summary = await refreshAlertsForUser(prisma, user.id);

    expect(summary).toEqual({ created: 0, updated: 1, unchanged: 0, removed: 0 });
    const [alert] = await alertsFor(user.id);
    expect(alert.tier).toBe("CONFIRMED");
    expect(alert.readAt).toBeNull();
  });

  // If an edit means the item no longer matches at all, its stale alert is deleted.
  it("removes an alert that no longer matches", async () => {
    const brand = uniqueBrand();
    const user = await createUser();
    const item = await createItem(user.id, brand);
    await createRecall(brand);

    await refreshAlertsForUser(prisma, user.id);
    await prisma.groceryItem.update({
      where: { id: item.id },
      data: { brand: uniqueBrand() },
    });
    const summary = await refreshAlertsForUser(prisma, user.id);

    expect(summary).toEqual({ created: 0, updated: 0, unchanged: 0, removed: 1 });
    expect(await alertsFor(user.id)).toHaveLength(0);
  });

  // Consumed items are no longer monitored, so they are skipped.
  it("ignores consumed items", async () => {
    const brand = uniqueBrand();
    const user = await createUser();
    await createItem(user.id, brand, { status: "CONSUMED" });
    await createRecall(brand);

    const summary = await refreshAlertsForUser(prisma, user.id);

    expect(summary.created).toBe(0);
    expect(await alertsFor(user.id)).toHaveLength(0);
  });

  // Running for one user must not create alerts for anyone else.
  it("only touches the requested user", async () => {
    const brand = uniqueBrand();
    const userA = await createUser();
    const userB = await createUser();
    await createItem(userA.id, brand);
    await createItem(userB.id, brand);
    await createRecall(brand);

    await refreshAlertsForUser(prisma, userA.id);

    expect(await alertsFor(userA.id)).toHaveLength(1);
    expect(await alertsFor(userB.id)).toHaveLength(0);
  });

    // Bought 30+ days after the announcement: no alert for an unconfirmed match.
  it("hides a possible match bought 30+ days after the recall", async () => {
    const brand = uniqueBrand();
    const user = await createUser();
    await createItem(user.id, brand, { purchaseDate: new Date("2026-12-25") }); // 35 days after
    await createRecall(brand);

    const summary = await refreshAlertsForUser(prisma, user.id);

    expect(summary.created).toBe(0);
    expect(await alertsFor(user.id)).toHaveLength(0);
  });

  // Bought 20-29 days after: alerted at the lowest tier, with the timing explanation.
  it("lowers a possible match bought 20-29 days after the recall", async () => {
    const brand = uniqueBrand();
    const user = await createUser();
    await createItem(user.id, brand, { purchaseDate: new Date("2026-12-15") }); // 25 days after
    await createRecall(brand);

    await refreshAlertsForUser(prisma, user.id);

    const [alert] = await alertsFor(user.id);
    expect(alert.tier).toBe("UNLIKELY");
    expect(JSON.stringify(alert.reasons)).toContain("PURCHASED_AFTER_RECALL");
  });

  // An identifier match is never hidden by timing.
  it("keeps a confirmed match even when bought long after the recall", async () => {
    const brand = uniqueBrand();
    const user = await createUser();
    await createItem(user.id, brand, {
      lotCode: "L100",
      purchaseDate: new Date("2026-12-25"),
    });
    await createRecall(brand, { lotCodes: ["L100"] });

    await refreshAlertsForUser(prisma, user.id);

    const [alert] = await alertsFor(user.id);
    expect(alert.tier).toBe("CONFIRMED");
  });
});