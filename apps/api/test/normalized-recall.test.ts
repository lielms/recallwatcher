import { describe, it, expect, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { prisma } from "../src/db"; // <- use the same import as your grocery tests

const makeRecall = (o: Record<string, unknown> = {}) => ({
  source: "FDA" as const,
  sourceRecallId: `test-${randomUUID()}`,
  announcedAt: new Date("2026-11-20T00:00:00Z"),
  brandNames: ["Jif"],
  productDescription: "Jif Creamy Peanut Butter, 16 oz jar",
  productTokens: ["jif", "creamy", "peanut", "butter"],
  upcs: ["051500255162"],
  lotCodes: ["L23456A", "L23457A"],
  bestByDates: [new Date("2026-12-01"), new Date("2026-12-15")],
  reason: "Possible Salmonella contamination",
  classification: "Class I",
  sourceUrl: "https://example.com/recall",
  rawPayload: { recall_number: "F-0001-2026" },
  ...o,
});

afterAll(async () => {
  await prisma.normalizedRecall.deleteMany({
    where: { sourceRecallId: { startsWith: "test-" } },
  });
});

describe("NormalizedRecall model", () => {
  it("round-trips list fields, dates and the raw payload", async () => {
    const created = await prisma.normalizedRecall.create({ data: makeRecall() });
    const found = await prisma.normalizedRecall.findUniqueOrThrow({
      where: { id: created.id },
    });
    expect(found.brandNames).toEqual(["Jif"]);
    expect(found.productTokens).toEqual(["jif", "creamy", "peanut", "butter"]);
    expect(found.upcs).toEqual(["051500255162"]);
    expect(found.lotCodes).toEqual(["L23456A", "L23457A"]);
    expect(found.bestByDates.map((d) => d.toISOString().slice(0, 10))).toEqual([
      "2026-12-01",
      "2026-12-15",
    ]);
    expect(found.rawPayload).toEqual({ recall_number: "F-0001-2026" });
  });

  it("allows empty lists and null optional fields", async () => {
    const created = await prisma.normalizedRecall.create({
      data: makeRecall({
        upcs: [],
        lotCodes: [],
        bestByDates: [],
        classification: null,
        sourceUrl: null,
      }),
    });
    expect(created.upcs).toEqual([]);
    expect(created.classification).toBeNull();
  });

  it("rejects a duplicate (source, sourceRecallId)", async () => {
    const data = makeRecall();
    await prisma.normalizedRecall.create({ data });
    await expect(prisma.normalizedRecall.create({ data })).rejects.toMatchObject({
      code: "P2002",
    });
  });

  it("allows the same sourceRecallId from different sources", async () => {
    const sourceRecallId = `test-${randomUUID()}`;
    await prisma.normalizedRecall.create({
      data: makeRecall({ source: "FDA", sourceRecallId }),
    });
    await expect(
      prisma.normalizedRecall.create({
        data: makeRecall({ source: "FSIS", sourceRecallId }),
      }),
    ).resolves.toBeDefined();
  });
});