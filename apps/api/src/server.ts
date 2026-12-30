import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import jwt from '@fastify/jwt';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import path from 'node:path';
import fs from 'node:fs/promises';
import { config } from './config.js';
import { authRoutes } from './routes/auth.js';
import { invitationRoutes } from './routes/invitations.js';
import { mediaRoutes } from './routes/media.js';
import { publicRoutes } from './routes/public.js';
import { analyticsRoutes } from './routes/analytics.js';

export async function buildApp() {
  const app = Fastify({ logger: true });

  await app.register(helmet, {
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  });

  await app.register(cors, {
    origin: config.corsOrigin.split(',').map((s) => s.trim()),
    credentials: true,
  });

  await app.register(rateLimit, {
    max: 120,
    timeWindow: '1 minute',
  });

  await app.register(jwt, {
    secret: config.jwtSecret,
    sign: { expiresIn: config.jwtExpiresIn },
  });

  await app.register(multipart, {
    limits: {
      fileSize: 150 * 1024 * 1024, // 150 MB max
      files: 1,
    },
  });

  if (config.storageDriver === 'local') {
    const storageAbs = path.resolve(config.localStoragePath);
    await fs.mkdir(storageAbs, { recursive: true });
    await app.register(fastifyStatic, {
      root: storageAbs,
      prefix: '/media/',
      decorateReply: false,
    });
  }

  app.get('/health', async () => ({ status: 'ok', timestamp: new Date().toISOString() }));

  await app.register(authRoutes, { prefix: '/api/auth' });
  await app.register(invitationRoutes, { prefix: '/api/invitations' });
  await app.register(mediaRoutes, { prefix: '/api/media' });
  await app.register(publicRoutes, { prefix: '/api/public' });
  await app.register(analyticsRoutes, { prefix: '/api/analytics' });

  return app;
}

if (process.argv[1]?.endsWith('server.ts') || process.argv[1]?.endsWith('server.js')) {
  buildApp().then((app) => {
    app.listen({ port: config.port, host: '0.0.0.0' }, (err) => {
      if (err) {
        app.log.error(err);
        process.exit(1);
      }
    });
  });
}
