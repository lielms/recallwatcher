import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { buildApp } from "../src/app";
import { prisma } from "../src/db";
import {
  cleanupTestData,
  createItem,
  createRecall,
  createUser,
  uniqueBrand,
} from "./fixtures";

const app = buildApp();

beforeAll(async () => {
  await app.ready();
});

afterAll(async () => {
  await app.close();
  await cleanupTestData();
});

// Stub-auth header for a test user.
const as = (email: string) => ({ "x-user-email": email });

// Calls POST /alerts/refresh as the given user.
const refresh = (email: string) =>
  app.inject({ method: "POST", url: "/alerts/refresh", headers: as(email) });

// Calls GET /alerts as the given user.
const list = (email: string) =>
  app.inject({ method: "GET", url: "/alerts", headers: as(email) });

describe("POST /alerts/refresh", () => {
  // Runs the matcher for the caller and reports what changed.
  it("creates alerts for the caller and returns the summary", async () => {
    const brand = uniqueBrand();
    const user = await createUser();
    await createItem(user.id, brand, { lotCode: "L100" });
    await createRecall(brand, { lotCodes: ["L100"] });

    const res = await refresh(user.email);

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ created: 1, updated: 0, unchanged: 0, removed: 0 });
    expect(await prisma.alert.count({ where: { userId: user.id } })).toBe(1);
  });
});

describe("GET /alerts", () => {
  // Alerts come back with the item, the recall and the stored reasons.
  it("returns alerts with item, recall and reasons", async () => {
    const brand = uniqueBrand();
    const user = await createUser();
    await createItem(user.id, brand, { lotCode: "L100" });
    await createRecall(brand, { lotCodes: ["L100"] });
    await refresh(user.email);

    const res = await list(user.email);

    expect(res.statusCode).toBe(200);
    const { alerts } = res.json();
    expect(alerts).toHaveLength(1);
    expect(alerts[0].tier).toBe("CONFIRMED");
    expect(alerts[0].item.name).toBe("Creamy Peanut Butter 16 oz");
    expect(alerts[0].recall.productDescription).toContain(brand);
    expect(alerts[0].reasons.map((r: { code: string }) => r.code)).toContain(
      "LOT_MATCH",
    );
  });

  // Strongest evidence first, regardless of creation order.
  it("orders confirmed alerts before possible ones", async () => {
    const user = await createUser();
    const brandPossible = uniqueBrand();
    const brandConfirmed = uniqueBrand();
    await createItem(user.id, brandPossible); // created first, weaker tier
    await createItem(user.id, brandConfirmed, { lotCode: "L100" });
    await createRecall(brandPossible, { lotCodes: ["L999"] });
    await createRecall(brandConfirmed, { lotCodes: ["L100"] });
    await refresh(user.email);

    const res = await list(user.email);

    expect(res.json().alerts.map((a: { tier: string }) => a.tier)).toEqual([
      "CONFIRMED",
      "POSSIBLE",
    ]);
    
  });

  // One user's alerts must never show up for another user.
  it("does not return another user's alerts", async () => {
    const brand = uniqueBrand();
    const owner = await createUser();
    const other = await createUser();
    await createItem(owner.id, brand);
    await createRecall(brand);
    await refresh(owner.email);

    const res = await list(other.email);

    expect(res.json().alerts).toEqual([]);
  });

  // A user who has never been seen is created by the auth hook and gets an empty list, not a 401.
  it("returns an empty list for a brand-new user", async () => {
    const res = await list(`test-${randomUUID()}@example.com`);

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ alerts: [] });
  });

  // The recall's identifiers come back so the UI can tell the user what to look for on the package.
  it("includes the recall's UPCs, lot codes and best-by dates", async () => {
    const brand = uniqueBrand();
    const user = await createUser();
    await createItem(user.id, brand);
    await createRecall(brand, {
      upcs: ["051500255162"],
      lotCodes: ["L100", "L200"],
      bestByDates: [new Date("2026-12-01")],
    });
    await refresh(user.email);

    const { alerts } = (await list(user.email)).json();

    expect(alerts[0].recall.upcs).toEqual(["051500255162"]);
    expect(alerts[0].recall.lotCodes).toEqual(["L100", "L200"]);
    expect(alerts[0].recall.bestByDates[0]).toContain("2026-12-01");
  });

  // The lowest tier sorts last (relies on UNLIKELY being declared after the other tiers in the enum).
  it("orders unlikely alerts after possible ones", async () => {
    const user = await createUser();
    const brandLate = uniqueBrand();
    const brandPossible = uniqueBrand();
    await createItem(user.id, brandLate, { purchaseDate: new Date("2026-12-15") }); // created first
    await createItem(user.id, brandPossible);
    await createRecall(brandLate);
    await createRecall(brandPossible);
    await refresh(user.email);

    const res = await list(user.email);

    expect(res.json().alerts.map((a: { tier: string }) => a.tier)).toEqual([
      "POSSIBLE",
      "UNLIKELY",
    ]);
  });
});

describe("auth", () => {
  // Both routes sit behind the same authenticate hook as the grocery routes.
  it("rejects requests without x-user-email", async () => {
    const get = await app.inject({ method: "GET", url: "/alerts" });
    const post = await app.inject({ method: "POST", url: "/alerts/refresh" });
    expect(get.statusCode).toBe(401);
    expect(post.statusCode).toBe(401);
  });
});