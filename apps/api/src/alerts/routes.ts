import type { FastifyInstance, FastifyRequest } from "fastify";
import type { PrismaClient } from "@prisma/client";
import { refreshAlertsForUser } from "./refreshAlerts";

// Returns the current user's id (sync or async); undefined means "not authenticated".
export type GetUserId = (
  request: FastifyRequest,
) => string | undefined | Promise<string | undefined>;

/**
 * Registers the alert routes:
 *  - POST /api/alerts/refresh: re-run matching for the caller, return a summary.
 *  - GET  /api/alerts: the caller's alerts with item and recall details.
 * Both return 401 if no user id can be resolved.
 */
export function registerAlertRoutes(
  app: FastifyInstance,
  db: PrismaClient,
  getUserId: GetUserId,
) {
  // Re-runs matching for the caller's monitored items.
  app.post("/alerts/refresh", async (request, reply) => {
    const userId = await getUserId(request);
    if (!userId) {
      reply.code(401);
      return { error: "Unauthorized" };
    }
    return refreshAlertsForUser(db, userId);
  });

  // Lists the caller's alerts. The AlertTier enum is declared strongest-first,
  // so ordering by tier ascending puts CONFIRMED before POSSIBLE.
  app.get("/alerts", async (request, reply) => {
    const userId = await getUserId(request);
    if (!userId) {
      reply.code(401);
      return { error: "Unauthorized" };
    }

    const alerts = await db.alert.findMany({
      where: { userId },
      orderBy: [{ tier: "asc" }, { createdAt: "desc" }],
      include: {
        groceryItem: {
          select: { id: true, name: true, brand: true, lotCode: true, expirationDate: true },
        },
        recall: {
          select: {
            id: true,
            source: true,
            productDescription: true,
            reason: true,
            classification: true,
            sourceUrl: true,
            announcedAt: true,
            upcs: true,
            lotCodes: true,
            bestByDates: true,
          },
        },
      },
    });

    return {
      alerts: alerts.map(({ groceryItem, ...alert }) => ({
        ...alert,
        item: groceryItem,
      })),
    };
  });
}