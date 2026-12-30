import { FastifyInstance } from 'fastify';
import { prisma } from '../lib/prisma.js';
import { authenticate, AuthUser } from '../middleware/auth.js';

export async function analyticsRoutes(app: FastifyInstance) {
  app.addHook('preHandler', authenticate);

  app.get('/summary', async (request) => {
    const user = request.user as AuthUser;
    const { invitationId, from, to } = request.query as {
      invitationId?: string;
      from?: string;
      to?: string;
    };

    const where: any = {
      invitation: user.role === 'ADMIN' ? {} : { ownerId: user.id },
    };

    if (invitationId) where.invitationId = invitationId;
    if (from || to) {
      where.createdAt = {};
      if (from) where.createdAt.gte = new Date(from);
      if (to) where.createdAt.lte = new Date(to);
    }

    const grouped = await prisma.analytics.groupBy({
      by: ['eventType'],
      where,
      _count: { _all: true },
    });

    const devices = await prisma.analytics.groupBy({
      by: ['deviceType'],
      where,
      _count: { _all: true },
    });

    const browsers = await prisma.analytics.groupBy({
      by: ['browser'],
      where,
      _count: { _all: true },
    });

    return {
      events: grouped.map((g) => ({ eventType: g.eventType, count: g._count._all })),
      devices: devices.map((d) => ({ deviceType: d.deviceType || 'Unknown', count: d._count._all })),
      browsers: browsers.map((b) => ({ browser: b.browser || 'Unknown', count: b._count._all })),
    };
  });
}
