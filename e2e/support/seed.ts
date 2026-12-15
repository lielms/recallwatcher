import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { TEST_DATABASE_URL } from '../../apps/api/test/test-env';

// Direct connection to the TEST database, used only to seed data the UI can't create.
const db = new PrismaClient({ datasources: { db: { url: TEST_DATABASE_URL } } });

export const SEED_RECALL_URL = 'https://example.com/recall-notice';

// Unique per test so seeded recalls never match another test's items.
export const uniqueBrand = () => `Brand${randomUUID().slice(0, 8)}`;

// A random 12-digit UPC that never starts with 0.
export const uniqueUpc = () => `9${String(Math.floor(Math.random() * 1e11)).padStart(11, '0')}`;

// Inserts a peanut-butter recall for the given brand (optionally with UPCs and lot codes).
export function seedRecall(o: { brand: string; upcs?: string[]; lotCodes?: string[]; bestByDates?: string[] }) {
  return db.normalizedRecall.create({
    data: {
      source: 'FDA',
      sourceRecallId: `e2e-${randomUUID()}`,
      announcedAt: new Date('2026-11-20'),
      brandNames: [o.brand],
      productDescription: `${o.brand} Creamy Peanut Butter`,
      productTokens: [o.brand.toLowerCase(), 'creamy', 'peanut', 'butter'],
      upcs: o.upcs ?? [],
      lotCodes: o.lotCodes ?? [],
      bestByDates: (o.bestByDates ?? []).map((d) => new Date(d)),
      reason: 'Possible Salmonella contamination',
      classification: 'Class I',
      sourceUrl: SEED_RECALL_URL,
      rawPayload: {},
    },
  });
}

// Creates a grocery item directly for the user with this email (creating the user if needed).
export async function seedItem(email: string, o: { brand: string; lotCode?: string; purchaseDate?: string }) {
  const user = await db.user.upsert({ where: { email }, create: { email }, update: {} });
  return db.groceryItem.create({
    data: {
      userId: user.id,
      name: 'Creamy Peanut Butter 16 oz',
      brand: o.brand,
      store: 'Test Mart',
      purchaseDate: new Date(o.purchaseDate ?? '2026-11-20'),
      quantity: 1,
      lotCode: o.lotCode ?? null,
    },
  });
}

// Removes recalls seeded by earlier runs (their alerts cascade).
export async function cleanupSeededRecalls() {
  await db.normalizedRecall.deleteMany({ where: { sourceRecallId: { startsWith: 'e2e-' } } });
  await db.$disconnect();
}