import Fastify, { FastifyReply, FastifyRequest } from 'fastify';
import type { ZodError } from 'zod';
import { prisma } from './db';
import { createGrocerySchema, listQuerySchema, updateGrocerySchema } from './schemas';
import { registerAlertRoutes } from "./alerts/routes";

declare module 'fastify' {
  interface FastifyRequest {
    userId: string;
  }
}

function validationError(reply: FastifyReply, error: ZodError) {
  return reply.code(400).send({
    error: 'Validation failed',
    issues: error.issues.map((i) => ({ path: i.path.map(String).join('.'), message: i.message })),
  });
}

// TEMPORARY stand-in for real login (Milestone 5): the caller says who they are
// with an x-user-email header, and we create that user on first sight.
async function authenticate(req: FastifyRequest, reply: FastifyReply) {
  const email = req.headers['x-user-email'];
  if (typeof email !== 'string' || !email.includes('@')) {
    return reply.code(401).send({ error: 'Missing or invalid x-user-email header' });
  }
  const user = await prisma.user.upsert({ where: { email }, update: {}, create: { email } });
  req.userId = user.id;
}

export function buildApp() {
  const app = Fastify({ logger: false });
  app.decorateRequest('userId', '');

  app.get('/health', async () => ({ ok: true }));

  app.register(async (scope) => {
    scope.addHook('preHandler', authenticate);

    scope.get('/groceries', async (req, reply) => {
      const parsed = listQuerySchema.safeParse(req.query);
      if (!parsed.success) return validationError(reply, parsed.error);
      const { q, status } = parsed.data;

      return prisma.groceryItem.findMany({
        where: {
          userId: req.userId,
          ...(status && { status }),
          ...(q && {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { brand: { contains: q, mode: 'insensitive' } },
              { store: { contains: q, mode: 'insensitive' } },
            ],
          }),
        },
        orderBy: { purchaseDate: 'desc' },
      });
    });

    scope.post('/groceries', async (req, reply) => {
      const parsed = createGrocerySchema.safeParse(req.body);
      if (!parsed.success) return validationError(reply, parsed.error);
      const item = await prisma.groceryItem.create({ data: { ...parsed.data, userId: req.userId } });
      return reply.code(201).send(item);
    });

    scope.get<{ Params: { id: string } }>('/groceries/:id', async (req, reply) => {
      const item = await prisma.groceryItem.findFirst({ where: { id: req.params.id, userId: req.userId } });
      if (!item) return reply.code(404).send({ error: 'Not found' });
      return item;
    });

    scope.patch<{ Params: { id: string } }>('/groceries/:id', async (req, reply) => {
      const parsed = updateGrocerySchema.safeParse(req.body);
      if (!parsed.success) return validationError(reply, parsed.error);
      const existing = await prisma.groceryItem.findFirst({ where: { id: req.params.id, userId: req.userId } });
      if (!existing) return reply.code(404).send({ error: 'Not found' });
      return prisma.groceryItem.update({ where: { id: existing.id }, data: parsed.data });
    });

    scope.delete<{ Params: { id: string } }>('/groceries/:id', async (req, reply) => {
      const { count } = await prisma.groceryItem.deleteMany({ where: { id: req.params.id, userId: req.userId } });
      if (count === 0) return reply.code(404).send({ error: 'Not found' });
      return reply.code(204).send();
    });
    // Alert routes live in this scope so they get the same authenticate hook as groceries.
    registerAlertRoutes(scope, prisma, (req: FastifyRequest) => req.userId);
  });

  return app;
}