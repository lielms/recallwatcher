import { describe, it, expect, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { prisma } from "../src/db";

async function seed() {
  const user = await prisma.user.create({
    data: { email: `test-${randomUUID()}@example.com` },
  });
  const item = await prisma.groceryItem.create({
    data: {
      userId: user.id,
      name: "Creamy Peanut Butter 16 oz",
      brand: "Jif",
      store: "Test Mart",
      purchaseDate: new Date("2026-11-01"),
      quantity: 1,
    },
  });
  const recall = await prisma.normalizedRecall.create({
    data: {
      source: "FDA",
      sourceRecallId: `test-${randomUUID()}`,
      announcedAt: new Date("2026-11-20"),
      brandNames: ["Jif"],
      productDescription: "Jif Creamy Peanut Butter",
      productTokens: ["jif", "creamy", "peanut", "butter"],
      upcs: [],
      lotCodes: [],
      bestByDates: [],
      reason: "Possible Salmonella contamination",
      rawPayload: {},
    },
  });
  return { user, item, recall };
}

const reasons = [
  { code: "BRAND_MATCH", detail: 'Brand matches "Jif".' },
  { code: "LOT_UNKNOWN", detail: "No usable lot code." },
];

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { startsWith: "test-" } } });
  await prisma.normalizedRecall.deleteMany({
    where: { sourceRecallId: { startsWith: "test-" } },
  });
});

describe("Alert model", () => {
  it("stores tier and reasons, with readAt empty by default", async () => {
    const { user, item, recall } = await seed();
    const alert = await prisma.alert.create({
      data: {
        userId: user.id,
        groceryItemId: item.id,
        recallId: recall.id,
        tier: "POSSIBLE",
        reasons,
      },
    });
    const found = await prisma.alert.findUniqueOrThrow({ where: { id: alert.id } });
    expect(found.tier).toBe("POSSIBLE");
    expect(found.reasons).toEqual(reasons);
    expect(found.readAt).toBeNull();
  });

  it("rejects a duplicate (user, item, recall)", async () => {
    const { user, item, recall } = await seed();
    const data = {
      userId: user.id,
      groceryItemId: item.id,
      recallId: recall.id,
      tier: "POSSIBLE" as const,
      reasons,
    };
    await prisma.alert.create({ data });
    await expect(prisma.alert.create({ data })).rejects.toMatchObject({
      code: "P2002",
    });
  });

  it("deletes alerts when the grocery item is deleted", async () => {
    const { user, item, recall } = await seed();
    const alert = await prisma.alert.create({
      data: {
        userId: user.id,
        groceryItemId: item.id,
        recallId: recall.id,
        tier: "CONFIRMED",
        reasons,
      },
    });
    await prisma.groceryItem.delete({ where: { id: item.id } });
    expect(await prisma.alert.findUnique({ where: { id: alert.id } })).toBeNull();
  });

  it("deletes alerts when the recall is deleted", async () => {
    const { user, item, recall } = await seed();
    const alert = await prisma.alert.create({
      data: {
        userId: user.id,
        groceryItemId: item.id,
        recallId: recall.id,
        tier: "SAME_PRODUCT_LOT_UNLISTED",
        reasons,
      },
    });
    await prisma.normalizedRecall.delete({ where: { id: recall.id } });
    expect(await prisma.alert.findUnique({ where: { id: alert.id } })).toBeNull();
  });
});