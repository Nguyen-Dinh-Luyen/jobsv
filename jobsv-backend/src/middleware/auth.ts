// src/middleware/auth.ts
// JWT authentication middleware for Fastify

import { FastifyRequest, FastifyReply } from 'fastify';
import { JwtPayload } from '../types';

// Extend FastifyRequest to include user (using declaration merging)
declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: JwtPayload;
    user: JwtPayload;
  }
}

export async function authenticate(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  try {
    await request.jwtVerify();
  } catch {
    reply.status(401).send({ success: false, error: 'Unauthorized. Please login.' });
  }
}

export function requireRole(...roles: JwtPayload['role'][]) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.user || !roles.includes(request.user.role)) {
      reply.status(403).send({ success: false, error: 'Forbidden. Insufficient permissions.' });
    }
  };
}
