import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { tokenize } from "@recallwatcher/matcher";
import { prisma } from "../src/db";

// Unique brand per test so recalls from other test files can never match.
export const uniqueBrand = () => `Brand${randomUUID().slice(0, 8)}`;

// Creates an isolated test user (email is prefixed so cleanup can find it).
export const createUser = () =>
  prisma.user.create({ data: { email: `test-${randomUUID()}@example.com` } });

// Creates a monitored grocery item; overrides replace any default field.
export const createItem = (
  userId: string,
  brand: string,
  o: Partial<Prisma.GroceryItemUncheckedCreateInput> = {},
) =>
  prisma.groceryItem.create({
    data: {
      userId,
      name: "Creamy Peanut Butter 16 oz",
      brand,
      store: "Test Mart",
      purchaseDate: new Date("2026-11-01"),
      quantity: 1,
      ...o,
    },
  });

// Creates a recall for the given brand; overrides replace any default field.
export const createRecall = (
  brand: string,
  o: Partial<Prisma.NormalizedRecallCreateInput> = {},
) =>
  prisma.normalizedRecall.create({
    data: {
      source: "FDA",
      sourceRecallId: `test-${randomUUID()}`,
      announcedAt: new Date("2026-11-20"),
      brandNames: [brand],
      productDescription: `${brand} Creamy Peanut Butter`,
      productTokens: tokenize(`${brand} Creamy Peanut Butter`),
      upcs: [],
      lotCodes: [],
      bestByDates: [],
      reason: "Possible Salmonella contamination",
      rawPayload: {},
      ...o,
    },
  });

// Removes everything tests created (items and alerts cascade from users/recalls).
export const cleanupTestData = async () => {
  await prisma.user.deleteMany({ where: { email: { startsWith: "test-" } } });
  await prisma.normalizedRecall.deleteMany({
    where: { sourceRecallId: { startsWith: "test-" } },
  });
};