// Dựng một Fastify app tối giản cho test: gắn JWT, các route cần test và error handler giống server.ts.
// Tầng DB được mock ở từng file test bằng vi.mock('../src/db/pool').

import Fastify, { FastifyInstance, FastifyPluginAsync } from 'fastify';
import jwt from '@fastify/jwt';
import { config } from '../../src/config/env';
import { authRoutes } from '../../src/routes/auth';
import { jobRoutes } from '../../src/routes/jobs';
import { userRoutes } from '../../src/routes/users';
import { employerRoutes } from '../../src/routes/employer';
import { cvRoutes } from '../../src/routes/cv';
import type { JwtPayload } from '../../src/types';

const ROUTES: Record<string, FastifyPluginAsync> = {
  '/auth': authRoutes,
  '/jobs': jobRoutes,
  '/users': userRoutes,
  '/employer': employerRoutes,
  '/cv': cvRoutes,
};

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  await app.register(jwt, { secret: config.jwt.secret });

  for (const [prefix, plugin] of Object.entries(ROUTES)) {
    await app.register(plugin, { prefix });
  }

  // Giống error handler trong server.ts
  app.setErrorHandler((rawError, _request, reply) => {
    const error = rawError as Error & { validation?: unknown[]; statusCode?: number };
    if (error.validation) {
      return reply.status(400).send({ success: false, error: 'Validation failed', details: error.validation });
    }
    return reply.status(error.statusCode || 500).send({ success: false, error: error.message });
  });

  await app.ready();
  return app;
}

/** Tạo header Authorization với JWT hợp lệ cho một người dùng giả */
export function authHeader(app: FastifyInstance, user: Partial<JwtPayload> = {}) {
  const payload: JwtPayload = {
    userId: 'user-1',
    email: 'user@example.com',
    role: 'jobseeker',
    ...user,
  };
  return { authorization: `Bearer ${app.jwt.sign(payload)}` };
}

// UUID hợp lệ để qua kiểm tra format: 'uuid' của schema
export const ID_A = '11111111-1111-4111-8111-111111111111';
export const ID_B = '22222222-2222-4222-8222-222222222222';
