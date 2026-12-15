import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { buildApp } from "../src/app";
import { cleanupTestData } from "./fixtures";

const app = buildApp();

beforeAll(async () => {
  await app.ready();
});

afterAll(async () => {
  await app.close();
  await cleanupTestData();
});

// Creates an item as a fresh test user; returns the raw response.
const create = (body: Record<string, unknown>) =>
  app.inject({
    method: "POST",
    url: "/groceries",
    headers: { "x-user-email": `test-${randomUUID()}@example.com` },
    payload: { name: "Frozen Peas", store: "Costco", purchaseDate: "2026-11-20", quantity: 1, ...body },
  });

describe("lot code and best-by date on create", () => {
  // Both optional fields are stored and returned.
  it("saves lotCode and expirationDate", async () => {
    const res = await create({ lotCode: "L-100", expirationDate: "2026-12-01" });
    expect(res.statusCode).toBe(201);
    expect(res.json().lotCode).toBe("L-100");
    expect(res.json().expirationDate).toContain("2026-12-01");
  });

  // Leaving them out is fine and they come back empty.
  it("leaves them empty when not provided", async () => {
    const res = await create({});
    expect(res.statusCode).toBe(201);
    expect(res.json().lotCode).toBeNull();
    expect(res.json().expirationDate).toBeNull();
  });

  // A garbage date is rejected, like purchaseDate.
  it("rejects an unparseable expirationDate", async () => {
    const res = await create({ expirationDate: "not-a-date" });
    expect(res.statusCode).toBe(400);
  });
});