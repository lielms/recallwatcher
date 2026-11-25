import { z } from 'zod';

// HTML forms send "" for blank fields; treat that as "not provided".
const emptyToUndefined = (v: unknown) => (v === '' ? undefined : v);

export const createGrocerySchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(200),
  brand: z.preprocess(emptyToUndefined, z.string().trim().max(100).optional()),
  store: z.string().trim().min(1, 'Store is required').max(100),
  purchaseDate: z.coerce.date(),
  upc: z.preprocess(emptyToUndefined, z.string().regex(/^\d{8,14}$/, 'UPC must be 8-14 digits').optional()),
  lotCode: z.preprocess(emptyToUndefined, z.string().trim().max(100).optional()),
  expirationDate: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
  quantity: z.number().int().min(1).max(999).default(1),
});

export const updateGrocerySchema = createGrocerySchema
  .partial()
  .extend({ status: z.enum(['MONITORING', 'CONSUMED']).optional() });

export const listQuerySchema = z.object({
  q: z.string().trim().optional(),
  status: z.enum(['MONITORING', 'CONSUMED']).optional(),
});