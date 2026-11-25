import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { prisma } from '../src/db';

const app = buildApp();
const alice = { 'x-user-email': 'alice@example.com' };
const bob = { 'x-user-email': 'bob@example.com' };

const strawberries = {
  name: 'Great Value Organic Strawberries',
  brand: 'Great Value',
  store: 'Walmart',
  purchaseDate: '2026-11-20',
  upc: '012345678905',
  quantity: 2,
};
const peas = { name: 'Frozen Peas', brand: 'Birds Eye', store: 'Costco', purchaseDate: '2026-11-18' };

const create = (headers: Record<string, string>, payload: object) =>
  app.inject({ method: 'POST', url: '/groceries', headers, payload });

beforeAll(() => app.ready());
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});
beforeEach(async () => {
  await prisma.groceryItem.deleteMany();
  await prisma.user.deleteMany();
});

describe('authentication stub', () => {
  it('rejects requests without a user header', async () => {
    const res = await app.inject({ method: 'GET', url: '/groceries' });
    expect(res.statusCode).toBe(401);
  });
});

describe('add grocery', () => {
  it('creates an item with defaults applied', async () => {
    const res = await create(alice, peas);
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ name: 'Frozen Peas', quantity: 1, status: 'MONITORING' });
  });

  it.each([
    ['empty name', { name: '' }, 'name'],
    ['missing store', { store: undefined }, 'store'],
    ['malformed UPC', { upc: '123' }, 'upc'],
    ['zero quantity', { quantity: 0 }, 'quantity'],
    ['unparseable date', { purchaseDate: 'not-a-date' }, 'purchaseDate'],
  ])('rejects %s', async (_label, override, field) => {
    const res = await create(alice, { ...strawberries, ...override });
    expect(res.statusCode).toBe(400);
    expect(res.json().issues.map((i: { path: string }) => i.path)).toContain(field);
  });
});

describe('list and search', () => {
  beforeEach(async () => {
    await create(alice, strawberries);
    await create(alice, peas);
  });

  it.each([
    ['straw', 1], // by name
    ['BIRDS', 1], // by brand, case-insensitive
    ['costco', 1], // by store
    ['zzz', 0],
  ])('search "%s" returns %i item(s)', async (q, expected) => {
    const res = await app.inject({ method: 'GET', url: `/groceries?q=${q}`, headers: alice });
    expect(res.json()).toHaveLength(expected);
  });

  it('lists everything newest purchase first', async () => {
    const res = await app.inject({ method: 'GET', url: '/groceries', headers: alice });
    expect(res.json().map((i: { name: string }) => i.name)).toEqual([strawberries.name, 'Frozen Peas']);
  });
});

describe('edit and delete', () => {
  it('persists edits', async () => {
    const { id } = (await create(alice, strawberries)).json();
    const patch = await app.inject({
      method: 'PATCH', url: `/groceries/${id}`, headers: alice,
      payload: { status: 'CONSUMED', lotCode: 'L123' },
    });
    expect(patch.statusCode).toBe(200);

    const fetched = await app.inject({ method: 'GET', url: `/groceries/${id}`, headers: alice });
    expect(fetched.json()).toMatchObject({ status: 'CONSUMED', lotCode: 'L123' });
  });

  it('removes deleted items', async () => {
    const { id } = (await create(alice, strawberries)).json();
    const del = await app.inject({ method: 'DELETE', url: `/groceries/${id}`, headers: alice });
    expect(del.statusCode).toBe(204);
    const after = await app.inject({ method: 'GET', url: `/groceries/${id}`, headers: alice });
    expect(after.statusCode).toBe(404);
  });
});

describe('user isolation', () => {
  it("never exposes one user's items to another", async () => {
    const { id } = (await create(alice, strawberries)).json();

    const list = await app.inject({ method: 'GET', url: '/groceries', headers: bob });
    expect(list.json()).toEqual([]);

    for (const method of ['GET', 'PATCH', 'DELETE'] as const) {
      const res = await app.inject({ method, url: `/groceries/${id}`, headers: bob, payload: method === 'PATCH' ? { name: 'hacked' } : undefined });
      expect(res.statusCode).toBe(404);
    }

    const stillThere = await app.inject({ method: 'GET', url: `/groceries/${id}`, headers: alice });
    expect(stillThere.json().name).toBe(strawberries.name);
  });
});